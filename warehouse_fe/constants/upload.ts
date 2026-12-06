export const SKU_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const SKU_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const CLOUDINARY_CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? '';
export const CLOUDINARY_UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? '';
export const isSkuImageUploadConfigured =
  /^[a-zA-Z0-9_-]+$/.test(CLOUDINARY_CLOUD_NAME) &&
  CLOUDINARY_CLOUD_NAME !== 'your_cloud_name' &&
  Boolean(CLOUDINARY_UPLOAD_PRESET) &&
  CLOUDINARY_UPLOAD_PRESET !== 'your_unsigned_preset';

export const SKU_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const SKU_IMAGE_FORMAT = { JPG: 'jpg', JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' } as const;
