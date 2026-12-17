const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { getAds, paginate, parsePage, settingInt, isOn } = require('../../utils/helpers');
const views = require('../../utils/views');

const CARD_COLS = `
  a.id, a.title, a.slug, a.excerpt, a.featured_image, a.featured_image_alt,
  a.views, a.reading_time, a.published_at,
  c.name as category_name, c.slug as category_slug, c.color`;

// Tag archive: /article/tag/:slug
router.get('/tag/:slug', async (req, res, next) => {
  try {
    const tagResult = await query(`SELECT * FROM tags WHERE slug = $1`, [req.params.slug]);
    if (!tagResult.rows.length) {
      return res.status(404).render('public/404', { title: 'Tag Not Found - Motor Times', metaDescription: '' });
    }
    const tag = tagResult.rows[0];
    const page = parsePage(req.query.page);
    const perPage = settingInt(res.locals.settings, 'articles_per_page', 4, 50);

    const [countResult, articlesResult] = await Promise.all([
      query(`
        SELECT COUNT(*) as total FROM articles a
        JOIN article_tags at2 ON at2.article_id = a.id
        WHERE at2.tag_id = $1 AND a.status = 'published'
      `, [tag.id]),
      query(`
        SELECT ${CARD_COLS}, au.name as author_name
        FROM articles a
        JOIN article_tags at2 ON at2.article_id = a.id
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN authors au ON a.author_id = au.id
        WHERE at2.tag_id = $1 AND a.status = 'published'
        ORDER BY a.published_at DESC
        LIMIT $2 OFFSET $3
      `, [tag.id, perPage, (page - 1) * perPage]),
    ]);
    const total = parseInt(countResult.rows[0].total);

    res.render('public/search', {
      title: `#${tag.name} - Motor Times`,
      metaDescription: `Latest Motor Times articles tagged ${tag.name}.`,
      heading: `#${tag.name}`,
      q: '',
      query: '',
      tag,
      total,
      articles: articlesResult.rows,
      pagination: paginate(total, page, perPage),
      pageBaseUrl: `/article/tag/${tag.slug}?`,
    });
  } catch (err) {
    next(err);
  }
});

// Single article page
router.get('/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const settings = res.locals.settings;

    const articleResult = await query(`
      SELECT a.*, c.name as category_name, c.slug as category_slug, c.color,
             au.name as author_name, au.slug as author_slug, au.bio as author_bio,
             au.profile_image as author_image, au.twitter as author_twitter,
             au.instagram as author_instagram
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN authors au ON a.author_id = au.id
      WHERE a.slug = $1 AND a.status = 'published'
    `, [slug]);

    if (articleResult.rows.length === 0) {
      return res.status(404).render('public/404', {
        title: 'Article Not Found - Motor Times',
        metaDescription: 'The article you are looking for could not be found.',
      });
    }

    const article = articleResult.rows[0];
    const siteUrl = res.locals.siteUrl;
    const relatedCount = settingInt(settings, 'related_count', 0, 8);
    const commentsOn = isOn(settings.enable_comments) && article.allow_comments !== false;

    // Views are batched in memory and written every few seconds (also counted on cache hits)
    if (!res.locals.user) views.hit(article.slug);

    // Run the independent queries in parallel for a faster page
    const [tagsResult, relatedResult, trendingResult, commentsResult, sidebarAds, inArticleAds, articleBottomAds] = await Promise.all([
      query(`
        SELECT t.* FROM tags t
        JOIN article_tags at2 ON t.id = at2.tag_id
        WHERE at2.article_id = $1
      `, [article.id]),
      relatedCount > 0 ? query(`
        SELECT ${CARD_COLS}
        FROM articles a
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.status = 'published' AND a.id != $1 AND a.category_id = $2
        ORDER BY a.published_at DESC
        LIMIT $3
      `, [article.id, article.category_id, relatedCount]) : Promise.resolve({ rows: [] }),
      query(`
        SELECT ${CARD_COLS}
        FROM articles a
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.status = 'published' AND a.id != $1
        ORDER BY a.views DESC
        LIMIT 5
      `, [article.id]),
      // Approved comments (email intentionally not selected — never shown publicly)
      commentsOn ? query(`
        SELECT id, author_name, content, created_at FROM comments
        WHERE article_id = $1 AND is_approved = true AND parent_id IS NULL
        ORDER BY created_at DESC
      `, [article.id]) : Promise.resolve({ rows: [] }),
      getAds('sidebar_top'),
      getAds('in_article'),
      getAds('article_bottom'),
    ]);
    const ads = {
      sidebar_top: sidebarAds[0] || null,
      in_article: inArticleAds[0] || null,
      article_bottom: articleBottomAds[0] || null,
    };

    // Build JSON-LD structured data
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      "headline": article.seo_title || article.title,
      "description": article.seo_description || article.excerpt || '',
      "datePublished": article.published_at,
      "dateModified": article.updated_at,
      "author": { "@type": "Person", "name": article.author_name || 'Motor Times' },
      "publisher": {
        "@type": "Organization",
        "name": settings.site_name || 'Motor Times',
        "logo": { "@type": "ImageObject", "url": `${siteUrl}/images/favicon.svg` }
      },
      "image": article.og_image || article.featured_image || '',
      "mainEntityOfPage": `${siteUrl}/article/${article.slug}`,
    };

    const breadcrumbs = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": siteUrl },
        { "@type": "ListItem", "position": 2, "name": article.category_name || 'News', "item": `${siteUrl}/category/${article.category_slug || 'news'}` },
        { "@type": "ListItem", "position": 3, "name": article.title },
      ]
    };

    res.render('public/article', {
      title: article.seo_title || `${article.title} - ${settings.site_name || 'Motor Times'}`,
      metaDescription: article.seo_description || article.excerpt || '',
      metaKeywords: article.seo_keywords || '',
      ogImage: article.og_image || article.featured_image || settings.default_og_image || '',
      ogType: 'article',
      canonicalUrl: article.canonical_url || `${siteUrl}/article/${article.slug}`,
      jsonLd,
      breadcrumbsLd: breadcrumbs,
      article,
      tags: tagsResult.rows,
      relatedArticles: relatedResult.rows,
      trending: trendingResult.rows,
      comments: commentsResult.rows,
      commentsOn,
      ads,
    });
  } catch (err) {
    next(err);
  }
});

// Submit comment
router.post('/:slug/comment', async (req, res) => {
  const { slug } = req.params;
  const { author_name, author_email, content } = req.body;
  try {
    const articleResult = await query(`SELECT id FROM articles WHERE slug = $1 AND status = 'published'`, [slug]);
    if (!articleResult.rows.length) return res.redirect(`/article/${slug}`);

    if (author_name && author_email && content) {
      await query(`
        INSERT INTO comments (article_id, author_name, author_email, content, is_approved)
        VALUES ($1, $2, $3, $4, false)
      `, [articleResult.rows[0].id, author_name.trim(), author_email.trim(), content.trim()]);
    }
    res.redirect(`/article/${slug}#comments`);
  } catch (err) {
    res.redirect(`/article/${slug}`);
  }
});

// Track ad click
router.post('/ad-click/:adId', async (req, res) => {
  try {
    await query(`UPDATE advertisements SET clicks = clicks + 1 WHERE id = $1`, [req.params.adId]);
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false });
  }
});

module.exports = router;
