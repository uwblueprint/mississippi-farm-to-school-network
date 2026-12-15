import { storage } from 'firebase-admin';

import IFileStorageService from '../interfaces/fileStorageService';
import { getErrorMessage } from '@/utilities/errorUtils';
import logger from '@/utilities/logger';

const Logger = logger(__filename);

class FileStorageService implements IFileStorageService {
  bucketName: string;

  constructor(bucketName: string) {
    this.bucketName = bucketName;
  }

  async getFile(fileName: string, expirationTimeMinutes = 60): Promise<string> {
    const bucket = storage().bucket(this.bucketName);
    const expirationDate = new Date();
    expirationDate.setMinutes(expirationDate.getMinutes() + expirationTimeMinutes);

    try {
      // Signing happens locally, but an exists() check is a Storage round trip per
      // file, and farm lists sign a URL for every farm's photo. A missing file just
      // yields a URL that 404s.
      const currentBlob = bucket.file(fileName);
      const [signedUrl] = await currentBlob.getSignedUrl({
        action: 'read',
        expires: expirationDate,
      });

      return signedUrl;
    } catch (error: unknown) {
      Logger.error(`Failed to retrieve file. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getUploadUrl(
    fileName: string,
    contentType: string,
    expirationTimeMinutes = 15
  ): Promise<string> {
    const bucket = storage().bucket(this.bucketName);
    const expirationDate = new Date();
    expirationDate.setMinutes(expirationDate.getMinutes() + expirationTimeMinutes);

    try {
      const currentBlob = bucket.file(fileName);
      const [signedUrl] = await currentBlob.getSignedUrl({
        version: 'v4',
        action: 'write',
        expires: expirationDate,
        contentType,
      });

      return signedUrl;
    } catch (error: unknown) {
      Logger.error(`Failed to generate upload URL. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async fileExists(fileName: string): Promise<boolean> {
    const bucket = storage().bucket(this.bucketName);
    const [exists] = await bucket.file(fileName).exists();
    return exists;
  }

  async getFileSize(fileName: string): Promise<number> {
    const bucket = storage().bucket(this.bucketName);
    const [metadata] = await bucket.file(fileName).getMetadata();
    return Number(metadata.size);
  }

  async createFile(
    fileName: string,
    filePath: string,
    contentType: string | null = null
  ): Promise<void> {
    try {
      const bucket = storage().bucket(this.bucketName);
      const currentBlob = bucket.file(fileName);
      const [exists] = await currentBlob.exists();

      if (exists) {
        throw new Error(`File with name ${fileName} already exists.`);
      }

      await bucket.upload(filePath, {
        destination: fileName,
        metadata: { contentType: contentType || undefined },
      });
    } catch (error: unknown) {
      Logger.error(`Failed to upload file. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async uploadBytes(
    fileName: string,
    buffer: Buffer,
    contentType: string | null = null
  ): Promise<void> {
    try {
      const bucket = storage().bucket(this.bucketName);
      const currentBlob = bucket.file(fileName);
      const [exists] = await currentBlob.exists();

      if (exists) {
        throw new Error(`File with name ${fileName} already exists.`);
      }

      await currentBlob.save(buffer, {
        contentType: contentType || undefined,
      });
    } catch (error: unknown) {
      Logger.error(`Failed to upload file bytes. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async updateFile(
    fileName: string,
    filePath: string,
    contentType: string | null = null
  ): Promise<void> {
    try {
      const bucket = storage().bucket(this.bucketName);
      const currentBlob = bucket.file(fileName);
      const [exists] = await currentBlob.exists();

      if (!exists) {
        throw new Error(`File with name ${fileName} not found.`);
      }

      await bucket.upload(filePath, {
        destination: fileName,
        metadata: { contentType: contentType || undefined },
      });
    } catch (error: unknown) {
      Logger.error(`Failed to update file. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async deleteFile(fileName: string): Promise<void> {
    try {
      const bucket = storage().bucket(this.bucketName);
      const currentBlob = bucket.file(fileName);
      const [exists] = await currentBlob.exists();

      if (!exists) {
        throw new Error(`File with name ${fileName} not found.`);
      }

      await currentBlob.delete();
    } catch (error: unknown) {
      Logger.error(`Failed to delete file. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }
}

export default FileStorageService;
