const multer = require('multer');

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      const err = new Error('Invalid image format. Only JPEG, PNG, and WebP images are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

function handleProductImageUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        err.statusCode = 400;
        err.message = 'Image file size must be 2 MB or smaller.';
      } else {
        err.statusCode = 400;
      }
    } else if (!err.statusCode) {
      err.statusCode = 400;
    }

    return next(err);
  });
}

module.exports = {
  handleProductImageUpload,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
};
