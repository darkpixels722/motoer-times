const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { getAds, paginate, parsePage, settingInt } = require('../../utils/helpers');

// Renders a listing page. With a category it lists that category; without one
// it lists every published article (the "Latest News" page at /latest).
async function renderListing(req, res, category) {
  const page = parsePage(req.query.page);
  const perPage = settingInt(res.locals.settings, 'articles_per_page', 4, 50);
  const offset = (page - 1) * perPage;
  const where = category.id ? `a.status = 'published' AND a.category_id = $1` : `a.status = 'published'`;
  const args = category.id ? [category.id] : [];
  const n = args.length;

  // Independent queries run together
  const [countResult, articlesResult, trendingResult, adsSidebar] = await Promise.all([
    query(`SELECT COUNT(*) as total FROM articles a WHERE ${where}`, args),
    query(`
      SELECT a.id, a.title, a.slug, a.excerpt, a.featured_image, a.featured_image_alt, a.views, a.reading_time, a.published_at,
             c.name as category_name, c.slug as category_slug, c.color, au.name as author_name
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN authors au ON a.author_id = au.id
      WHERE ${where}
      ORDER BY a.published_at DESC
      LIMIT $${n + 1} OFFSET $${n + 2}
    `, [...args, perPage, offset]),
    query(`
      SELECT a.id, a.title, a.slug, a.views, a.published_at, c.name as category_name, c.slug as category_slug, c.color
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      WHERE ${where}
      ORDER BY a.views DESC LIMIT 5
    `, args),
    getAds('sidebar_top'),
  ]);
  const total = parseInt(countResult.rows[0].total);
  const pagination = paginate(total, page, perPage);

  res.render('public/category', {
    title: `${category.name} - Motor Times`,
    metaDescription: category.description || `Latest ${category.name} news, reviews and coverage on Motor Times.`,
    category,
    baseUrl: category.id ? `/category/${category.slug}` : '/latest',
    total,
    articles: articlesResult.rows,
    trending: trendingResult.rows,
    pagination,
    ads: { sidebar_top: adsSidebar[0] || null },
  });
}

// Category page: /category/:slug
router.get('/:slug', async (req, res, next) => {
  try {
    const catResult = await query(`SELECT * FROM categories WHERE slug = $1 AND is_active = true`, [req.params.slug]);
    if (!catResult.rows.length) {
      return res.status(404).render('public/404', { title: 'Category Not Found - Motor Times', metaDescription: '' });
    }
    await renderListing(req, res, catResult.rows[0]);
  } catch (err) {
    next(err);
  }
});

router.renderListing = renderListing;
module.exports = router;
