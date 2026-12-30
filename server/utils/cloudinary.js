const { v2: cloudinary } = require('cloudinary');

function normalizeCredential(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

function getCloudinaryCredentials() {
  const cloudName = normalizeCredential(process.env.CLOUDINARY_CLOUD_NAME);
  const apiKey = normalizeCredential(process.env.CLOUDINARY_API_KEY);
  const apiSecret = normalizeCredential(process.env.CLOUDINARY_API_SECRET);

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }

  const rawUrl = normalizeCredential(process.env.CLOUDINARY_URL);
  if (rawUrl && rawUrl.toLowerCase().startsWith('cloudinary://')) {
    try {
      const parsed = new URL(rawUrl);
      const parsedCloud = normalizeCredential(parsed.hostname);
      const parsedKey = normalizeCredential(decodeURIComponent(parsed.username || ''));
      const parsedSecret = normalizeCredential(decodeURIComponent(parsed.password || ''));
      if (parsedCloud && parsedKey && parsedSecret) {
        return { cloudName: parsedCloud, apiKey: parsedKey, apiSecret: parsedSecret };
      }
    } catch (_) {
      return null;
    }
  }

  return null;
}

function isCloudinaryConfigured() {
  return Boolean(getCloudinaryCredentials());
}

function getConfiguredCloudinary(creds) {
  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
    signature_version: 2,
  });
  return cloudinary;
}

/**
 * Streams an in-memory image buffer to Cloudinary and resolves with the upload result.
 */
function uploadProductImageBuffer(buffer) {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    const err = new Error(
      'Image upload service is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET, or paste an image URL.'
    );
    err.statusCode = 503;
    return Promise.reject(err);
  }

  const client = getConfiguredCloudinary(creds);

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        cloud_name: creds.cloudName,
        api_key: creds.apiKey,
        api_secret: creds.apiSecret,
        signature_version: 2,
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
  getCloudinaryCredentials,
  uploadProductImageBuffer,
};
