import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse, UploadStream } from 'cloudinary';
import { CLOUDINARY_CONFIG } from '../../../common/constant';
import { FileService } from './file.service';

jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: { upload_stream: jest.fn(), destroy: jest.fn() },
  },
}));

describe('FileService upload', () => {
  it('returns the secure URL delivered by the configured Cloudinary account', async () => {
    const result = {
      public_id: 'images/example',
      secure_url:
        'https://res.cloudinary.com/configured-account/image/upload/v1/images/example.png',
      bytes: 42,
    } as UploadApiResponse;
    jest.mocked(cloudinary.uploader.upload_stream).mockImplementation(
      (...args: unknown[]) =>
        ({
          end: () => {
            const callback = args[args.length - 1] as (
              error: unknown,
              response: UploadApiResponse,
            ) => void;
            callback(undefined, result);
          },
        }) as unknown as UploadStream,
    );
    const service = new FileService({
      get: jest.fn(),
    } as unknown as ConfigService);
    const response = await service.uploadFile({
      buffer: Buffer.from('image'),
    } as Express.Multer.File);
    expect(response.fileKey).toBe(result.secure_url);
    expect(response.publicId).toBe(result.public_id);
    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
      { folder: CLOUDINARY_CONFIG.UPLOAD_FOLDER },
      expect.any(Function),
    );
  });
});
