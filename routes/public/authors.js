const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { paginate, parsePage, settingInt } = require('../../utils/helpers');

// Author profile page
router.get('/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const page = parsePage(req.query.page);
    const perPage = settingInt(res.locals.settings, 'articles_per_page', 4, 50);
    const offset = (page - 1) * perPage;

    const authorResult = await query(`SELECT * FROM authors WHERE slug = $1 AND is_active = true`, [slug]);
    if (!authorResult.rows.length) {
      return res.status(404).render('public/404', { title: 'Author Not Found - Motor Times', metaDescription: '' });
    }
    const author = authorResult.rows[0];

    const countResult = await query(`
      SELECT COUNT(*) as total FROM articles WHERE author_id = $1 AND status = 'published'
    `, [author.id]);
    const total = parseInt(countResult.rows[0].total);
    const pagination = paginate(total, page, perPage);

    const articlesResult = await query(`
      SELECT a.*, c.name as category_name, c.name as cat_name, c.slug as category_slug, c.color, c.color as cat_color
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      WHERE a.author_id = $1 AND a.status = 'published'
      ORDER BY a.published_at DESC
      LIMIT $2 OFFSET $3
    `, [author.id, perPage, offset]);

    res.render('public/author', {
      title: `${author.name} - Motor Times Author`,
      metaDescription: author.bio || `Read articles by ${author.name} on Motor Times.`,
      author,
      total,
      articles: articlesResult.rows,
      pagination,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
