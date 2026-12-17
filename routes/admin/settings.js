const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireSuperAdmin } = require('../../middleware/auth');
const { SETTINGS_DEFAULTS } = require('../../utils/helpers');
const cache = require('../../utils/cache');

// Which keys each settings tab may write, and how to clean them
const TEXT = (max = 500) => (v) => String(v ?? '').trim().slice(0, max);
const CODE = (v) => String(v ?? '').slice(0, 20000);
const BOOL = (v) => (v ? 'true' : 'false');
const INT = (min, max) => (v) => String(Math.min(max, Math.max(min, parseInt(v, 10) || min)));
const ONE_OF = (opts) => (v) => (opts.includes(v) ? v : opts[0]);
const COLOR = (v) => (/^#[0-9a-fA-F]{6}$/.test(v || '') ? v.toUpperCase() : SETTINGS_DEFAULTS.accent_color);
const SLUGS = (v) => String(v ?? '').split(',').map(s => s.trim().toLowerCase()).filter(s => /^[a-z0-9-]+$/.test(s)).slice(0, 12).join(',');
const URL_OR_EMPTY = (v) => { const s = String(v ?? '').trim(); return /^(https?:\/\/|\/)/.test(s) ? s.slice(0, 1000) : ''; };

const TABS = {
  general: {
    site_name: TEXT(100), site_tagline: TEXT(160), site_description: TEXT(600), footer_text: TEXT(300),
    site_email: TEXT(200), site_phone: TEXT(60), site_address: TEXT(300), site_url: URL_OR_EMPTY,
  },
  appearance: {
    accent_color: COLOR,
    show_breaking_bar: BOOL, show_language_switcher: BOOL, show_category_chips: BOOL,
    show_newsletter_section: BOOL, nav_max_items: INT(3, 12),
  },
  homepage: {
    home_latest_count: INT(3, 24), home_trending_count: INT(3, 10), home_sections: SLUGS, home_section_count: INT(2, 8),
  },
  articles: {
    articles_per_page: INT(4, 50), enable_comments: BOOL, show_reading_time: BOOL, show_view_counts: BOOL,
    show_author_bio: BOOL, show_share_buttons: BOOL, related_count: INT(0, 8),
  },
  seo: {
    google_analytics_id: (v) => (/^G-[A-Z0-9]+$/.test(String(v).trim()) ? String(v).trim() : ''),
    google_site_verification: TEXT(200), default_og_image: URL_OR_EMPTY,
    custom_head_code: CODE, custom_footer_code: CODE, robots_extra: TEXT(2000),
  },
  performance: {
    page_cache_enabled: BOOL, cache_ttl: INT(0, 3600), image_quality: ONE_OF(['auto', 'eco', 'best']),
    lazy_load_images: BOOL,
  },
  maintenance: {
    maintenance_mode: BOOL, maintenance_message: TEXT(500),
  },
};

async function saveSetting(key, value) {
  await query(`
    INSERT INTO website_settings (setting_key, setting_value) VALUES ($1, $2)
    ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
  `, [key, value]);
}

router.get('/', requireSuperAdmin, async (req, res, next) => {
  try {
    const [settings, socialLinks, categories] = await Promise.all([
      query(`SELECT setting_key, setting_value FROM website_settings`),
      query(`SELECT * FROM social_links ORDER BY sort_order ASC, id ASC`),
      query(`SELECT id, name, slug, color FROM categories WHERE is_active = true ORDER BY sort_order ASC, name ASC`),
    ]);
    const s = { ...SETTINGS_DEFAULTS };
    settings.rows.forEach(r => { if (r.setting_value !== null) s[r.setting_key] = r.setting_value; });
    res.render('admin/settings', {
      title: 'Website Settings - Motor Times Admin',
      s,
      socialLinks: socialLinks.rows,
      categoryOptions: categories.rows,
      cacheStats: cache.stats(),
      activeTab: ['general', 'appearance', 'homepage', 'articles', 'seo', 'performance', 'maintenance', 'social'].includes(req.query.tab) ? req.query.tab : 'general',
      isSuperAdmin: true,
    });
  } catch (err) { next(err); }
});

// Save one tab of settings
router.post('/', requireSuperAdmin, async (req, res) => {
  const tab = TABS[req.body.tab] ? req.body.tab : 'general';
  try {
    for (const [key, clean] of Object.entries(TABS[tab])) {
      // Checkboxes are absent when unchecked, so booleans always save; other fields only when posted
      const isBool = clean === BOOL;
      if (isBool || req.body[key] !== undefined) await saveSetting(key, clean(req.body[key]));
    }
    cache.clear();
    res.flash('success', 'Settings saved.');
  } catch (err) {
    console.error('Settings save error:', err);
    res.flash('error', 'Failed to save settings.');
  }
  res.redirect(`/admin/settings?tab=${tab}`);
});

// Clear every in-memory cache (pages, settings, categories, ads)
router.post('/clear-cache', requireSuperAdmin, (req, res) => {
  cache.clear();
  res.flash('success', 'Cache cleared. Visitors will see fresh pages immediately.');
  res.redirect('/admin/settings?tab=performance');
});

// Update social links
router.post('/social', requireSuperAdmin, async (req, res) => {
  try {
    const ids = [].concat(req.body.ids || []);
    const urls = [].concat(req.body.urls || []);
    const active = [].concat(req.body.active || []);
    for (let i = 0; i < ids.length; i++) {
      const url = (urls[i] || '').trim();
      await query(`UPDATE social_links SET url = $1, is_active = $2 WHERE id = $3`,
        [url || '#', active.includes(String(ids[i])) && !!url && url !== '#', ids[i]]);
    }
    cache.clear();
    res.flash('success', 'Social links updated.');
  } catch (err) {
    console.error('Social links save error:', err);
    res.flash('error', 'Failed to update social links.');
  }
  res.redirect('/admin/settings?tab=social');
});

module.exports = router;
