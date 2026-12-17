const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { getAds, settingInt } = require('../../utils/helpers');

const ARTICLE_COLS = `
  a.id, a.title, a.slug, a.excerpt, a.featured_image, a.featured_image_alt, a.is_breaking,
  a.views, a.reading_time, a.published_at,
  c.name as category_name, c.slug as category_slug, c.color,
  au.name as author_name, au.slug as author_slug`;

// Homepage
router.get('/', async (req, res, next) => {
  try {
    const settings = res.locals.settings;
    const latestCount = settingInt(settings, 'home_latest_count', 3, 24);
    const trendingCount = settingInt(settings, 'home_trending_count', 3, 10);
    const sectionCount = settingInt(settings, 'home_section_count', 2, 8);
    const sectionSlugs = String(settings.home_sections || '')
      .split(',').map(s => s.trim()).filter(Boolean).slice(0, 12);

    // Everything is independent, so run the queries at the same time
    const [heroSlots, latestResult, trendingResult, sectionResult, headerBannerAds, sidebarTopAds] = await Promise.all([
      // Hero featured articles from homepage_settings
      query(`
        SELECT hs.slot_name, ${ARTICLE_COLS}
        FROM homepage_settings hs
        LEFT JOIN articles a ON hs.article_id = a.id AND a.status = 'published'
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN authors au ON a.author_id = au.id
        WHERE hs.slot_name LIKE 'hero%'
        ORDER BY hs.sort_order ASC
      `),
      // Latest news (one extra row so a hero fallback never needs a second query)
      query(`
        SELECT ${ARTICLE_COLS}
        FROM articles a
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN authors au ON a.author_id = au.id
        WHERE a.status = 'published'
        ORDER BY a.published_at DESC
        LIMIT $1
      `, [latestCount]),
      // Trending: articles pinned in Homepage Control first, then most viewed
      query(`
        SELECT ${ARTICLE_COLS},
               (SELECT MIN(hs.sort_order) FROM homepage_settings hs
                 WHERE hs.article_id = a.id AND hs.slot_name LIKE 'trending%') as pin_order
        FROM articles a
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN authors au ON a.author_id = au.id
        WHERE a.status = 'published'
        ORDER BY pin_order ASC NULLS LAST, a.views DESC, a.published_at DESC
        LIMIT $1
      `, [trendingCount]),
      // All category sections in ONE query instead of one per category
      sectionSlugs.length ? query(`
        SELECT * FROM (
          SELECT ${ARTICLE_COLS},
                 ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY a.published_at DESC) as rn
          FROM articles a
          JOIN categories c ON a.category_id = c.id AND c.slug = ANY($1)
          LEFT JOIN authors au ON a.author_id = au.id
          WHERE a.status = 'published'
        ) t WHERE rn <= $2
        ORDER BY array_position($1::text[], category_slug), published_at DESC
      `, [sectionSlugs, sectionCount]) : Promise.resolve({ rows: [] }),
      getAds('header_banner'),
      getAds('sidebar_top'),
    ]);

    const heroMain = heroSlots.rows.find(r => r.slot_name === 'hero_main' && r.id) || latestResult.rows[0] || null;
    const heroSecondary = heroSlots.rows.filter(r => r.slot_name.startsWith('hero_secondary') && r.id);

    // Group section rows by category, preserving the configured order
    const sectionMap = new Map();
    sectionResult.rows.forEach(r => {
      if (!sectionMap.has(r.category_slug)) {
        sectionMap.set(r.category_slug, { slug: r.category_slug, name: r.category_name, color: r.color, articles: [] });
      }
      sectionMap.get(r.category_slug).articles.push(r);
    });
    const categorySections = sectionSlugs.map(s => sectionMap.get(s)).filter(Boolean);

    res.render('public/index', {
      title: `${settings.site_name || 'Motor Times'} — ${settings.site_tagline || 'Automotive News & Magazine'}`,
      metaDescription: settings.site_description || 'Motor Times is your premier source for automotive news, car reviews, bike reviews, EV news, motorsport coverage, and everything automotive.',
      ogImage: (heroMain && heroMain.featured_image) || settings.default_og_image || '',
      heroMain,
      heroSecondary,
      latestArticles: latestResult.rows,
      trending: trendingResult.rows,
      categorySections,
      ads: {
        header_banner: headerBannerAds[0] || null,
        sidebar_top: sidebarTopAds[0] || null,
      },
    });
  } catch (err) {
    console.error('Homepage error:', err);
    next(err);
  }
});

// All latest stories (homepage "View All")
router.get('/latest', async (req, res, next) => {
  try {
    await require('./categories').renderListing(req, res, {
      id: null, name: 'Latest News', slug: 'latest', color: '#D4A017', icon: 'newspaper',
      description: 'Every story from Motor Times, newest first.',
    });
  } catch (err) {
    next(err);
  }
});

// Sitemap
router.get('/sitemap.xml', async (req, res) => {
  try {
    const [articles, categories] = await Promise.all([
      query(`SELECT slug, updated_at FROM articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 1000`),
      query(`SELECT slug FROM categories WHERE is_active = true`),
    ]);
    const siteUrl = res.locals.siteUrl;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${siteUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`;

    categories.rows.forEach(c => {
      xml += `\n  <url><loc>${siteUrl}/category/${c.slug}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`;
    });

    articles.rows.forEach(a => {
      const lastmod = a.updated_at ? new Date(a.updated_at).toISOString().split('T')[0] : '';
      xml += `\n  <url><loc>${siteUrl}/article/${a.slug}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`;
    });

    xml += '\n</urlset>';
    res.setHeader('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) {
    res.status(500).send('Error generating sitemap');
  }
});

// Robots.txt
router.get('/robots.txt', (req, res) => {
  const siteUrl = res.locals.siteUrl;
  const extra = String(res.locals.settings.robots_extra || '').trim();
  res.setHeader('Content-Type', 'text/plain');
  res.send(`User-agent: *\nDisallow: /admin/\n${extra ? extra + '\n' : ''}Sitemap: ${siteUrl}/sitemap.xml\n`);
});

// Web app manifest (lets phones "install" the site; theme colour matches the header)
router.get('/manifest.webmanifest', (req, res) => {
  const s = res.locals.settings;
  res.setHeader('Content-Type', 'application/manifest+json');
  res.send(JSON.stringify({
    name: s.site_name || 'Motor Times',
    short_name: (s.site_name || 'Motor Times').slice(0, 12),
    description: s.site_description || '',
    start_url: '/',
    display: 'standalone',
    background_color: '#121212',
    theme_color: '#121212',
    icons: [{ src: '/images/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }));
});

module.exports = router;
