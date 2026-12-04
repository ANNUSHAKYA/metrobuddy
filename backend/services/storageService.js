const supabase = require('../supabaseClient');

const BUCKET_NAME = 'chat-media';

class StorageService {
  constructor() {
    this.bucketName = BUCKET_NAME;
    this.ensureBucket();
  }

  /**
   * Ensure private chat-media bucket exists in Supabase.
   */
  async ensureBucket() {
    try {
      const { data: buckets } = await supabase.storage.listBuckets();
      const exists = buckets?.some((b) => b.name === this.bucketName);
      if (!exists) {
        await supabase.storage.createBucket(this.bucketName, {
          public: false,
          fileSizeLimit: 52428800, // 50 MB
        });
        console.log(`📦 [StorageService] Created private bucket: ${this.bucketName}`);
      }
    } catch (err) {
      console.warn(`⚠️ [StorageService] Bucket check warning:`, err.message);
    }
  }

  /**
   * Upload binary file buffer to private Supabase storage.
   */
  async uploadFile(path, buffer, mimeType) {
    if (!path || !buffer) {
      throw new Error('Path and buffer are required for upload');
    }

    const { data, error } = await supabase.storage.from(this.bucketName).upload(path, buffer, {
      contentType: mimeType || 'application/octet-stream',
      upsert: true,
    });

    if (error) {
      console.error(`❌ [StorageService] Upload error:`, error.message);
      throw new Error(`Storage upload failed: ${error.message}`);
    }

    return data.path;
  }

  /**
   * Generate a temporary signed URL for authorized access.
   * Default: 600s (10 min) for normal media, 60s for view-once media.
   */
  async createSignedUrl(path, expiresInSeconds = 600) {
    if (!path) return null;

    const { data, error } = await supabase.storage
      .from(this.bucketName)
      .createSignedUrl(path, expiresInSeconds);

    if (error) {
      console.error(`❌ [StorageService] Signed URL error:`, error.message);
      throw new Error(`Failed to create signed URL: ${error.message}`);
    }

    return data.signedUrl;
  }

  /**
   * Delete an object from storage.
   */
  async deleteFile(path) {
    if (!path) return;
    try {
      await supabase.storage.from(this.bucketName).remove([path]);
    } catch (err) {
      console.warn(`⚠️ [StorageService] Delete file warning:`, err.message);
    }
  }
}

const storageService = new StorageService();
module.exports = storageService;
