const express = require('express');
const router = express.Router();
const { query } = require('../../database/db');

// Contact page
router.get('/contact', (req, res) => {
  res.render('public/contact', {
    title: 'Contact Us - Motor Times',
    metaDescription: 'Get in touch with Motor Times. Contact us for advertising, partnerships, press inquiries, and more.',
    success: req.query.success,
  });
});

router.post('/contact', async (req, res) => {
  const { name, email, phone, company, subject, inquiry_type, message } = req.body;
  try {
    if (!name || !email || !message) {
      return res.render('public/contact', {
        title: 'Contact Us - Motor Times',
        metaDescription: '',
        error: 'Name, email, and message are required.',
        formData: req.body,
        success: null,
      });
    }
    await query(`
      INSERT INTO inquiries (name, email, phone, company, subject, inquiry_type, message)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [name, email, phone || null, company || null, subject || null, inquiry_type || 'General Inquiry', message]);

    res.redirect('/page/contact?success=1');
  } catch (err) {
    res.render('public/contact', {
      title: 'Contact Us - Motor Times',
      metaDescription: '',
      error: 'Failed to send inquiry. Please try again.',
      formData: req.body,
      success: null,
    });
  }
});

// Advertise with us
router.get('/advertise', (req, res) => {
  res.render('public/advertise', {
    title: 'Advertise With Us - Motor Times',
    metaDescription: 'Advertise with Motor Times and reach millions of automotive enthusiasts. Explore our advertising options.',
  });
});

// Privacy Policy
router.get('/privacy', (req, res) => {
  res.render('public/privacy', {
    title: 'Privacy Policy - Motor Times',
    metaDescription: 'Motor Times Privacy Policy - Learn how we collect, use, and protect your information.',
  });
});

// Terms & Conditions
router.get('/terms', (req, res) => {
  res.render('public/terms', {
    title: 'Terms & Conditions - Motor Times',
    metaDescription: 'Motor Times Terms and Conditions of use.',
  });
});

// Disclaimer
router.get('/disclaimer', (req, res) => {
  res.render('public/disclaimer', {
    title: 'Disclaimer - Motor Times',
    metaDescription: 'Motor Times Disclaimer.',
  });
});

module.exports = router;
