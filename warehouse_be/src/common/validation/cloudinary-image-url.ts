import { CLOUDINARY_CONFIG, FIELD_LENGTH } from '../constant';

import { registerDecorator, ValidationOptions } from 'class-validator';

/** Only accept public image delivery URLs from this project's Cloudinary account. */
export function isCloudinaryImageUrl(
  value: unknown,
  cloudName = process.env.CLOUDINARY_CLOUD_NAME,
): boolean {
  if (
    typeof value !== 'string' ||
    value.length > FIELD_LENGTH.IMAGE_URL ||
    value.trim() !== value ||
    /[\s\\]/.test(value) ||
    !cloudName ||
    !/^[a-zA-Z0-9_-]+$/.test(cloudName) ||
    cloudName === 'your_cloud_name'
  )
    return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === CLOUDINARY_CONFIG.DELIVERY_HOST &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      url.pathname.startsWith(`/${cloudName}/image/upload/`) &&
      /\.(jpe?g|png|webp)$/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function IsCloudinaryImageUrl(options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isCloudinaryImageUrl',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => isCloudinaryImageUrl(value),
        defaultMessage: () =>
          'imageUrl must be an HTTPS JPG, PNG or WebP image URL from the configured Cloudinary account (maximum 2048 characters)',
      },
    });
  };
}
