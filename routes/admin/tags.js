const express = require('express');
const router = express.Router();
const slugify = require('slugify');
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const tags = await query(`
      SELECT t.*, COUNT(at2.article_id) as article_count
      FROM tags t LEFT JOIN article_tags at2 ON t.id = at2.tag_id
      GROUP BY t.id ORDER BY t.name ASC
    `);
    res.render('admin/tags', {
      title: 'Tags - Motor Times Admin',
      tags: tags.rows,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

router.post('/', requireAuth, async (req, res) => {
  const { name } = req.body;
  try {
    const slug = slugify(name, { lower: true, strict: true });
    await query(`INSERT INTO tags (name, slug) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [name, slug]);
    res.redirect('/admin/tags');
  } catch { res.redirect('/admin/tags'); }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await query(`DELETE FROM tags WHERE id = $1`, [req.params.id]);
    res.redirect('/admin/tags');
  } catch { res.redirect('/admin/tags'); }
});

module.exports = router;
