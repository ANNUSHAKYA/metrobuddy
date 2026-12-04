import InCallManager from 'react-native-incall-manager';
import { Platform } from 'react-native';

class CallAudioService {
  constructor() {
    this.isActive = false;
    this.isSpeaker = false;
  }

  /**
   * Start in-call audio session
   * @param {'audio' | 'video'} mediaType
   */
  start(mediaType = 'audio') {
    try {
      if (this.isActive) return;
      this.isActive = true;

      const media = mediaType === 'video' ? 'video' : 'audio';
      // Default to speaker for video, earpiece for voice
      const autoSpeaker = media === 'video';
      this.isSpeaker = autoSpeaker;

      InCallManager.start({ media, auto: true, ringback: '' });
      InCallManager.setSpeakerphoneOn(autoSpeaker);
      InCallManager.setKeepScreenOn(true);

      // Proximity sensor: turn off screen when held to ear for voice calls
      if (media === 'audio' && Platform.OS === 'android') {
        InCallManager.setProximitySensorEnabled(true);
      }

      console.log(`🔊 [CallAudioService] Started ${media} audio session (speaker: ${autoSpeaker})`);
    } catch (err) {
      console.warn('⚠️ [CallAudioService] Error starting audio session:', err.message);
    }
  }

  /**
   * Stop in-call audio session and restore normal audio
   */
  stop() {
    try {
      this.stopRingtone();
      this.stopRingback();

      if (!this.isActive) return;
      this.isActive = false;
      this.isSpeaker = false;

      InCallManager.setKeepScreenOn(false);
      InCallManager.setProximitySensorEnabled(false);
      InCallManager.setSpeakerphoneOn(false);
      InCallManager.stop();

      console.log('🔇 [CallAudioService] Stopped audio session');
    } catch (err) {
      console.warn('⚠️ [CallAudioService] Error stopping audio session:', err.message);
    }
  }

  /**
   * Toggle or set speakerphone
   * @param {boolean} enabled
   */
  setSpeakerphoneOn(enabled) {
    try {
      this.isSpeaker = !!enabled;
      InCallManager.setSpeakerphoneOn(this.isSpeaker);
      console.log(`🔊 [CallAudioService] Speakerphone set to ${this.isSpeaker}`);
      return this.isSpeaker;
    } catch (err) {
      console.warn('⚠️ [CallAudioService] Error setting speakerphone:', err.message);
      return false;
    }
  }

  /**
   * Start ringtone for incoming call
   */
  startRingtone() {
    try {
      InCallManager.startRingtone('_DEFAULT_');
    } catch (err) {
      console.warn('⚠️ [CallAudioService] Error playing ringtone:', err.message);
    }
  }

  /**
   * Stop ringtone
   */
  stopRingtone() {
    try {
      InCallManager.stopRingtone();
    } catch (err) {
      // ignore
    }
  }

  /**
   * Start ringback tone for outgoing call
   */
  startRingback() {
    try {
      InCallManager.startRingback('_DEFAULT_');
    } catch (err) {
      console.warn('⚠️ [CallAudioService] Error playing ringback:', err.message);
    }
  }

  /**
   * Stop ringback tone
   */
  stopRingback() {
    try {
      InCallManager.stopRingback();
    } catch (err) {
      // ignore
    }
  }
}

export default new CallAudioService();
