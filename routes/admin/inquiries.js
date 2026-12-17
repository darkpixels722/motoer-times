const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

const INQUIRY_STATUSES = ['new', 'read', 'responded', 'archived'];

// List inquiries
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const status = INQUIRY_STATUSES.includes(req.query.status) ? req.query.status : 'all';
    const inquiries = status === 'all'
      ? await query(`SELECT * FROM inquiries ORDER BY created_at DESC`)
      : await query(`SELECT * FROM inquiries WHERE status = $1 ORDER BY created_at DESC`, [status]);
    const counts = await query(`
      SELECT status, COUNT(*) as count FROM inquiries GROUP BY status
    `);
    const statusCounts = { new: 0, read: 0, responded: 0, archived: 0 };
    counts.rows.forEach(r => { statusCounts[r.status] = parseInt(r.count); });

    res.render('admin/inquiries', {
      title: 'Inquiries - Motor Times Admin',
      inquiries: inquiries.rows,
      currentStatus: status,
      statusCounts,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// View single inquiry
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const inquiry = await query(`SELECT * FROM inquiries WHERE id = $1`, [req.params.id]);
    if (!inquiry.rows.length) return res.redirect('/admin/inquiries');
    // Mark as read
    if (inquiry.rows[0].status === 'new') {
      await query(`UPDATE inquiries SET status = 'read', updated_at = NOW() WHERE id = $1`, [req.params.id]);
    }
    res.render('admin/inquiry_view', {
      title: 'Inquiry Detail - Motor Times Admin',
      inquiry: inquiry.rows[0],
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Update inquiry status
router.post('/:id/status', requireAuth, async (req, res) => {
  const { status, notes } = req.body;
  if (!INQUIRY_STATUSES.includes(status)) return res.redirect(`/admin/inquiries/${req.params.id}`);
  try {
    await query(`UPDATE inquiries SET status = $1, notes = COALESCE($2, notes), updated_at = NOW() WHERE id = $3`, [status, notes || null, req.params.id]);
    res.flash('success', 'Inquiry status updated.');
    res.redirect(`/admin/inquiries/${req.params.id}`);
  } catch { res.redirect('/admin/inquiries'); }
});

// Delete inquiry
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await query(`DELETE FROM inquiries WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Inquiry deleted.');
    res.redirect('/admin/inquiries');
  } catch { res.redirect('/admin/inquiries'); }
});

module.exports = router;
