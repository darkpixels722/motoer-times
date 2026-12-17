const express = require('express');
const router = express.Router();
const slugify = require('slugify');
const { query } = require('../../database/db');
const { requireAuth, requireSuperAdmin } = require('../../middleware/auth');
const { uploadArticleImage } = require('../../utils/cloudinary');
const { parsePage, paginate } = require('../../utils/helpers');

const ARTICLE_STATUSES = ['draft', 'submitted', 'approved', 'published', 'rejected', 'unpublished'];
const isChecked = (v) => ['on', '1', 'true'].includes(v);

// Build a unique, URL-safe slug from a requested slug or the title
async function uniqueSlug(requested, title, excludeId = null) {
  const base = slugify(requested || title || 'untitled', { lower: true, strict: true }) || 'untitled';
  const existing = await query(`SELECT id FROM articles WHERE slug = $1 AND ($2::int IS NULL OR id <> $2)`, [base, excludeId]);
  return existing.rows.length ? `${base}-${Date.now()}` : base;
}

// List articles
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const isSuperAdmin = req.session.user.role === 'super_admin';
    const userId = req.session.user.id;
    const status = ARTICLE_STATUSES.includes(req.query.status) ? req.query.status : 'all';
    const page = parsePage(req.query.page);
    const perPage = 15;
    const offset = (page - 1) * perPage;

    const q = (req.query.q || '').trim();
    const catFilter = /^\d+$/.test(req.query.category || '') ? parseInt(req.query.category, 10) : null;

    // Filters are always passed as bound parameters — never interpolated into SQL
    const filterParams = [isSuperAdmin ? null : userId, status === 'all' ? null : status, q ? `%${q}%` : null, catFilter];
    const filterSql = `($1::int IS NULL OR a.created_by = $1) AND ($2::text IS NULL OR a.status = $2)
      AND ($3::text IS NULL OR a.title ILIKE $3) AND ($4::int IS NULL OR a.category_id = $4)`;

    const countResult = await query(`
      SELECT COUNT(*) as total FROM articles a WHERE ${filterSql}
    `, filterParams);
    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / perPage);

    const catsResult = await query(`SELECT * FROM categories ORDER BY name ASC`);

    const articlesResult = await query(`
      SELECT a.*, c.name as category_name, c.name as cat_name, c.color, u.full_name as creator_name, au.name as author_name
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN users u ON a.created_by = u.id
      LEFT JOIN authors au ON a.author_id = au.id
      WHERE ${filterSql}
      ORDER BY a.created_at DESC
      LIMIT $5 OFFSET $6
    `, [...filterParams, perPage, offset]);

    res.render('admin/articles/list', {
      title: 'Articles - Motor Times Admin',
      articles: articlesResult.rows,
      cats: catsResult.rows,
      currentStatus: status,
      status,
      q,
      catFilter,
      pagination: paginate(total, page, perPage),
      page, perPage, total, totalPages,
      isSuperAdmin,
    });
  } catch (err) { next(err); }
});

// New article form
router.get('/new', requireAuth, async (req, res, next) => {
  try {
    const categories = await query(`SELECT * FROM categories WHERE is_active = true ORDER BY sort_order ASC`);
    const authors = await query(`SELECT * FROM authors WHERE is_active = true ORDER BY name ASC`);
    const tags = await query(`SELECT * FROM tags ORDER BY name ASC`);
    res.render('admin/articles/form', {
      title: 'New Article - Motor Times Admin',
      article: null,
      categories: categories.rows,
      authors: authors.rows,
      tags: tags.rows,
      selectedTags: [],
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Safe upload middleware that captures Cloudinary errors without failing the request
const uploadArticleImageSafe = (req, res, next) => {
  uploadArticleImage.single('featured_image')(req, res, (err) => {
    if (err) {
      console.error('Cloudinary image upload failed:', err.message);
      req.fileUploadError = err.message;
    }
    next();
  });
};

// Create article
router.post('/new', requireAuth, uploadArticleImageSafe, async (req, res, next) => {
  try {
    const isSuperAdmin = req.session.user.role === 'super_admin';
    const { title, subtitle, content, excerpt, category_id, author_id, status,
            seo_title, seo_description, seo_keywords, canonical_url,
            is_featured, is_trending, is_breaking, allow_comments, tags: tagIds, reading_time,
            featured_image_alt, featured_image_caption } = req.body;

    const slug = await uniqueSlug(req.body.slug, title);

    const featured_image = req.file ? req.file.path : (req.body.featured_image_url || null);
    const featured_image_cloudinary_id = req.file ? req.file.filename : null;

    // Determine actual status
    let finalStatus = ARTICLE_STATUSES.includes(status) ? status : 'draft';
    if (!isSuperAdmin && (finalStatus === 'published' || finalStatus === 'approved')) finalStatus = 'submitted';

    const publishedAt = (finalStatus === 'published') ? new Date() : null;

    const result = await query(`
      INSERT INTO articles (title, subtitle, slug, content, excerpt, featured_image, featured_image_cloudinary_id,
        featured_image_alt, featured_image_caption,
        category_id, author_id, created_by, status, is_featured, is_trending, is_breaking, allow_comments,
        seo_title, seo_description, seo_keywords, canonical_url, reading_time, published_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,NOW())
      RETURNING id
    `, [
      title, subtitle || null, slug, content || '', excerpt || null,
      featured_image, featured_image_cloudinary_id,
      featured_image_alt || null, featured_image_caption || null,
      category_id || null, author_id || null, req.session.user.id,
      finalStatus, isChecked(is_featured), isChecked(is_trending), isChecked(is_breaking), allow_comments !== 'off',
      seo_title || null, seo_description || null, seo_keywords || null, canonical_url || null,
      parseInt(reading_time) || 5, publishedAt
    ]);

    const articleId = result.rows[0].id;

    // Save tags
    if (tagIds) {
      const tagArray = Array.isArray(tagIds) ? tagIds : [tagIds];
      for (const tagId of tagArray) {
        await query(`INSERT INTO article_tags (article_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [articleId, tagId]);
      }
    }

    // Log activity
    await query(`
      INSERT INTO article_activity_log (article_id, user_id, action, details)
      VALUES ($1, $2, 'created', $3)
    `, [articleId, req.session.user.id, `Article created with status: ${finalStatus}`]);

    if (req.fileUploadError) {
      res.flash('error', `Article saved, but image upload failed: ${req.fileUploadError}. Please check your Cloudinary credentials.`);
    } else {
      res.flash('success', 'Article created successfully!');
    }

    if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
      return res.json({
        success: true,
        redirectUrl: `/admin/articles/${articleId}/edit`,
        uploadError: req.fileUploadError || null,
      });
    }

    res.redirect(`/admin/articles/${articleId}/edit`);
  } catch (err) {
    if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
      return res.status(500).json({ error: err.message });
    }
    next(err);
  }
});

// Edit article form
router.get('/:id/edit', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const isSuperAdmin = req.session.user.role === 'super_admin';
    const userId = req.session.user.id;

    const articleResult = await query(`SELECT * FROM articles WHERE id = $1`, [id]);
    if (!articleResult.rows.length) return res.redirect('/admin/articles');
    const article = articleResult.rows[0];

    // Normal admin can only edit their own
    if (!isSuperAdmin && article.created_by !== userId) {
      return res.status(403).render('admin/error', { title: 'Access Denied', message: 'You can only edit your own articles.', user: req.session.user });
    }

    const categories = await query(`SELECT * FROM categories WHERE is_active = true ORDER BY sort_order ASC`);
    const authors = await query(`SELECT * FROM authors WHERE is_active = true ORDER BY name ASC`);
    const tags = await query(`SELECT * FROM tags ORDER BY name ASC`);
    const selectedTagsResult = await query(`SELECT tag_id FROM article_tags WHERE article_id = $1`, [id]);
    const selectedTags = selectedTagsResult.rows.map(r => r.tag_id);

    const activityLog = await query(`
      SELECT al.*, u.full_name as user_name FROM article_activity_log al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.article_id = $1 ORDER BY al.created_at DESC LIMIT 10
    `, [id]);

    res.render('admin/articles/form', {
      title: `Edit Article - Motor Times Admin`,
      article,
      categories: categories.rows,
      authors: authors.rows,
      tags: tags.rows,
      selectedTags,
      activityLog: activityLog.rows,
      isSuperAdmin,
    });
  } catch (err) { next(err); }
});

// Update article
router.post('/:id/edit', requireAuth, uploadArticleImageSafe, async (req, res, next) => {
  try {
    const { id } = req.params;
    const isSuperAdmin = req.session.user.role === 'super_admin';
    const userId = req.session.user.id;

    const existing = await query(`SELECT * FROM articles WHERE id = $1`, [id]);
    if (!existing.rows.length) return res.redirect('/admin/articles');
    const article = existing.rows[0];

    if (!isSuperAdmin && article.created_by !== userId) {
      return res.status(403).render('admin/error', { title: 'Access Denied', message: 'Not authorized.', user: req.session.user });
    }

    const { title, subtitle, content, excerpt, category_id, author_id, status,
            seo_title, seo_description, seo_keywords, canonical_url,
            is_featured, is_trending, is_breaking, allow_comments, tags: tagIds, reading_time,
            featured_image_alt, featured_image_caption } = req.body;

    const featured_image = req.file ? req.file.path : (req.body.featured_image_url || article.featured_image);
    const featured_image_cloudinary_id = req.file ? req.file.filename : article.featured_image_cloudinary_id;

    // Keep the existing slug unless the editor changed it (so published URLs don't break)
    const requestedSlug = (req.body.slug || '').trim();
    const slug = requestedSlug && requestedSlug !== article.slug
      ? await uniqueSlug(requestedSlug, title, article.id)
      : article.slug;

    let finalStatus = ARTICLE_STATUSES.includes(status) ? status : article.status;
    if (!isSuperAdmin && (finalStatus === 'published' || finalStatus === 'approved')) {
      finalStatus = 'submitted';
    }

    let publishedAt = article.published_at;
    if (finalStatus === 'published' && !publishedAt) publishedAt = new Date();

    await query(`
      UPDATE articles SET title=$1, subtitle=$2, content=$3, excerpt=$4, featured_image=$5,
        featured_image_cloudinary_id=$6, category_id=$7, author_id=$8, status=$9,
        is_featured=$10, is_trending=$11, allow_comments=$12, seo_title=$13, seo_description=$14,
        seo_keywords=$15, canonical_url=$16, reading_time=$17, published_at=$18,
        slug=$19, featured_image_alt=$20, featured_image_caption=$21, is_breaking=$22, updated_at=NOW()
      WHERE id=$23
    `, [
      title, subtitle || null, content || '', excerpt || null, featured_image, featured_image_cloudinary_id,
      category_id || null, author_id || null, finalStatus,
      isChecked(is_featured), isChecked(is_trending), allow_comments !== 'off',
      seo_title || null, seo_description || null, seo_keywords || null, canonical_url || null,
      parseInt(reading_time) || 5, publishedAt,
      slug, featured_image_alt || null, featured_image_caption || null, isChecked(is_breaking), id
    ]);

    // Update tags
    await query(`DELETE FROM article_tags WHERE article_id = $1`, [id]);
    if (tagIds) {
      const tagArray = Array.isArray(tagIds) ? tagIds : [tagIds];
      for (const tagId of tagArray) {
        await query(`INSERT INTO article_tags (article_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, tagId]);
      }
    }

    await query(`
      INSERT INTO article_activity_log (article_id, user_id, action, details)
      VALUES ($1, $2, 'updated', $3)
    `, [id, userId, `Article updated. Status: ${finalStatus}`]);

    if (req.fileUploadError) {
      res.flash('error', `Article updated, but image upload failed: ${req.fileUploadError}. Please check your Cloudinary credentials.`);
    } else {
      res.flash('success', 'Article updated successfully!');
    }

    if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
      return res.json({
        success: true,
        redirectUrl: `/admin/articles/${id}/edit`,
        uploadError: req.fileUploadError || null,
      });
    }

    res.redirect(`/admin/articles/${id}/edit`);
  } catch (err) {
    if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
      return res.status(500).json({ error: err.message });
    }
    next(err);
  }
});

// Approve article (super admin only)
router.post('/:id/approve', requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`UPDATE articles SET status = 'approved', updated_at = NOW() WHERE id = $1`, [id]);
    await query(`INSERT INTO article_activity_log (article_id, user_id, action, details) VALUES ($1,$2,'approved','Article approved by Super Admin')`, [id, req.session.user.id]);
    res.flash('success', 'Article approved!');
    res.redirect('/admin/articles?status=submitted');
  } catch { res.redirect('/admin/articles'); }
});

// Publish article (super admin only)
router.post('/:id/publish', requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`UPDATE articles SET status = 'published', published_at = COALESCE(published_at, NOW()), updated_at = NOW() WHERE id = $1`, [id]);
    await query(`INSERT INTO article_activity_log (article_id, user_id, action, details) VALUES ($1,$2,'published','Article published by Super Admin')`, [id, req.session.user.id]);
    res.flash('success', 'Article published!');
    res.redirect('/admin/articles?status=approved');
  } catch { res.redirect('/admin/articles'); }
});

// Reject article (super admin only)
router.post('/:id/reject', requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  const { rejection_reason } = req.body;
  try {
    await query(`UPDATE articles SET status = 'rejected', rejection_reason = $1, updated_at = NOW() WHERE id = $2`, [rejection_reason || 'No reason given', id]);
    await query(`INSERT INTO article_activity_log (article_id, user_id, action, details) VALUES ($1,$2,'rejected',$3)`, [id, req.session.user.id, `Rejected: ${rejection_reason}`]);
    res.flash('success', 'Article rejected and returned to author.');
    res.redirect('/admin/articles?status=submitted');
  } catch { res.redirect('/admin/articles'); }
});

// Unpublish (super admin)
router.post('/:id/unpublish', requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`UPDATE articles SET status = 'unpublished', updated_at = NOW() WHERE id = $1`, [id]);
    await query(`INSERT INTO article_activity_log (article_id, user_id, action, details) VALUES ($1,$2,'unpublished','Article unpublished')`, [id, req.session.user.id]);
    res.flash('success', 'Article unpublished.');
    res.redirect('/admin/articles');
  } catch { res.redirect('/admin/articles'); }
});

// Submit for approval
router.post('/:id/submit', requireAuth, async (req, res) => {
  const { id } = req.params;
  const userId = req.session.user.id;
  try {
    const article = await query(`SELECT * FROM articles WHERE id = $1 AND created_by = $2`, [id, userId]);
    if (!article.rows.length) return res.redirect('/admin/articles');
    await query(`UPDATE articles SET status = 'submitted', updated_at = NOW() WHERE id = $1`, [id]);
    await query(`INSERT INTO article_activity_log (article_id, user_id, action, details) VALUES ($1,$2,'submitted','Article submitted for approval')`, [id, userId]);
    res.flash('success', 'Article submitted for approval!');
    res.redirect('/admin/articles');
  } catch { res.redirect('/admin/articles'); }
});

// Delete article (super admin)
router.delete('/:id', requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`DELETE FROM articles WHERE id = $1`, [id]);
    res.flash('success', 'Article deleted.');
    res.redirect('/admin/articles');
  } catch { res.redirect('/admin/articles'); }
});

module.exports = router;
