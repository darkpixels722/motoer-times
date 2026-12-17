const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query } = require('../../database/db');
const { requireSuperAdmin } = require('../../middleware/auth');

const ROLES = ['super_admin', 'admin'];
const isSelf = (req) => String(req.params.id) === String(req.session.user.id);

// List users
router.get('/', requireSuperAdmin, async (req, res, next) => {
  try {
    const users = await query(`
      SELECT u.id, u.username, u.email, u.role, u.full_name, u.profile_image, u.is_active, u.last_login, u.created_at,
             COUNT(a.id) as article_count
      FROM users u LEFT JOIN articles a ON a.created_by = u.id
      GROUP BY u.id ORDER BY u.created_at ASC
    `);
    res.render('admin/users', {
      title: 'Admin Users - Motor Times Admin',
      users: users.rows,
      isSuperAdmin: true,
    });
  } catch (err) { next(err); }
});

// New user form
router.get('/new', requireSuperAdmin, (req, res) => {
  res.render('admin/users_form', { title: 'New User - Motor Times Admin', editUser: null, isSuperAdmin: true });
});

// Edit user form
router.get('/:id/edit', requireSuperAdmin, async (req, res, next) => {
  try {
    const result = await query(`SELECT id, username, email, role, full_name, is_active FROM users WHERE id = $1`, [req.params.id]);
    if (!result.rows.length) {
      res.flash('error', 'User not found.');
      return res.redirect('/admin/users');
    }
    res.render('admin/users_form', {
      title: 'Edit User - Motor Times Admin',
      editUser: result.rows[0],
      isSelf: isSelf(req),
      isSuperAdmin: true,
    });
  } catch (err) { next(err); }
});

// Create user
router.post('/', requireSuperAdmin, async (req, res) => {
  const username = (req.body.username || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const full_name = (req.body.full_name || '').trim();
  const { password, role } = req.body;
  if (!username || !email || !full_name || !password || password.length < 8) {
    res.flash('error', 'Name, username, email and a password of at least 8 characters are required.');
    return res.redirect('/admin/users/new');
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    await query(`
      INSERT INTO users (username, email, password_hash, role, full_name, is_active)
      VALUES ($1, $2, $3, $4, $5, true)
    `, [username, email, hash, ROLES.includes(role) ? role : 'admin', full_name]);
    res.flash('success', `User ${full_name} created. They can now sign in at /admin.`);
    res.redirect('/admin/users');
  } catch (err) {
    res.flash('error', 'Failed to create user. That email or username is already taken.');
    res.redirect('/admin/users/new');
  }
});

// Update user
async function handleUpdateUser(req, res) {
  const { id } = req.params;
  const username = (req.body.username || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const full_name = (req.body.full_name || '').trim();
  const password = req.body.password || '';
  if (!username || !email || !full_name) {
    res.flash('error', 'Name, username and email are required.');
    return res.redirect(`/admin/users/${id}/edit`);
  }
  if (password && password.length < 8) {
    res.flash('error', 'New password must be at least 8 characters.');
    return res.redirect(`/admin/users/${id}/edit`);
  }
  // Don't let a super admin lock themselves out
  const self = isSelf(req);
  const role = self ? req.session.user.role : (ROLES.includes(req.body.role) ? req.body.role : 'admin');
  const is_active = self ? true : !!req.body.is_active;
  try {
    await query(`
      UPDATE users SET full_name=$1, username=$2, email=$3, role=$4, is_active=$5, updated_at=NOW() WHERE id=$6
    `, [full_name, username, email, role, is_active, id]);
    if (password) {
      await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [await bcrypt.hash(password, 12), id]);
    }
    if (self) Object.assign(req.session.user, { full_name, username, email });
    res.flash('success', `User ${full_name} updated${password ? ' (password changed)' : ''}.`);
    res.redirect('/admin/users');
  } catch {
    res.flash('error', 'Failed to update user. That email or username is already taken.');
    res.redirect(`/admin/users/${id}/edit`);
  }
}

router.post('/:id/edit', requireSuperAdmin, handleUpdateUser);
router.put('/:id', requireSuperAdmin, handleUpdateUser);

// Toggle user active
router.post('/:id/toggle', requireSuperAdmin, async (req, res) => {
  if (isSelf(req)) {
    res.flash('error', 'You cannot deactivate your own account.');
    return res.redirect('/admin/users');
  }
  try {
    await query(`UPDATE users SET is_active = NOT is_active WHERE id = $1`, [req.params.id]);
    res.flash('success', 'User status updated.');
  } catch {
    res.flash('error', 'Failed to update user.');
  }
  res.redirect('/admin/users');
});

// Delete user
router.delete('/:id', requireSuperAdmin, async (req, res) => {
  if (isSelf(req)) {
    res.flash('error', 'You cannot delete your own account.');
    return res.redirect('/admin/users');
  }
  try {
    await query(`DELETE FROM users WHERE id = $1`, [req.params.id]);
    res.flash('success', 'User deleted.');
  } catch {
    res.flash('error', 'This user has articles or activity and cannot be deleted. Deactivate them instead.');
  }
  res.redirect('/admin/users');
});

module.exports = router;
