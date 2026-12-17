const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireSuperAdmin } = require('../../middleware/auth');

// Slots the public homepage actually renders, in display order
const SLOTS = [
  { key: 'hero_main', label: 'Hero — Main Story', group: 'hero' },
  { key: 'hero_secondary_1', label: 'Hero — Side Story 1', group: 'hero' },
  { key: 'hero_secondary_2', label: 'Hero — Side Story 2', group: 'hero' },
  { key: 'hero_secondary_3', label: 'Hero — Side Story 3', group: 'hero' },
  { key: 'trending_1', label: 'Trending #1', group: 'trending' },
  { key: 'trending_2', label: 'Trending #2', group: 'trending' },
  { key: 'trending_3', label: 'Trending #3', group: 'trending' },
  { key: 'trending_4', label: 'Trending #4', group: 'trending' },
];

router.get('/', requireSuperAdmin, async (req, res, next) => {
  try {
    const [articles, slots, breakingNews] = await Promise.all([
      query(`
        SELECT a.id, a.title, a.featured_image, a.published_at, c.name as cat_name
        FROM articles a LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.status = 'published'
        ORDER BY a.published_at DESC LIMIT 200
      `),
      query(`
        SELECT hs.slot_name, hs.article_id, a.title, a.featured_image, a.status
        FROM homepage_settings hs LEFT JOIN articles a ON hs.article_id = a.id
      `),
      query(`SELECT * FROM breaking_news ORDER BY sort_order ASC, id ASC`),
    ]);
    const slotMap = {};
    slots.rows.forEach(r => { slotMap[r.slot_name] = r; });
    res.render('admin/homepage', {
      title: 'Homepage Control - Motor Times Admin',
      slotDefs: SLOTS,
      slotMap,
      publishedArticles: articles.rows,
      breakingNews: breakingNews.rows,
      isSuperAdmin: true,
    });
  } catch (err) { next(err); }
});

// Save all slots at once
router.post('/slots', requireSuperAdmin, async (req, res) => {
  try {
    for (const slot of SLOTS) {
      const id = /^\d+$/.test(String(req.body[slot.key] || '')) ? parseInt(req.body[slot.key], 10) : null;
      await query(`
        INSERT INTO homepage_settings (slot_name, article_id, sort_order) VALUES ($1, $2, $3)
        ON CONFLICT (slot_name) DO UPDATE SET article_id = EXCLUDED.article_id, updated_at = NOW()
      `, [slot.key, id, SLOTS.indexOf(slot)]);
    }
    res.flash('success', 'Homepage layout saved.');
  } catch (err) {
    console.error('Homepage slots error:', err);
    res.flash('error', 'Failed to save homepage layout.');
  }
  res.redirect('/admin/homepage');
});

// Breaking news CRUD
router.post('/breaking-news', requireSuperAdmin, async (req, res) => {
  const text = (req.body.text || '').trim().slice(0, 300);
  const url = (req.body.url || '').trim();
  if (!text) {
    res.flash('error', 'Breaking news text is required.');
    return res.redirect('/admin/homepage');
  }
  try {
    await query(`
      INSERT INTO breaking_news (text, url, is_active, sort_order)
      VALUES ($1, $2, true, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM breaking_news))
    `, [text, url || null]);
    res.flash('success', 'Breaking news item added.');
  } catch {
    res.flash('error', 'Failed to add breaking news item.');
  }
  res.redirect('/admin/homepage');
});

router.post('/breaking-news/:id/toggle', requireSuperAdmin, async (req, res) => {
  try {
    await query(`UPDATE breaking_news SET is_active = NOT is_active WHERE id = $1`, [req.params.id]);
  } catch {
    res.flash('error', 'Failed to update item.');
  }
  res.redirect('/admin/homepage');
});

// Move an item up or down in the ticker
router.post('/breaking-news/:id/move', requireSuperAdmin, async (req, res) => {
  try {
    const items = (await query(`SELECT id FROM breaking_news ORDER BY sort_order ASC, id ASC`)).rows.map(r => r.id);
    const i = items.indexOf(parseInt(req.params.id, 10));
    const j = req.body.dir === 'up' ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < items.length) {
      [items[i], items[j]] = [items[j], items[i]];
      for (let k = 0; k < items.length; k++) {
        await query(`UPDATE breaking_news SET sort_order = $1 WHERE id = $2`, [k + 1, items[k]]);
      }
    }
  } catch {
    res.flash('error', 'Failed to reorder items.');
  }
  res.redirect('/admin/homepage');
});

router.delete('/breaking-news/:id', requireSuperAdmin, async (req, res) => {
  try {
    await query(`DELETE FROM breaking_news WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Breaking news item removed.');
  } catch {
    res.flash('error', 'Failed to remove item.');
  }
  res.redirect('/admin/homepage');
});

module.exports = router;
