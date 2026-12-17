const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');
const { requireAuth } = require('../../middleware/auth');
const { uploadMedia, deleteFromCloudinary } = require('../../utils/cloudinary');
const { parsePage } = require('../../utils/helpers');

// Media library
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = req.query.search || '';
    const page = parsePage(req.query.page);
    const perPage = 24;
    const offset = (page - 1) * perPage;

    const searchClause = search ? `AND (m.original_name ILIKE $3 OR m.alt_text ILIKE $3)` : '';
    const params = search ? [perPage, offset, `%${search}%`] : [perPage, offset];

    const countResult = await query(`
      SELECT COUNT(*) as total FROM media m WHERE 1=1 ${searchClause}
    `, search ? [`%${search}%`] : []);

    const mediaResult = await query(`
      SELECT m.*, u.full_name as uploader_name FROM media m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE 1=1 ${searchClause}
      ORDER BY m.created_at DESC LIMIT $1 OFFSET $2
    `, params);

    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / perPage);

    res.render('admin/media', {
      title: 'Media Library - Motor Times Admin',
      media: mediaResult.rows,
      search, page, totalPages, total,
      isSuperAdmin: req.session.user.role === 'super_admin',
    });
  } catch (err) { next(err); }
});

// Upload media — accepts field name 'media' (from the drop-zone form)
router.post('/upload', requireAuth, (req, res, next) => {
  // Accept both 'media' and 'files' field names in a single pass (the request body can only be read once)
  uploadMedia.fields([{ name: 'media', maxCount: 10 }, { name: 'files', maxCount: 10 }])(req, res, (err) => {
    if (err) {
      console.error('Media upload failed:', err.message);
      req.flash('error', 'Upload failed: ' + err.message);
      return res.redirect('/admin/media');
    }
    next();
  });
}, async (req, res) => {
  try {
    const files = [...((req.files && req.files.media) || []), ...((req.files && req.files.files) || [])];
    if (!files.length) {
      req.flash('error', 'No files were uploaded.');
      return res.redirect('/admin/media');
    }
    for (const file of files) {
      await query(`
        INSERT INTO media (filename, original_name, cloudinary_id, cloudinary_url, file_type, file_size, alt_text, uploaded_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [file.filename, file.originalname, file.filename, file.path,
          file.mimetype, file.size, file.originalname.split('.')[0], req.session.user.id]);
    }
    req.flash('success', `${files.length} file(s) uploaded successfully.`);
    res.redirect('/admin/media');
  } catch (err) {
    console.error('Media upload error:', err);
    req.flash('error', 'Upload failed: ' + err.message);
    res.redirect('/admin/media');
  }
});

// Update media alt/caption
router.post('/:id/update', requireAuth, async (req, res) => {
  const { alt_text, caption } = req.body;
  try {
    await query(`UPDATE media SET alt_text = $1, caption = $2 WHERE id = $3`, [alt_text, caption, req.params.id]);
    res.json({ success: true });
  } catch { res.json({ success: false }); }
});

// Delete media
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const m = await query(`SELECT * FROM media WHERE id = $1`, [req.params.id]);
    if (m.rows.length) {
      await deleteFromCloudinary(m.rows[0].cloudinary_id);
      await query(`DELETE FROM media WHERE id = $1`, [req.params.id]);
    }
    res.redirect('/admin/media');
  } catch { res.redirect('/admin/media'); }
});

// API: get media list (for picker in article editor)
router.get('/api/list', requireAuth, async (req, res) => {
  try {
    const media = await query(`SELECT * FROM media ORDER BY created_at DESC LIMIT 50`);
    res.json(media.rows);
  } catch { res.json([]); }
});

module.exports = router;
