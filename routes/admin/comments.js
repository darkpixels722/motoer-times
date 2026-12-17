const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

// List comments (pending first by default)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = ['pending', 'approved', 'all'].includes(req.query.status) ? req.query.status : 'pending';
    const approvedParam = filter === 'all' ? null : filter === 'approved';

    const [comments, counts] = await Promise.all([
      query(`
        SELECT cm.*, a.title as article_title, a.slug as article_slug
        FROM comments cm
        LEFT JOIN articles a ON cm.article_id = a.id
        WHERE ($1::boolean IS NULL OR cm.is_approved = $1)
        ORDER BY cm.created_at DESC
        LIMIT 200
      `, [approvedParam]),
      query(`
        SELECT COUNT(*) FILTER (WHERE NOT is_approved) as pending,
               COUNT(*) FILTER (WHERE is_approved) as approved,
               COUNT(*) as total
        FROM comments
      `),
    ]);

    res.render('admin/comments', {
      title: 'Comments - Motor Times Admin',
      comments: comments.rows,
      filter,
      counts: counts.rows[0],
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Approve / unapprove
router.post('/:id/approve', requireAuth, async (req, res) => {
  try {
    await query(`UPDATE comments SET is_approved = true WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Comment approved and now visible on the article.');
  } catch (err) {
    res.flash('error', 'Failed to approve comment.');
  }
  res.redirect(req.get('Referrer') || '/admin/comments');
});

router.post('/:id/unapprove', requireAuth, async (req, res) => {
  try {
    await query(`UPDATE comments SET is_approved = false WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Comment hidden from the article.');
  } catch (err) {
    res.flash('error', 'Failed to update comment.');
  }
  res.redirect(req.get('Referrer') || '/admin/comments');
});

// Delete
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await query(`DELETE FROM comments WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Comment deleted.');
  } catch (err) {
    res.flash('error', 'Failed to delete comment.');
  }
  res.redirect(req.get('Referrer') || '/admin/comments');
});

module.exports = router;
