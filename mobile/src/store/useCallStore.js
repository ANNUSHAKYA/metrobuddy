import { create } from 'zustand';
import webrtcService from '../services/webrtcService';
import callAudioService from '../services/callAudioService';

const initialState = {
  status: 'IDLE', // 'IDLE', 'CALLING', 'RINGING', 'CONNECTING', 'CONNECTED', 'DECLINED', 'MISSED', 'BUSY', 'FAILED', 'ENDED'
  callId: null,
  connectionId: null,
  type: 'VOICE', // 'VOICE' | 'VIDEO'
  role: null, // 'caller' | 'receiver'
  peer: {
    id: null,
    handle: 'Metro Buddy',
    avatar: '🧑‍🤝‍🧑',
    photo: null,
  },
  duration: 0,
  isMuted: false,
  isSpeaker: false,
  isCameraOff: false,
  isFrontCamera: true,
  localStream: null,
  remoteStream: null,
  connectionQuality: 'good', // 'good' | 'poor'
  errorMessage: null,
};

export const useCallStore = create((set, get) => ({
  ...initialState,

  /**
   * Set overall call status with optional metadata updates
   */
  setCallStatus: (status, extra = {}) => {
    set((state) => ({
      status,
      ...extra,
    }));
  },

  /**
   * Set local and/or remote streams
   */
  setStreams: ({ localStream, remoteStream }) => {
    set((state) => ({
      localStream: localStream !== undefined ? localStream : state.localStream,
      remoteStream: remoteStream !== undefined ? remoteStream : state.remoteStream,
    }));
  },

  setRemoteStream: (remoteStream) => {
    set({ remoteStream });
  },

  /**
   * Toggle microphone mute
   */
  toggleMute: () => {
    const nextMuted = !get().isMuted;
    webrtcService.setMicrophoneMuted(nextMuted);
    set({ isMuted: nextMuted });
    return nextMuted;
  },

  /**
   * Toggle speakerphone
   */
  toggleSpeaker: () => {
    const nextSpeaker = !get().isSpeaker;
    callAudioService.setSpeakerphoneOn(nextSpeaker);
    set({ isSpeaker: nextSpeaker });
    return nextSpeaker;
  },

  /**
   * Toggle camera on/off
   */
  toggleCamera: () => {
    const nextCameraOff = !get().isCameraOff;
    webrtcService.setCameraEnabled(!nextCameraOff);
    set({ isCameraOff: nextCameraOff });
    return nextCameraOff;
  },

  /**
   * Switch front / rear camera
   */
  switchCamera: async () => {
    const isFront = await webrtcService.switchCamera();
    set({ isFrontCamera: isFront });
  },

  /**
   * Increment duration counter
   */
  incrementDuration: () => {
    set((state) => ({ duration: state.duration + 1 }));
  },

  /**
   * Update connection quality indicator
   */
  setConnectionQuality: (quality) => {
    set({ connectionQuality: quality });
  },

  /**
   * Reset store to initial idle state
   */
  resetCall: () => {
    set(initialState);
  },
}));
