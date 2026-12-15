const mockGetFile = jest.fn();
const mockGetImagesByFarm = jest.fn();
const mockGetRecordsByFarm = jest.fn();

jest.mock('@/services/implementations/farmService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('@/services/implementations/userService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('@/services/implementations/fileStorageService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ getFile: mockGetFile })),
}));

jest.mock('@/services/implementations/imageService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ getImagesByFarm: mockGetImagesByFarm })),
}));

jest.mock('@/services/implementations/storedFileService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ getRecordsByFarm: mockGetRecordsByFarm })),
}));

import fileStorageResolvers from '@/graphql/resolvers/fileStorageResolvers';

const { primary_image_url: fullUrl, primary_thumbnail_url: thumbnailUrl } =
  fileStorageResolvers.FarmDTO;

const FARM = { id: 'farm-1', cover_photo: 'cover' };

describe('farm cover URLs', () => {
  beforeEach(() => {
    mockGetFile.mockReset().mockImplementation(async (key: string) => `https://signed/${key}`);
    mockGetImagesByFarm.mockReset().mockResolvedValue([
      { id: 'other', storage_key: 'other-key' },
      { id: 'cover', storage_key: 'cover-key', thumbnail_key: 'cover-key-thumb' },
    ]);
    mockGetRecordsByFarm.mockReset().mockResolvedValue([]);
  });

  test('the image URL is the full-size cover even when it has a small copy', async () => {
    expect(await fullUrl(FARM)).toBe('https://signed/cover-key');
  });

  test('the thumbnail URL is the small copy', async () => {
    expect(await thumbnailUrl(FARM)).toBe('https://signed/cover-key-thumb');
  });

  test('the thumbnail URL is the full image when there is no small copy', async () => {
    expect(await thumbnailUrl({ id: 'farm-1', cover_photo: 'other' })).toBe(
      'https://signed/other-key'
    );
  });

  test('older uploads are used when the farm has no images', async () => {
    mockGetImagesByFarm.mockResolvedValue([]);
    mockGetRecordsByFarm.mockResolvedValue([{ id: 'old', storage_key: 'old-key' }]);
    expect(await fullUrl(FARM)).toBe('https://signed/old-key');
    expect(await thumbnailUrl(FARM)).toBe('https://signed/old-key');
  });

  test('both are null when the farm has no photos or storage fails', async () => {
    mockGetFile.mockRejectedValue(new Error('storage down'));
    expect(await fullUrl(FARM)).toBeNull();
    mockGetImagesByFarm.mockResolvedValue([]);
    expect(await thumbnailUrl(FARM)).toBeNull();
  });
});
