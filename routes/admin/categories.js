const express = require('express');
const router = express.Router();
const slugify = require('slugify');
const { query } = require('../../database/db');
const { requireAuth, requireSuperAdmin } = require('../../middleware/auth');

const listCategories = () => query(`
  SELECT c.*, COUNT(a.id) as article_count
  FROM categories c
  LEFT JOIN articles a ON a.category_id = c.id AND a.status = 'published'
  GROUP BY c.id ORDER BY c.sort_order ASC, c.name ASC
`);

function categoryFields(body) {
  const name = (body.name || '').trim();
  const slug = slugify((body.slug || '').trim() || name, { lower: true, strict: true });
  return {
    name,
    slug,
    description: (body.description || '').trim() || null,
    color: /^#[0-9a-f]{6}$/i.test(body.color || '') ? body.color : '#e63946',
    sort_order: parseInt(body.sort_order, 10) || 0,
    is_active: !!body.is_active,
    show_in_nav: !!body.show_in_nav,
    icon: /^[a-z0-9-]{1,40}$/.test(body.icon || '') ? body.icon : 'newspaper',
  };
}

// List categories
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const categories = await listCategories();
    res.render('admin/categories', {
      title: 'Categories - Motor Times Admin',
      categories: categories.rows,
      editCat: null,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Create category (super admin)
router.post('/', requireSuperAdmin, async (req, res) => {
  const f = categoryFields(req.body);
  if (!f.name || !f.slug) {
    res.flash('error', 'Category name is required.');
    return res.redirect('/admin/categories');
  }
  try {
    await query(`
      INSERT INTO categories (name, slug, description, color, sort_order, is_active, show_in_nav, icon)
      VALUES ($1, $2, $3, $4, $5, true, $6, $7)
    `, [f.name, f.slug, f.description, f.color, f.sort_order, f.show_in_nav, f.icon]);
    res.flash('success', `Category "${f.name}" created.`);
  } catch (err) {
    res.flash('error', 'Failed to create category. That name or slug may already exist.');
  }
  res.redirect('/admin/categories');
});

// Edit category page
router.get('/:id/edit', requireSuperAdmin, async (req, res, next) => {
  try {
    const [categories, editCat] = await Promise.all([
      listCategories(),
      query(`SELECT * FROM categories WHERE id = $1`, [req.params.id]),
    ]);
    if (!editCat.rows.length) {
      res.flash('error', 'Category not found.');
      return res.redirect('/admin/categories');
    }
    res.render('admin/categories', {
      title: 'Edit Category - Motor Times Admin',
      categories: categories.rows,
      editCat: editCat.rows[0],
      isSuperAdmin: true,
    });
  } catch (err) { next(err); }
});

// Update category handler
async function handleUpdateCategory(req, res) {
  const f = categoryFields(req.body);
  if (!f.name || !f.slug) {
    res.flash('error', 'Category name is required.');
    return res.redirect(`/admin/categories/${req.params.id}/edit`);
  }
  try {
    await query(`
      UPDATE categories SET name=$1, slug=$2, description=$3, color=$4, sort_order=$5, is_active=$6, show_in_nav=$7, icon=$8 WHERE id=$9
    `, [f.name, f.slug, f.description, f.color, f.sort_order, f.is_active, f.show_in_nav, f.icon, req.params.id]);
    res.flash('success', `Category "${f.name}" updated.`);
    res.redirect('/admin/categories');
  } catch {
    res.flash('error', 'Failed to update category. That slug may already be in use.');
    res.redirect(`/admin/categories/${req.params.id}/edit`);
  }
}

router.post('/:id/edit', requireSuperAdmin, handleUpdateCategory);
router.put('/:id', requireSuperAdmin, handleUpdateCategory);

// Delete category (its articles become uncategorised)
router.delete('/:id', requireSuperAdmin, async (req, res) => {
  try {
    await query(`DELETE FROM categories WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Category deleted.');
  } catch {
    res.flash('error', 'Failed to delete category.');
  }
  res.redirect('/admin/categories');
});

module.exports = router;
