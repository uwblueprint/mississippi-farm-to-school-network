/**
 * Interface for file storage service
 * Provides operations for managing files in Firebase Cloud Storage
 */
export interface IFileStorageService {
  /**
   * Retrieves a signed URL for accessing a file
   * @param fileName name of file
   * @param expirationTimeMinutes expiration time in minutes for generated URL (default: 60)
   * @returns Signed URL to access the file; for a file that doesn't exist, the URL 404s
   * @throws Error if signing fails
   */
  getFile(fileName: string, expirationTimeMinutes?: number): Promise<string>;

  /**
   * Generates a signed URL that allows a client to upload (PUT) a file directly to storage
   * @param fileName name of file in storage
   * @param contentType MIME type the client must use for the upload
   * @param expirationTimeMinutes expiration time in minutes for generated URL (default: 15)
   * @returns Signed URL the client can PUT the file bytes to
   * @throws Error if URL generation fails
   */
  getUploadUrl(
    fileName: string,
    contentType: string,
    expirationTimeMinutes?: number
  ): Promise<string>;

  /**
   * Checks whether a file exists in storage
   * @param fileName name of file in storage
   * @returns true if the file exists, false otherwise
   */
  fileExists(fileName: string): Promise<boolean>;

  /**
   * Size of a stored file, as recorded by storage (not as claimed by a client)
   * @param fileName name of file in storage
   * @returns size in bytes
   * @throws Error if the file does not exist
   */
  getFileSize(fileName: string): Promise<number>;

  /**
   * Creates a new file in storage
   * @param fileName name of file in storage
   * @param filePath local path to file to upload
   * @param contentType MIME type of file (optional)
   * @throws Error if file name already exists or upload fails
   */
  createFile(fileName: string, filePath: string, contentType?: string | null): Promise<void>;

  /**
   * Uploads raw file bytes to storage (browser-friendly; no server-local file needed)
   * @param fileName name of file in storage (storage key)
   * @param buffer file contents to upload
   * @param contentType MIME type of file (optional)
   * @throws Error if file name already exists or upload fails
   */
  uploadBytes(fileName: string, buffer: Buffer, contentType?: string | null): Promise<void>;

  /**
   * Updates an existing file in storage
   * @param fileName name of file in storage
   * @param filePath local path to file
   * @param contentType MIME type of file (optional)
   * @throws Error if file does not exist or update fails
   */
  updateFile(fileName: string, filePath: string, contentType?: string | null): Promise<void>;

  /**
   * Deletes a file from storage
   * @param fileName name of file to delete
   * @throws Error if file does not exist or deletion fails
   */
  deleteFile(fileName: string): Promise<void>;
}

export default IFileStorageService;
