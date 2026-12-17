const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

const count = (sql, params) => query(sql, params).then(r => parseInt(r.rows[0].c, 10) || 0);

router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const isSuperAdmin = req.session.user.role === 'super_admin';
    const userId = req.session.user.id;
    // Regular admins only see numbers for their own articles
    const own = isSuperAdmin ? '' : 'AND created_by = $1';
    const ownParams = isSuperAdmin ? [] : [userId];

    const [
      totalArticles, publishedArticles, draftArticles, pendingArticles, totalViews,
      newInquiries, pendingComments, totalSubscribers,
      recentArticles, topArticles, chartData, activityLog,
    ] = await Promise.all([
      count(`SELECT COUNT(*) as c FROM articles WHERE true ${own}`, ownParams),
      count(`SELECT COUNT(*) as c FROM articles WHERE status = 'published' ${own}`, ownParams),
      count(`SELECT COUNT(*) as c FROM articles WHERE status IN ('draft', 'rejected') ${own}`, ownParams),
      count(`SELECT COUNT(*) as c FROM articles WHERE status = 'submitted' ${own}`, ownParams),
      count(`SELECT COALESCE(SUM(views), 0) as c FROM articles WHERE status = 'published' ${own}`, ownParams),
      count(`SELECT COUNT(*) as c FROM inquiries WHERE status = 'new'`),
      count(`SELECT COUNT(*) as c FROM comments WHERE is_approved = false`),
      count(`SELECT COUNT(*) as c FROM newsletter_subscribers WHERE is_active = true`),
      query(`
        SELECT a.id, a.title, a.slug, a.status, a.updated_at, c.name as category_name, c.color, u.full_name as creator_name
        FROM articles a LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN users u ON a.created_by = u.id
        WHERE true ${own.replace('created_by', 'a.created_by')}
        ORDER BY a.updated_at DESC NULLS LAST, a.created_at DESC LIMIT 8
      `, ownParams),
      query(`
        SELECT a.id, a.title, a.views FROM articles a
        WHERE a.status = 'published' ${own.replace('created_by', 'a.created_by')}
        ORDER BY a.views DESC LIMIT 5
      `, ownParams),
      query(`
        SELECT TO_CHAR(m, 'Mon') as month, COUNT(a.id) as count
        FROM generate_series(DATE_TRUNC('month', NOW()) - INTERVAL '5 months', DATE_TRUNC('month', NOW()), INTERVAL '1 month') m
        LEFT JOIN articles a ON DATE_TRUNC('month', a.published_at) = m AND a.status = 'published'
        GROUP BY m ORDER BY m ASC
      `),
      query(`
        SELECT al.action, al.details, al.created_at, al.article_id, a.title as article_title, u.full_name as user_name
        FROM article_activity_log al
        LEFT JOIN articles a ON al.article_id = a.id
        LEFT JOIN users u ON al.user_id = u.id
        ${isSuperAdmin ? '' : 'WHERE a.created_by = $1'}
        ORDER BY al.created_at DESC LIMIT 8
      `, ownParams),
    ]);

    let recentInquiries = { rows: [] };
    if (isSuperAdmin) {
      recentInquiries = await query(`SELECT id, name, subject, status, created_at FROM inquiries ORDER BY created_at DESC LIMIT 5`);
    }

    res.render('admin/dashboard', {
      title: 'Dashboard - Motor Times Admin',
      stats: {
        totalArticles, publishedArticles, draftArticles, pendingArticles, totalViews,
        newInquiries, pendingComments, totalSubscribers,
      },
      recentArticles: recentArticles.rows,
      recentInquiries: recentInquiries.rows,
      topArticles: topArticles.rows,
      chartData: chartData.rows.map(r => ({ month: r.month, count: parseInt(r.count, 10) })),
      activityLog: activityLog.rows,
      isSuperAdmin,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
