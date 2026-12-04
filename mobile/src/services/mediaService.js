let Audio = null;
try {
  Audio = require('expo-av')?.Audio;
} catch (e) {
  // expo-av not available
}
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { MEDIA_CONFIG } from '../config/mediaConfig';

class MediaService {
  constructor() {
    this.recording = null;
    this.sound = null;
    this.currentPlayingUri = null;
    this.isRecording = false;
  }

  // ─── PERMISSION HELPERS ──────────────────────────────────────

  async requestMicrophonePermission() {
    try {
      if (!Audio?.requestPermissionsAsync) {
        return false;
      }
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Microphone Permission',
          'Metro Buddy needs microphone access to send voice notes. Please enable it in device Settings.',
          [{ text: 'OK' }]
        );
        return false;
      }
      return true;
    } catch (err) {
      console.warn('⚠️ [MediaService] Mic permission check error:', err.message);
      return false;
    }
  }

  async requestCameraPermission() {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission',
          'Metro Buddy needs camera access to take photos or videos.',
          [{ text: 'OK' }]
        );
        return false;
      }
      return true;
    } catch (err) {
      console.warn('⚠️ [MediaService] Camera permission error:', err.message);
      return false;
    }
  }

  async requestPhotoLibraryPermission() {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Photo Library Permission',
          'Metro Buddy needs photo library access to share media with your Metro Buddy.',
          [{ text: 'OK' }]
        );
        return false;
      }
      return true;
    } catch (err) {
      console.warn('⚠️ [MediaService] Library permission error:', err.message);
      return false;
    }
  }

  // ─── AUDIO RECORDING ─────────────────────────────────────────

  async startRecording() {
    if (!Audio) {
      console.warn('⚠️ [MediaService] Audio module not available');
      return null;
    }
    const hasPermission = await this.requestMicrophonePermission();
    if (!hasPermission) return null;

    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      this.recording = recording;
      this.isRecording = true;
      return true;
    } catch (err) {
      console.error('❌ [MediaService] Failed to start recording:', err.message);
      this.isRecording = false;
      return null;
    }
  }

  async stopRecording() {
    if (!this.recording) return null;

    try {
      this.isRecording = false;
      await this.recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });

      const uri = this.recording.getURI();
      const status = await this.recording.getStatusAsync();
      const durationMillis = status.durationMillis || 0;
      const durationSeconds = Math.max(1, Math.round(durationMillis / 1000));

      this.recording = null;

      return {
        uri,
        duration: durationSeconds,
        mimeType: Platform.OS === 'ios' ? 'audio/m4a' : 'audio/mp4',
        fileName: `voice_note_${Date.now()}.${Platform.OS === 'ios' ? 'm4a' : 'mp4'}`,
      };
    } catch (err) {
      console.error('❌ [MediaService] Failed to stop recording:', err.message);
      this.recording = null;
      return null;
    }
  }

  async cancelRecording() {
    if (this.recording) {
      try {
        this.isRecording = false;
        await this.recording.stopAndUnloadAsync();
      } catch {
        // ignore
      }
      this.recording = null;
    }
  }

  // ─── AUDIO PLAYBACK ──────────────────────────────────────────

  async playAudio(uri, onStatusUpdate = null, onFinish = null) {
    if (!Audio) {
      console.warn('⚠️ [MediaService] Audio module not available');
      return null;
    }
    if (!uri) return null;

    try {
      // If already playing this uri, resume
      if (this.sound && this.currentPlayingUri === uri) {
        const status = await this.sound.getStatusAsync();
        if (!status.isPlaying) {
          await this.sound.playAsync();
          return;
        }
      }

      // Stop & unload previous sound
      await this.stopAudio();

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true },
        (status) => {
          if (onStatusUpdate) onStatusUpdate(status);
          if (status.didJustFinish && onFinish) {
            onFinish();
          }
        }
      );

      this.sound = sound;
      this.currentPlayingUri = uri;
    } catch (err) {
      console.error('❌ [MediaService] Failed to play audio:', err.message);
    }
  }

  async pauseAudio() {
    if (this.sound) {
      try {
        await this.sound.pauseAsync();
      } catch {
        // ignore
      }
    }
  }

  async stopAudio() {
    if (this.sound) {
      try {
        await this.sound.stopAsync();
        await this.sound.unloadAsync();
      } catch {
        // ignore
      }
      this.sound = null;
      this.currentPlayingUri = null;
    }
  }

  // ─── IMAGE & VIDEO PICKING ───────────────────────────────────

  async takePhoto() {
    const hasPermission = await this.requestCameraPermission();
    if (!hasPermission) return null;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: MEDIA_CONFIG.IMAGE_COMPRESSION_QUALITY,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        return {
          uri: asset.uri,
          type: 'image',
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || `photo_${Date.now()}.jpg`,
          width: asset.width,
          height: asset.height,
          fileSize: asset.fileSize || 0,
        };
      }
      return null;
    } catch (err) {
      console.error('❌ [MediaService] Take photo error:', err.message);
      return null;
    }
  }

  async pickPhoto() {
    const hasPermission = await this.requestPhotoLibraryPermission();
    if (!hasPermission) return null;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: MEDIA_CONFIG.IMAGE_COMPRESSION_QUALITY,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > MEDIA_CONFIG.MAX_IMAGE_SIZE_BYTES) {
          Alert.alert('File Too Large', MEDIA_CONFIG.ERRORS.IMAGE_TOO_LARGE);
          return null;
        }

        return {
          uri: asset.uri,
          type: 'image',
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || `photo_${Date.now()}.jpg`,
          width: asset.width,
          height: asset.height,
          fileSize: asset.fileSize || 0,
        };
      }
      return null;
    } catch (err) {
      console.error('❌ [MediaService] Pick photo error:', err.message);
      return null;
    }
  }

  async pickVideo() {
    const hasPermission = await this.requestPhotoLibraryPermission();
    if (!hasPermission) return null;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        videoMaxDuration: 120, // 2 mins max
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > MEDIA_CONFIG.MAX_VIDEO_SIZE_BYTES) {
          Alert.alert('File Too Large', MEDIA_CONFIG.ERRORS.VIDEO_TOO_LARGE);
          return null;
        }

        const durationSeconds = asset.duration ? Math.round(asset.duration / 1000) : 0;

        return {
          uri: asset.uri,
          type: 'video',
          mimeType: asset.mimeType || 'video/mp4',
          fileName: asset.fileName || `video_${Date.now()}.mp4`,
          width: asset.width,
          height: asset.height,
          duration: durationSeconds,
          fileSize: asset.fileSize || 0,
        };
      }
      return null;
    } catch (err) {
      console.error('❌ [MediaService] Pick video error:', err.message);
      return null;
    }
  }
}

export const mediaService = new MediaService();
export default mediaService;
