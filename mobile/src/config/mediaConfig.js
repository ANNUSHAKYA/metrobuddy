export const MEDIA_CONFIG = {
  // Size limits in bytes
  MAX_IMAGE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_VIDEO_SIZE_BYTES: 50 * 1024 * 1024, // 50 MB
  MAX_AUDIO_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB

  // Audio limits
  MAX_AUDIO_DURATION_SECONDS: 300, // 5 minutes

  // Compression presets for images
  IMAGE_COMPRESSION_QUALITY: 0.8,
  IMAGE_MAX_WIDTH: 1920,
  IMAGE_MAX_HEIGHT: 1920,

  // Allowed MIME types
  SUPPORTED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  SUPPORTED_VIDEO_TYPES: ['video/mp4', 'video/quicktime', 'video/webm'],
  SUPPORTED_AUDIO_TYPES: ['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/mpeg'],

  // User-facing error messages
  ERRORS: {
    IMAGE_TOO_LARGE: 'Image is too large. Maximum size is 10 MB.',
    VIDEO_TOO_LARGE: 'Video is too large. Maximum size is 50 MB.',
    AUDIO_TOO_LARGE: 'Audio recording is too large. Maximum size is 10 MB.',
    MIC_PERMISSION_DENIED: 'Microphone permission is required to record voice notes.',
    CAMERA_PERMISSION_DENIED: 'Camera permission is required to take photos or videos.',
    PHOTO_PERMISSION_DENIED: 'Photo library permission is required to share photos or videos.',
    UNSUPPORTED_TYPE: 'Unsupported media file format.',
    UPLOAD_FAILED: 'Media upload failed. Tap to retry.',
    VIEW_ONCE_EXPIRED: 'This view-once media has already been opened and expired.',
  },
};

export default MEDIA_CONFIG;
