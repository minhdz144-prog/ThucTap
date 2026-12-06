import { CLOUDINARY_CONFIG } from '../../../common/constant';

import { Injectable } from '@nestjs/common';
// import { UploadApiResponse, UploadApiErrorResponse } from 'cloudinary';
import { v2 as cloudinary } from 'cloudinary';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class FileService {
  constructor(private configService: ConfigService) {
    cloudinary.config({
      cloud_name: this.configService.get<string>(
        CLOUDINARY_CONFIG.CLOUD_NAME_KEY,
      ),
      api_key: this.configService.get<string>(CLOUDINARY_CONFIG.API_KEY_KEY),
      api_secret: this.configService.get<string>(
        CLOUDINARY_CONFIG.API_SECRET_KEY,
      ),
    });
  }

  // Upload file
  async uploadFile(file: Express.Multer.File) {
    const result: any = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder: CLOUDINARY_CONFIG.UPLOAD_FOLDER },
        (error, result) => {
          if (error) return reject(error);
          resolve(result);
        },
      );
      uploadStream.end(file.buffer);
    });

    return {
      success: true,
      publicId: result.public_id,
      fileKey: result.secure_url,
      bytes: result.bytes,
    };
  }

  // Delete file
  async deleteFile(publicId: string) {
    try {
      const result = await cloudinary.uploader.destroy(publicId);

      if (result.result !== 'ok') {
        return {
          success: false,
          message: 'Delete failed',
          result,
        };
      }

      return {
        success: true,
        publicId,
        message: 'File deleted successfully',
      };
    } catch (error) {
      throw new Error(error.message);
    }
  }
}
