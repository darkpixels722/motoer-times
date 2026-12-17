const express = require('express');
const router = express.Router();
const slugify = require('slugify');
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');
const { uploadAvatar } = require('../../utils/cloudinary');

function authorFields(body) {
  const name = (body.name || '').trim();
  const clean = (v) => (v || '').trim() || null;
  return {
    name,
    slug: slugify((body.slug || '').trim() || name, { lower: true, strict: true }),
    email: clean(body.email),
    bio: clean(body.bio),
    twitter: clean(body.twitter),
    instagram: clean(body.instagram),
    facebook: clean(body.facebook),
    linkedin: clean(body.linkedin),
    website: clean(body.website),
  };
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const authors = await query(`
      SELECT au.*, COUNT(a.id) as article_count
      FROM authors au LEFT JOIN articles a ON a.author_id = au.id AND a.status = 'published'
      GROUP BY au.id ORDER BY au.name ASC
    `);
    res.render('admin/authors', {
      title: 'Authors - Motor Times Admin',
      authors: authors.rows,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// New author form
router.get('/new', requireAuth, (req, res) => {
  res.render('admin/authors_form', {
    title: 'New Author - Motor Times Admin',
    author: null,
    isSuperAdmin: req.session.user.role === 'super_admin',
  });
});

// Edit author form
router.get('/:id/edit', requireAuth, async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM authors WHERE id = $1`, [req.params.id]);
    if (!result.rows.length) {
      res.flash('error', 'Author not found.');
      return res.redirect('/admin/authors');
    }
    res.render('admin/authors_form', {
      title: 'Edit Author - Motor Times Admin',
      author: result.rows[0],
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

router.post('/', requireAuth, uploadAvatar.single('profile_image'), async (req, res) => {
  const f = authorFields(req.body);
  if (!f.name) {
    res.flash('error', 'Author name is required.');
    return res.redirect('/admin/authors/new');
  }
  try {
    await query(`
      INSERT INTO authors (name, slug, email, bio, profile_image, twitter, instagram, facebook, linkedin, website, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)
    `, [f.name, f.slug, f.email, f.bio, req.file ? req.file.path : null, f.twitter, f.instagram, f.facebook, f.linkedin, f.website]);
    res.flash('success', `Author "${f.name}" created.`);
    res.redirect('/admin/authors');
  } catch {
    res.flash('error', 'Failed to create author. That name or slug may already exist.');
    res.redirect('/admin/authors/new');
  }
});

// Update author handler
async function handleUpdateAuthor(req, res) {
  const { id } = req.params;
  const f = authorFields(req.body);
  if (!f.name) {
    res.flash('error', 'Author name is required.');
    return res.redirect(`/admin/authors/${id}/edit`);
  }
  try {
    const existing = await query(`SELECT profile_image FROM authors WHERE id = $1`, [id]);
    if (!existing.rows.length) {
      res.flash('error', 'Author not found.');
      return res.redirect('/admin/authors');
    }
    const profile_image = req.file ? req.file.path : (req.body.remove_image ? null : existing.rows[0].profile_image);
    await query(`
      UPDATE authors SET name=$1, slug=$2, email=$3, bio=$4, profile_image=$5, twitter=$6,
        instagram=$7, facebook=$8, linkedin=$9, website=$10, is_active=$11, updated_at=NOW()
      WHERE id=$12
    `, [f.name, f.slug, f.email, f.bio, profile_image, f.twitter, f.instagram, f.facebook, f.linkedin, f.website, !!req.body.is_active, id]);
    res.flash('success', `Author "${f.name}" updated.`);
    res.redirect('/admin/authors');
  } catch {
    res.flash('error', 'Failed to update author. That slug may already be in use.');
    res.redirect(`/admin/authors/${id}/edit`);
  }
}

router.post('/:id/edit', requireAuth, uploadAvatar.single('profile_image'), handleUpdateAuthor);
router.put('/:id', requireAuth, uploadAvatar.single('profile_image'), handleUpdateAuthor);

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await query(`DELETE FROM authors WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Author deleted.');
  } catch {
    res.flash('error', 'Failed to delete author.');
  }
  res.redirect('/admin/authors');
});

module.exports = router;
