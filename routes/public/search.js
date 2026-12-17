const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { paginate, parsePage, settingInt } = require('../../utils/helpers');

router.get('/', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const page = parsePage(req.query.page);
    const perPage = settingInt(res.locals.settings, 'articles_per_page', 4, 50);
    const offset = (page - 1) * perPage;

    if (!q) {
      return res.render('public/search', {
        title: 'Search - Motor Times',
        metaDescription: 'Search Motor Times for automotive news, reviews, and more.',
        query: '',
        articles: [],
        pagination: null,
      });
    }

    const searchTerm = `%${q}%`;
    const countResult = await query(`
      SELECT COUNT(*) as total
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN authors au ON a.author_id = au.id
      WHERE a.status = 'published'
        AND (a.title ILIKE $1 OR a.excerpt ILIKE $1 OR a.content ILIKE $1
             OR c.name ILIKE $1 OR au.name ILIKE $1)
    `, [searchTerm]);

    const total = parseInt(countResult.rows[0].total);
    const pagination = paginate(total, page, perPage);

    const articlesResult = await query(`
      SELECT a.*, c.name as category_name, c.name as cat_name, c.slug as category_slug, c.slug as cat_slug, c.color, c.color as cat_color,
             au.name as author_name
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN authors au ON a.author_id = au.id
      WHERE a.status = 'published'
        AND (a.title ILIKE $1 OR a.excerpt ILIKE $1 OR a.content ILIKE $1
             OR c.name ILIKE $1 OR au.name ILIKE $1)
      ORDER BY a.published_at DESC
      LIMIT $2 OFFSET $3
    `, [searchTerm, perPage, offset]);

    res.render('public/search', {
      title: `Search: "${q}" - Motor Times`,
      metaDescription: `Search results for "${q}" on Motor Times.`,
      q,
      query: q,
      total,
      articles: articlesResult.rows,
      pagination,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
