import { SKU_IMAGE_ENDPOINTS as ENDPOINTS } from '@/constants';

import {
  CLOUDINARY_UPLOAD_PRESET,
  cloudinaryImageResponseSchema,
  isSkuImageUploadConfigured,
  validateSkuImageFile,
} from '@/features/master-data/schemas/sku-image';
import axios from 'axios';

// Cloudinary is a public external service: never attach the WMS bearer token.
const uploadClient = axios.create({ timeout: 60_000 });

export const skuImageService = {
  async upload(file: File, signal?: AbortSignal): Promise<string> {
    validateSkuImageFile(file);
    if (!isSkuImageUploadConfigured) {
      throw new Error('Chưa cấu hình Cloudinary để tải ảnh SKU.');
    }
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const matches =
      (file.type === 'image/jpeg' &&
        header[0] === 0xff &&
        header[1] === 0xd8 &&
        header[2] === 0xff) ||
      (file.type === 'image/png' &&
        [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => header[i] === byte)) ||
      (file.type === 'image/webp' &&
        String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
        String.fromCharCode(...header.slice(8, 12)) === 'WEBP');
    if (!matches) throw new Error('Nội dung file không khớp định dạng ảnh đã chọn.');

    const form = new FormData();
    form.append('file', file);
    form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    try {
      const response = await uploadClient.post<unknown>(ENDPOINTS.UPLOAD, form, { signal });
      const parsed = cloudinaryImageResponseSchema.safeParse(response.data);
      if (!parsed.success) throw new Error('Cloudinary trả về thông tin ảnh không hợp lệ.');
      return parsed.data.secure_url;
    } catch (error) {
      if (axios.isAxiosError(error) && !axios.isCancel(error)) {
        throw new Error(
          'Không thể tải ảnh lên Cloudinary. Kiểm tra kết nối và cấu hình upload preset.'
        );
      }
      throw error;
    }
  },
};
