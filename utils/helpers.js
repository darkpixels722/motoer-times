const { query } = require('../database/db');
const cache = require('./cache');

// How long site-wide lookups (settings, categories, ads…) stay in memory.
// Editors' changes clear the cache immediately, so this only bounds staleness
// for changes made directly in the database.
// On serverless hosts (Vercel) each instance has its own memory, so an admin
// save only clears the cache of the instance that handled it. Keep entries
// short-lived there so every instance picks up changes within seconds.
const SERVERLESS = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const LOOKUP_TTL = SERVERLESS ? 10 * 1000 : 5 * 60 * 1000;

// Ad positions that are actually rendered on the public site
const AD_POSITIONS = [
  { value: 'header_banner', label: 'Homepage Banner (below hero)' },
  { value: 'sidebar_top', label: 'Sidebar (homepage, category & article pages)' },
  { value: 'in_article', label: 'Inside Article (above content)' },
  { value: 'article_bottom', label: 'Article Bottom (after content)' },
];

// Older admin builds saved positions under different names
const LEGACY_AD_POSITIONS = {
  sidebar_top: ['sidebar'],
  header_banner: ['top_banner', 'mid_banner', 'between_sections'],
};

// Every setting the site understands, with its default. The admin Settings
// page edits these; anything missing from the database falls back to this.
const SETTINGS_DEFAULTS = {
  // General
  site_name: 'Motor Times',
  site_tagline: 'Automotive News & Magazine',
  site_description: 'Motor Times is your premier destination for automotive news, car and bike reviews, EV coverage, motorsport, and everything automotive.',
  site_email: 'info@motortimes.com',
  site_phone: '+1 (555) 000-0000',
  site_address: '123 Auto Street, Motor City',
  footer_text: '© 2026 Motor Times. All Rights Reserved.',
  site_url: '',
  // Appearance
  theme_default: 'light',          // light | dark | auto
  show_theme_toggle: 'true',
  accent_color: '#D4A017',
  show_breaking_bar: 'true',
  show_language_switcher: 'true',
  show_category_chips: 'true',
  show_newsletter_section: 'true',
  nav_max_items: '7',
  // Homepage
  home_latest_count: '9',
  home_trending_count: '5',
  home_sections: 'cars,bikes,electric-vehicles,reviews,motorsport,technology',
  home_section_count: '4',
  // Articles
  articles_per_page: '12',
  enable_comments: 'true',
  show_reading_time: 'true',
  show_view_counts: 'true',
  show_author_bio: 'true',
  show_share_buttons: 'true',
  related_count: '3',
  // SEO & code
  google_analytics_id: '',
  google_site_verification: '',
  default_og_image: '',
  custom_head_code: '',
  custom_footer_code: '',
  robots_extra: '',
  // Performance
  page_cache_enabled: 'true',
  cache_ttl: '60',
  image_quality: 'auto',           // auto | eco | best
  lazy_load_images: 'true',
  // Maintenance
  maintenance_mode: 'false',
  maintenance_message: 'We are tuning things up. Please check back in a few minutes.',
};

const isOn = (v) => v !== 'false' && v !== '0' && v !== '' && v !== false && v !== undefined && v !== null;

// Get active advertisements by position
async function getAds(position) {
  return cache.wrap(`ads:${position}`, LOOKUP_TTL, async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const positions = [position, ...(LEGACY_AD_POSITIONS[position] || [])];
      const result = await query(`
        SELECT * FROM advertisements
        WHERE position = ANY($1)
          AND is_active = true
          AND (start_date IS NULL OR start_date <= $2)
          AND (end_date IS NULL OR end_date >= $2)
        ORDER BY created_at DESC
        LIMIT 3
      `, [positions, today]);
      return result.rows || [];
    } catch (err) {
      console.error(`getAds(${position}) failed:`, err.message);
      return [];
    }
  });
}

// Get all active breaking news
async function getBreakingNews() {
  return cache.wrap('breaking_news', LOOKUP_TTL, async () => {
    try {
      const result = await query(`SELECT * FROM breaking_news WHERE is_active = true ORDER BY sort_order ASC`);
      return result.rows || [];
    } catch (err) {
      console.error('getBreakingNews failed:', err.message);
      return [];
    }
  });
}

// Get website settings as key-value object (defaults + database overrides)
async function getSettings() {
  return cache.wrap('settings', LOOKUP_TTL, async () => {
    const settings = { ...SETTINGS_DEFAULTS };
    try {
      const result = await query(`SELECT setting_key, setting_value FROM website_settings`);
      if (result && result.rows) {
        result.rows.forEach(row => {
          if (row.setting_value !== null && row.setting_value !== undefined) settings[row.setting_key] = row.setting_value;
        });
      }
    } catch (err) {
      console.error('getSettings failed:', err.message);
    }
    return settings;
  });
}

// Get active social links
async function getSocialLinks() {
  return cache.wrap('social_links', LOOKUP_TTL, async () => {
    try {
      const result = await query(`
        SELECT * FROM social_links
        WHERE is_active = true AND url IS NOT NULL AND url <> '' AND url <> '#'
        ORDER BY sort_order ASC, id ASC
      `);
      return result.rows || [];
    } catch (err) {
      console.error('getSocialLinks failed:', err.message);
      return [];
    }
  });
}

// Get all active categories (with published article counts)
async function getCategories() {
  return cache.wrap('categories', LOOKUP_TTL, async () => {
    try {
      const result = await query(`
        SELECT c.*, COUNT(a.id)::int as article_count
        FROM categories c
        LEFT JOIN articles a ON a.category_id = c.id AND a.status = 'published'
        WHERE c.is_active = true
        GROUP BY c.id
        ORDER BY c.sort_order ASC, c.name ASC
      `);
      return result.rows || [];
    } catch (err) {
      console.error('getCategories failed:', err.message);
      return [];
    }
  });
}

// Parse a ?page= query value into a safe positive integer
function parsePage(value) {
  const page = parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

// Clamp a numeric setting
function settingInt(settings, key, min, max) {
  const n = parseInt(settings[key], 10);
  const d = parseInt(SETTINGS_DEFAULTS[key], 10);
  const v = Number.isFinite(n) ? n : d;
  return Math.min(max, Math.max(min, v));
}

// Build pagination object
function paginate(total, page, perPage) {
  const totalPages = Math.ceil(total / perPage);
  return {
    total,
    page,
    currentPage: page,
    perPage,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
    prevPage: page - 1,
    nextPage: page + 1,
  };
}

// Format relative time (e.g. "2h ago", "3d ago")
function timeAgo(date) {
  if (!date) return '';
  const now = new Date();
  const past = new Date(date);
  const diffMs = now - past;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffDay > 30) {
    return past.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (diffDay > 0) return `${diffDay}d ago`;
  if (diffHr > 0) return `${diffHr}h ago`;
  if (diffMin > 0) return `${diffMin}m ago`;
  return 'Just now';
}

// Format standard date
function formatDate(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/* ─── Responsive image URLs ──────────────────────────────────────────────────
   Cloudinary and Unsplash both resize on the fly. Asking for the exact width a
   card needs (instead of the 1600px original) cuts image bytes 5–10× and lets
   the browser pick WebP/AVIF automatically. Other hosts are returned untouched. */
const QUALITY = { auto: 'q_auto', eco: 'q_auto:eco', best: 'q_auto:best' };

function imgUrl(url, width, settings) {
  if (!url || typeof url !== 'string') return url || '';
  const w = Math.max(80, Math.min(2400, parseInt(width, 10) || 800));
  const q = QUALITY[(settings && settings.image_quality) || 'auto'] || 'q_auto';

  // Cloudinary: https://res.cloudinary.com/<cloud>/image/upload/[transforms/][v123/]public_id
  const m = url.match(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/);
  if (m) {
    const rest = m[2];
    const alreadyTransformed = /^(?:[a-z]+_[^/]+,)*[a-z]+_[^/]+\//.test(rest);
    if (alreadyTransformed) return url;
    return `${m[1]}f_auto,${q},c_limit,w_${w}/${rest}`;
  }

  // Unsplash: rewrite the sizing parameters
  if (/^https?:\/\/images\.unsplash\.com\//.test(url)) {
    try {
      const u = new URL(url);
      u.searchParams.set('w', String(w));
      u.searchParams.set('auto', 'format');
      u.searchParams.set('fit', 'crop');
      u.searchParams.set('q', settings && settings.image_quality === 'best' ? '85' : settings && settings.image_quality === 'eco' ? '60' : '75');
      return u.toString();
    } catch { return url; }
  }
  return url;
}

function imgSrcset(url, widths, settings) {
  if (!url) return '';
  const transformable = /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) || /images\.unsplash\.com\//.test(url);
  if (!transformable) return '';
  return widths.map(w => `${imgUrl(url, w, settings)} ${w}w`).join(', ');
}

module.exports = {
  AD_POSITIONS,
  SETTINGS_DEFAULTS,
  LOOKUP_TTL,
  isOn,
  parsePage,
  settingInt,
  getAds,
  getBreakingNews,
  getSettings,
  getSocialLinks,
  getCategories,
  paginate,
  timeAgo,
  formatDate,
  imgUrl,
  imgSrcset,
};
