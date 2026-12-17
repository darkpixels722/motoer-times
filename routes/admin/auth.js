const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { query } = require('../../database/db');
const { redirectIfAuth } = require('../../middleware/auth');

// Rate limit login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please try again in 15 minutes.',
  standardHeaders: true,
  legacyHeaders: false,
});

// GET /admin - redirect to login or dashboard
router.get('/', (req, res) => {
  if (req.session && req.session.user) return res.redirect('/admin/dashboard');
  res.redirect('/admin/login');
});

// GET /admin/login
router.get('/login', redirectIfAuth, (req, res) => {
  res.render('admin/login', {
    layout: false,
    title: 'Admin Login - Motor Times',
    error: null,
    email: '',
  });
});

// POST /admin/login
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.render('admin/login', {
      layout: false,
      title: 'Admin Login - Motor Times',
      error: 'Email and password are required.',
      email: email || '',
    });
  }
  try {
    const result = await query(`SELECT * FROM users WHERE email = $1 AND is_active = true`, [email.toLowerCase().trim()]);
    if (!result.rows.length) {
      return res.render('admin/login', {
        layout: false,
        title: 'Admin Login - Motor Times',
        error: 'Invalid email or password.',
        email,
      });
    }
    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.render('admin/login', {
        layout: false,
        title: 'Admin Login - Motor Times',
        error: 'Invalid email or password.',
        email,
      });
    }
    // Update last login
    await query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

    // Only allow redirects back into the admin area
    const savedReturnTo = req.session.returnTo;
    const returnTo = typeof savedReturnTo === 'string' && savedReturnTo.startsWith('/admin') && !savedReturnTo.startsWith('//')
      ? savedReturnTo : '/admin/dashboard';

    // Issue a fresh session ID on login to prevent session fixation
    req.session.regenerate((regenErr) => {
      if (regenErr) {
        console.error('Session regenerate error:', regenErr);
        return res.render('admin/login', { layout: false, title: 'Admin Login - Motor Times', error: 'Login failed. Please try again.', email });
      }
      req.session.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        full_name: user.full_name,
        profile_image: user.profile_image,
      };
      req.session.save(() => res.redirect(returnTo));
    });
  } catch (err) {
    console.error('Login error:', err);
    res.render('admin/login', {
      layout: false,
      title: 'Admin Login - Motor Times',
      error: 'Login failed. Please try again.',
      email,
    });
  }
});

// GET /admin/logout
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

module.exports = router;
