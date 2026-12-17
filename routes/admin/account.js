const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await query(`SELECT id, username, email, full_name, role, last_login, created_at FROM users WHERE id = $1`, [req.session.user.id]);
    if (!result.rows.length) return res.redirect('/admin/logout');
    res.render('admin/account', {
      title: 'My Account - Motor Times Admin',
      account: result.rows[0],
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Update own name and email
router.post('/', requireAuth, async (req, res) => {
  const full_name = (req.body.full_name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  if (!full_name || !email.includes('@')) {
    res.flash('error', 'Please enter your name and a valid email.');
    return res.redirect('/admin/account');
  }
  try {
    await query(`UPDATE users SET full_name = $1, email = $2, updated_at = NOW() WHERE id = $3`, [full_name, email, req.session.user.id]);
    Object.assign(req.session.user, { full_name, email });
    res.flash('success', 'Profile updated.');
  } catch {
    res.flash('error', 'That email is already used by another account.');
  }
  res.redirect('/admin/account');
});

// Change own password
router.post('/password', requireAuth, async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;
  if (!new_password || new_password.length < 8) {
    res.flash('error', 'New password must be at least 8 characters.');
    return res.redirect('/admin/account');
  }
  if (new_password !== confirm_password) {
    res.flash('error', 'The two new passwords do not match.');
    return res.redirect('/admin/account');
  }
  try {
    const result = await query(`SELECT password_hash FROM users WHERE id = $1`, [req.session.user.id]);
    const ok = result.rows.length && await bcrypt.compare(current_password || '', result.rows[0].password_hash);
    if (!ok) {
      res.flash('error', 'Your current password is incorrect.');
      return res.redirect('/admin/account');
    }
    await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [await bcrypt.hash(new_password, 12), req.session.user.id]);
    res.flash('success', 'Password changed.');
  } catch (err) {
    console.error('Password change error:', err);
    res.flash('error', 'Failed to change password.');
  }
  res.redirect('/admin/account');
});

module.exports = router;
