const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [topArticles, byCategory, totals, monthly, adStats, byAuthor] = await Promise.all([
      query(`
        SELECT a.id, a.title, a.slug, a.views, a.published_at, c.name as category_name, c.color
        FROM articles a LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.status = 'published'
        ORDER BY a.views DESC LIMIT 10
      `),
      query(`
        SELECT c.name, c.color, COUNT(a.id) as article_count, COALESCE(SUM(a.views), 0) as views
        FROM categories c
        LEFT JOIN articles a ON a.category_id = c.id AND a.status = 'published'
        GROUP BY c.id, c.name, c.color ORDER BY views DESC, article_count DESC
      `),
      query(`
        SELECT
          (SELECT COALESCE(SUM(views), 0) FROM articles WHERE status = 'published') as total_views,
          (SELECT COUNT(*) FROM articles WHERE status = 'published') as published,
          (SELECT COUNT(*) FROM newsletter_subscribers WHERE is_active = true) as subscribers,
          (SELECT COUNT(*) FROM comments WHERE is_approved = true) as comments
      `),
      query(`
        SELECT TO_CHAR(m, 'Mon YY') as month, COUNT(a.id) as count
        FROM generate_series(DATE_TRUNC('month', NOW()) - INTERVAL '11 months', DATE_TRUNC('month', NOW()), INTERVAL '1 month') m
        LEFT JOIN articles a ON DATE_TRUNC('month', a.published_at) = m AND a.status = 'published'
        GROUP BY m ORDER BY m ASC
      `),
      query(`
        SELECT name, position, impressions, clicks, is_active FROM advertisements
        ORDER BY impressions DESC LIMIT 10
      `),
      query(`
        SELECT au.name, COUNT(a.id) as article_count, COALESCE(SUM(a.views), 0) as views
        FROM authors au JOIN articles a ON a.author_id = au.id AND a.status = 'published'
        GROUP BY au.id, au.name ORDER BY views DESC LIMIT 8
      `),
    ]);

    const t = totals.rows[0];
    const toInt = (v) => parseInt(v, 10) || 0;
    res.render('admin/analytics', {
      title: 'Analytics - Motor Times Admin',
      topArticles: topArticles.rows,
      categoryStats: byCategory.rows.map(c => ({ ...c, article_count: toInt(c.article_count), views: toInt(c.views) })),
      authorStats: byAuthor.rows.map(a => ({ ...a, article_count: toInt(a.article_count), views: toInt(a.views) })),
      totalViews: toInt(t.total_views),
      publishedCount: toInt(t.published),
      subscriberCount: toInt(t.subscribers),
      commentCount: toInt(t.comments),
      monthly: monthly.rows.map(r => ({ month: r.month, count: toInt(r.count) })),
      adStats: adStats.rows,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

module.exports = router;
