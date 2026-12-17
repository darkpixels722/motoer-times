const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');

// Newsletter Subscribe
router.post('/subscribe', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const name = (req.body.name || '').trim();
  if (!email || !email.includes('@')) {
    return res.json({ success: false, message: 'Please provide a valid email address.' });
  }
  try {
    await query(`
      INSERT INTO newsletter_subscribers (email, name, is_active)
      VALUES ($1, $2, true)
      ON CONFLICT (email) DO UPDATE SET is_active = true
    `, [email, name || null]);
    res.json({ success: true, message: 'Thank you for subscribing to Motor Times!' });
  } catch (err) {
    console.error('Subscribe error:', err);
    res.json({ success: false, message: 'Subscription failed. Please try again.' });
  }
});

// Submit comment
router.post('/comments', async (req, res) => {
  const { article_id } = req.body;
  const author_name = (req.body.author_name || '').trim().slice(0, 100);
  const author_email = (req.body.author_email || '').trim().slice(0, 255);
  const content = (req.body.content || '').trim().slice(0, 5000);
  if (!/^\d+$/.test(String(article_id || '')) || !author_name || !author_email.includes('@') || !content) {
    if (req.headers['content-type'] && req.headers['content-type'].includes('application/json')) {
      return res.json({ success: false, message: 'All fields are required.' });
    }
    req.flash('error', 'Please fill in your name, a valid email and your comment.');
    return res.redirect(req.get('Referrer') || '/');
  }
  try {
    // Only accept comments on published articles that allow them
    const articleCheck = await query(`SELECT id FROM articles WHERE id = $1 AND status = 'published' AND allow_comments IS NOT FALSE`, [article_id]);
    if (!articleCheck.rows.length) return res.redirect(req.get('Referrer') || '/');
    await query(`
      INSERT INTO comments (article_id, author_name, author_email, content, is_approved)
      VALUES ($1, $2, $3, $4, false)
    `, [article_id, author_name, author_email, content]);
    if (req.headers.accept && req.headers.accept.includes('application/json')) {
      return res.json({ success: true, message: 'Your comment has been submitted for review!' });
    }
    req.session.flash = req.session.flash || {};
    req.session.flash.success = 'Your comment has been submitted and is awaiting moderation.';
    res.redirect(req.get('Referrer') || '/');
  } catch (err) {
    console.error('Comment error:', err);
    res.redirect(req.get('Referrer') || '/');
  }
});

// Ad impression
router.post('/ad-impression/:adId', async (req, res) => {
  if (!/^\d+$/.test(req.params.adId)) return res.json({ success: false });
  try {
    await query(`UPDATE advertisements SET impressions = impressions + 1 WHERE id = $1`, [req.params.adId]);
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});

// Ad click
router.post('/ad-click/:adId', async (req, res) => {
  if (!/^\d+$/.test(req.params.adId)) return res.json({ success: false });
  try {
    await query(`UPDATE advertisements SET clicks = clicks + 1 WHERE id = $1`, [req.params.adId]);
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});

// Search suggest
router.get('/search-suggest', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q || q.length < 2) return res.json([]);
  try {
    const result = await query(`
      SELECT title, slug FROM articles
      WHERE status = 'published' AND title ILIKE $1
      LIMIT 8
    `, [`%${q}%`]);
    res.json(result.rows);
  } catch {
    res.json([]);
  }
});

module.exports = router;
