const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth, requireSuperAdmin } = require('../../middleware/auth');
const { uploadAdImage, deleteFromCloudinary } = require('../../utils/cloudinary');
const { AD_POSITIONS } = require('../../utils/helpers');

// List ads
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const ads = await query(`
      SELECT a.*, u.full_name as creator_name
      FROM advertisements a LEFT JOIN users u ON a.created_by = u.id
      ORDER BY a.created_at DESC
    `);
    res.render('admin/advertisements', {
      title: 'Advertisements - Motor Times Admin',
      ads: ads.rows,
      positions: AD_POSITIONS,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// New ad form
router.get('/new', requireAuth, (req, res) => {
  res.render('admin/advertisements_form', {
    title: 'New Advertisement - Motor Times Admin',
    ad: null,
    positions: AD_POSITIONS,
    isSuperAdmin: req.session.user.role === 'super_admin',
  });
});

// Edit ad form
router.get('/:id/edit', requireAuth, async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM advertisements WHERE id = $1`, [req.params.id]);
    if (!result.rows.length) {
      res.flash('error', 'Advertisement not found.');
      return res.redirect('/admin/advertisements');
    }
    res.render('admin/advertisements_form', {
      title: 'Edit Advertisement - Motor Times Admin',
      ad: result.rows[0],
      positions: AD_POSITIONS,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Create ad
router.post('/', requireAuth, uploadAdImage.fields([{ name: 'image', maxCount: 1 }, { name: 'ad_image', maxCount: 1 }]), async (req, res) => {
  const { name, position, link_url, alt_text, is_active, start_date, end_date, code } = req.body;
  try {
    const file = (req.files && req.files.image && req.files.image[0]) || (req.files && req.files.ad_image && req.files.ad_image[0]) || null;
    const image_url = file ? file.path : null;
    const cloudinary_id = file ? file.filename : null;
    await query(`
      INSERT INTO advertisements (name, position, image_url, cloudinary_id, link_url, alt_text, is_active, start_date, end_date, code, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    `, [name, position, image_url, cloudinary_id, link_url || null, alt_text || null,
        is_active === 'on' || is_active === '1' || is_active === true, start_date || null, end_date || null, code || null, req.session.user.id]);
    res.flash('success', 'Advertisement created!');
    res.redirect('/admin/advertisements');
  } catch (err) {
    res.flash('error', 'Failed to create advertisement.');
    res.redirect('/admin/advertisements');
  }
});

// Toggle active
router.post('/:id/toggle', requireAuth, async (req, res) => {
  try {
    await query(`UPDATE advertisements SET is_active = NOT is_active, updated_at = NOW() WHERE id = $1`, [req.params.id]);
    res.json({ success: true });
  } catch { res.json({ success: false }); }
});

// Helper for updating ad
async function handleUpdateAd(req, res) {
  const { id } = req.params;
  const { name, position, link_url, alt_text, is_active, start_date, end_date, code } = req.body;
  try {
    const existing = await query(`SELECT * FROM advertisements WHERE id = $1`, [id]);
    if (!existing.rows.length) return res.redirect('/admin/advertisements');
    const ad = existing.rows[0];
    const file = (req.files && req.files.image && req.files.image[0]) || (req.files && req.files.ad_image && req.files.ad_image[0]) || null;
    const image_url = file ? file.path : ad.image_url;
    const cloudinary_id = file ? file.filename : ad.cloudinary_id;
    if (file && ad.cloudinary_id) await deleteFromCloudinary(ad.cloudinary_id);

    await query(`
      UPDATE advertisements SET name=$1, position=$2, image_url=$3, cloudinary_id=$4,
        link_url=$5, alt_text=$6, is_active=$7, start_date=$8, end_date=$9, code=$10, updated_at=NOW()
      WHERE id=$11
    `, [name, position, image_url, cloudinary_id, link_url || null, alt_text || null,
        is_active === 'on' || is_active === '1' || is_active === true, start_date || null, end_date || null, code || null, id]);
    res.flash('success', 'Advertisement updated!');
    res.redirect('/admin/advertisements');
  } catch { res.redirect('/admin/advertisements'); }
}

// Update ad routes (both POST /:id/edit and PUT /:id)
const adUploadMiddleware = uploadAdImage.fields([{ name: 'image', maxCount: 1 }, { name: 'ad_image', maxCount: 1 }]);
router.post('/:id/edit', requireAuth, adUploadMiddleware, handleUpdateAd);
router.put('/:id', requireAuth, adUploadMiddleware, handleUpdateAd);

// Delete ad
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const ad = await query(`SELECT * FROM advertisements WHERE id = $1`, [req.params.id]);
    if (ad.rows.length && ad.rows[0].cloudinary_id) {
      await deleteFromCloudinary(ad.rows[0].cloudinary_id);
    }
    await query(`DELETE FROM advertisements WHERE id = $1`, [req.params.id]);
    res.flash('success', 'Advertisement deleted.');
    res.redirect('/admin/advertisements');
  } catch { res.redirect('/admin/advertisements'); }
});

module.exports = router;
