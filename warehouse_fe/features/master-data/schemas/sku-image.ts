import {
  SKU_IMAGE_MIME_TYPES,
  SKU_IMAGE_FORMAT,
  SKU_IMAGE_MAX_BYTES,
  CLOUDINARY_CLOUD_NAME,
} from '@/constants';

import { z } from 'zod';

export function isSkuImageUrl(value: string): boolean {
  if (!CLOUDINARY_CLOUD_NAME || value.length > 2048 || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'res.cloudinary.com' &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname.startsWith(`/${CLOUDINARY_CLOUD_NAME}/image/upload/`) &&
      /\.(jpe?g|png|webp)$/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export const skuImageUrlSchema = z
  .string()
  .refine(isSkuImageUrl, 'URL ảnh Cloudinary không hợp lệ.');

export const cloudinaryImageResponseSchema = z.object({
  secure_url: skuImageUrlSchema,
  resource_type: z.literal('image'),
  format: z.enum(SKU_IMAGE_FORMAT),
  bytes: z.number().int().positive().max(SKU_IMAGE_MAX_BYTES),
});

export function validateSkuImageFile(file: File): void {
  if (!SKU_IMAGE_MIME_TYPES.includes(file.type)) {
    throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
  }
  if (file.size === 0 || file.size > SKU_IMAGE_MAX_BYTES) {
    throw new Error('Ảnh phải có dung lượng lớn hơn 0 và tối đa 5 MB.');
  }
}

export {
  SKU_IMAGE_MAX_BYTES,
  SKU_IMAGE_ACCEPT,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
  isSkuImageUploadConfigured,
} from '@/constants';
