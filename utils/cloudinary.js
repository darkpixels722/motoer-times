const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
require('dotenv').config();

if (process.env.CLOUDINARY_URL) {
  cloudinary.config();
} else {
  cloudinary.config({
    cloud_name: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    api_key: (process.env.CLOUDINARY_API_KEY || '').trim(),
    api_secret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  });
}

// Article / general image uploads
const articleStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'motortimes/articles',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
  },
});

// Media library uploads
const mediaStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'motortimes/media',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'],
  },
});

// Advertisement image uploads
const adStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'motortimes/ads',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
  },
});

// Avatar/profile uploads
const avatarStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'motortimes/avatars',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images are allowed.'), false);
  }
};

const uploadArticleImage = multer({
  storage: articleStorage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const uploadMedia = multer({
  storage: mediaStorage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadAdImage = multer({
  storage: adStorage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error('Cloudinary delete error:', err);
  }
};

module.exports = {
  cloudinary,
  uploadArticleImage,
  uploadMedia,
  uploadAdImage,
  uploadAvatar,
  deleteFromCloudinary,
};
