const { v2: cloudinary } = require('cloudinary');

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function getConfiguredCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
}

/**
 * Streams an in-memory image buffer to Cloudinary and resolves with the upload result.
 */
function uploadProductImageBuffer(buffer) {
  if (!isCloudinaryConfigured()) {
    const err = new Error(
      'Image upload service is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET, or paste an image URL.'
    );
    err.statusCode = 503;
    return Promise.reject(err);
  }

  const client = getConfiguredCloudinary();

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: 'vend-track/products',
        resource_type: 'image',
        transformation: [{ width: 600, height: 600, crop: 'limit', quality: 'auto' }],
      },
      (error, result) => {
        if (error) {
          const uploadErr = new Error(error.message || 'Cloudinary image upload failed.');
          uploadErr.statusCode = 502;
          return reject(uploadErr);
        }
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

module.exports = {
  isCloudinaryConfigured,
  uploadProductImageBuffer,
};
