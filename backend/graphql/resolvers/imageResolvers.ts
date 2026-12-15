import { randomUUID } from 'crypto';

import { UserInputError } from 'apollo-server';

import { AuthContext } from '@/middlewares/auth';
import FarmService from '@/services/implementations/farmService';
import FileStorageService from '@/services/implementations/fileStorageService';
import ImageService from '@/services/implementations/imageService';
import IFarmService from '@/services/interfaces/farmService';
import IFileStorageService from '@/services/interfaces/fileStorageService';
import IImageService from '@/services/interfaces/imageService';
import { FarmStatus, ImageDTO, ImageDimensionsDTO } from '@/types';
import authHelper from '@/utilities/authHelpers';
import { getErrorMessage } from '@/utilities/errorUtils';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  UNSUPPORTED_IMAGE_TYPE_MESSAGE,
  oversizedImageMessage,
} from '@/utilities/imageUploadLimits';

const defaultBucket = process.env.FIREBASE_STORAGE_DEFAULT_BUCKET || '';
const fileStorageService: IFileStorageService = new FileStorageService(defaultBucket);
const imageService: IImageService = new ImageService();
const farmService: IFarmService = new FarmService();

type ResolvedImage = ImageDTO & { url?: string };

function buildStorageKey(farmId: string, imageId: string): string {
  return `farms/${farmId}/${imageId}`;
}

function buildThumbnailKey(storageKey: string): string {
  return `${storageKey}-thumb`;
}

/** Best-effort removal of a rejected upload and the small copy the browser may have sent with it. */
async function deleteUpload(storageKey: string): Promise<void> {
  await Promise.all([
    fileStorageService.deleteFile(storageKey).catch(() => {}),
    fileStorageService.deleteFile(buildThumbnailKey(storageKey)).catch(() => {}),
  ]);
}

const imageResolvers = {
  Image: {
    farmId: (image: ImageDTO): string => image.farm_id,
    contentType: (image: ImageDTO): string => image.content_type,
    url: (image: ResolvedImage): Promise<string> | string =>
      image.url ?? fileStorageService.getFile(image.storage_key),
  },
  // The parent farm was already visibility-checked by whichever query returned it.
  FarmDTO: {
    // URLs are resolved here so one missing file drops that image instead of
    // failing the whole farms list through the non-null Image.url field. getFile
    // signs without checking the file exists, so check here; the public farms list
    // doesn't request this field, so the extra round trips stay off that path.
    images: async (farm: { id: string }): Promise<ResolvedImage[]> => {
      try {
        const images = await imageService.getImagesByFarm(farm.id);
        const resolved = await Promise.all(
          images.map(async (image): Promise<ResolvedImage | null> => {
            try {
              if (!(await fileStorageService.fileExists(image.storage_key))) return null;
              return { ...image, url: await fileStorageService.getFile(image.storage_key) };
            } catch {
              return null;
            }
          })
        );
        return resolved.filter((image): image is ResolvedImage => image !== null);
      } catch {
        return [];
      }
    },
  },
  Query: {
    getImages: async (
      _parent: undefined,
      { farmId }: { farmId: string },
      context: AuthContext
    ): Promise<ImageDTO[]> => {
      let farm;
      try {
        farm = await farmService.getFarmById(farmId);
      } catch (error: unknown) {
        throw new UserInputError(getErrorMessage(error));
      }

      if (farm.status !== FarmStatus.APPROVED) {
        await authHelper.requireOwnerOrAdmin(context, farm.owner_user_id);
      }

      return imageService.getImagesByFarm(farmId);
    },
  },
  Mutation: {
    requestImageUploadUrl: async (
      _parent: undefined,
      { farmId, contentType }: { farmId: string; contentType: string },
      context: AuthContext
    ): Promise<{
      uploadUrl: string;
      thumbnailUploadUrl: string;
      imageId: string;
      storageKey: string;
    }> => {
      await authHelper.requireAuth(context);
      const farm = await farmService.getFarmById(farmId);
      await authHelper.requireOwnerOrAdmin(context, farm.owner_user_id);

      if (!ALLOWED_IMAGE_TYPES.includes(contentType)) {
        throw new UserInputError(UNSUPPORTED_IMAGE_TYPE_MESSAGE);
      }

      const imageId = randomUUID();
      const storageKey = buildStorageKey(farmId, imageId);
      const uploadUrl = await fileStorageService.getUploadUrl(storageKey, contentType);
      // The browser always makes the small copy a JPEG.
      const thumbnailUploadUrl = await fileStorageService.getUploadUrl(
        buildThumbnailKey(storageKey),
        'image/jpeg'
      );

      return { uploadUrl, thumbnailUploadUrl, imageId, storageKey };
    },
    uploadImageToFarm: async (
      _parent: undefined,
      {
        input,
      }: {
        input: {
          imageId: string;
          farmId: string;
          contentType: string;
          size: number;
          dimensions: ImageDimensionsDTO;
          index?: number | null;
          hasThumbnail?: boolean | null;
        };
      },
      context: AuthContext
    ): Promise<ImageDTO> => {
      await authHelper.requireAuth(context);
      const farm = await farmService.getFarmById(input.farmId);
      await authHelper.requireOwnerOrAdmin(context, farm.owner_user_id);

      const storageKey = buildStorageKey(input.farmId, input.imageId);
      const exists = await fileStorageService.fileExists(storageKey);
      if (!exists) {
        // The small copy may have landed even though the main photo didn't.
        await fileStorageService.deleteFile(buildThumbnailKey(storageKey)).catch(() => {});
        throw new UserInputError('Uploaded file was not found in storage.');
      }
      if (!ALLOWED_IMAGE_TYPES.includes(input.contentType)) {
        await deleteUpload(storageKey);
        throw new UserInputError(UNSUPPORTED_IMAGE_TYPE_MESSAGE);
      }
      // The signed upload URL can't cap the body size, so check what actually
      // landed in storage rather than the size the client claims.
      const size = await fileStorageService.getFileSize(storageKey);
      if (size > MAX_UPLOAD_BYTES) {
        await deleteUpload(storageKey);
        throw new UserInputError(oversizedImageMessage(size));
      }

      // The small copy is only a speed-up: if it's missing or too large, the image is
      // still saved and cards use the full photo.
      // A storage error while checking it is treated the same way.
      let thumbnailKey: string | undefined;
      if (input.hasThumbnail) {
        const candidate = buildThumbnailKey(storageKey);
        try {
          if (await fileStorageService.fileExists(candidate)) {
            if ((await fileStorageService.getFileSize(candidate)) <= MAX_UPLOAD_BYTES) {
              thumbnailKey = candidate;
            } else {
              await fileStorageService.deleteFile(candidate).catch(() => {});
            }
          }
        } catch {
          thumbnailKey = undefined;
        }
      }

      const index =
        input.index === undefined || input.index === null
          ? await imageService.getNextIndex(input.farmId)
          : input.index;

      return imageService.createImageRecord(
        input.imageId,
        input.farmId,
        storageKey,
        input.contentType,
        size,
        input.dimensions,
        index,
        thumbnailKey
      );
    },
    modifyImage: async (
      _parent: undefined,
      {
        imageId,
        input,
      }: { imageId: string; input: { index?: number | null; contentType?: string | null } },
      context: AuthContext
    ): Promise<ImageDTO> => {
      await authHelper.requireAuth(context);
      let image;
      try {
        image = await imageService.getImageById(imageId);
      } catch (error: unknown) {
        throw new UserInputError(getErrorMessage(error));
      }
      const farm = await farmService.getFarmById(image.farm_id);
      await authHelper.requireOwnerOrAdmin(context, farm.owner_user_id);

      return imageService.updateImageRecord(imageId, {
        index: input.index ?? undefined,
        contentType: input.contentType ?? undefined,
      });
    },
    deleteImage: async (
      _parent: undefined,
      { imageId }: { imageId: string },
      context: AuthContext
    ): Promise<boolean> => {
      await authHelper.requireAuth(context);
      let image;
      try {
        image = await imageService.getImageById(imageId);
      } catch (error: unknown) {
        throw new UserInputError(getErrorMessage(error));
      }
      const farm = await farmService.getFarmById(image.farm_id);
      await authHelper.requireOwnerOrAdmin(context, farm.owner_user_id);

      await fileStorageService.deleteFile(image.storage_key);
      if (image.thumbnail_key) {
        await fileStorageService.deleteFile(image.thumbnail_key).catch(() => {});
      }
      await imageService.deleteImageRecord(imageId);
      return true;
    },
  },
};

export default imageResolvers;
