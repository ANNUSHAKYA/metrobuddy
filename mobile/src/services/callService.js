import client from '../api/client';
import { getSocket } from '../api/socketClient';
import { useCallStore } from '../store/useCallStore';
import webrtcService from './webrtcService';
import callAudioService from './callAudioService';
import { requestMicrophonePermission, requestCameraPermission } from '../utils/callPermissions';
import { Alert } from 'react-native';

const CALL_RINGING_TIMEOUT_MS = 35000; // 35 seconds timeout

class CallService {
  constructor() {
    this.timerInterval = null;
    this.ringingTimeoutTimer = null;
    this.socket = null;
    this.navigationRef = null;
  }

  setNavigationRef(ref) {
    this.navigationRef = ref;
  }

  /**
   * Register Socket.IO signaling event listeners
   */
  initSocketListeners() {
    const socket = getSocket();
    if (!socket || this.socket === socket) return;

    this.socket = socket;
    console.log('📞 [CallService] Registering Socket.IO call listeners...');

    // 1. Incoming Call
    socket.off('call:incoming');
    socket.on('call:incoming', (data) => {
      console.log('📞 [CallService] Received call:incoming:', data);
      const currentStatus = useCallStore.getState().status;

      // If already in a call, reject with busy
      if (currentStatus !== 'IDLE') {
        socket.emit('call:decline', { callId: data.callId, reason: 'busy' });
        return;
      }

      useCallStore.getState().setCallStatus('RINGING', {
        callId: data.callId,
        connectionId: data.connectionId,
        type: data.type || 'VOICE',
        role: 'receiver',
        peer: {
          id: data.callerId,
          handle: data.callerHandle || 'Metro Buddy',
          avatar: data.callerAvatar || '🧑‍🤝‍🧑',
          photo: data.callerPhoto || null,
        },
      });

      // Start incoming ringtone
      callAudioService.startRingtone();

      // Start ringing timeout on receiver side
      this.startRingingTimeout(data.callId, false);
    });

    // 2. Call Accepted
    socket.off('call:accepted');
    socket.on('call:accepted', async (data) => {
      console.log('📞 [CallService] Received call:accepted:', data);
      this.clearRingingTimeout();
      callAudioService.stopRingback();

      useCallStore.getState().setCallStatus('CONNECTING');

      // Caller sends SDP offer upon acceptance
      try {
        const offer = await webrtcService.createOffer();
        socket.emit('call:offer', {
          callId: data.callId,
          sdp: offer,
          targetUserId: useCallStore.getState().peer.id,
        });
      } catch (err) {
        console.error('❌ [CallService] Failed to send SDP offer:', err.message);
        this.endCall({ reason: 'offer_creation_failed' });
      }
    });

    // 3. WebRTC SDP Offer (Receiver receives)
    socket.off('call:offer');
    socket.on('call:offer', async ({ callId, sdp }) => {
      console.log('📞 [CallService] Received SDP offer for call:', callId);
      try {
        const answer = await webrtcService.handleRemoteOfferAndCreateAnswer(sdp);
        socket.emit('call:answer', {
          callId,
          sdp: answer,
          targetUserId: useCallStore.getState().peer.id,
        });
      } catch (err) {
        console.error('❌ [CallService] Failed handling SDP offer:', err.message);
      }
    });

    // 4. WebRTC SDP Answer (Caller receives)
    socket.off('call:answer');
    socket.on('call:answer', async ({ callId, sdp }) => {
      console.log('📞 [CallService] Received SDP answer for call:', callId);
      try {
        await webrtcService.handleRemoteAnswer(sdp);
      } catch (err) {
        console.error('❌ [CallService] Failed handling SDP answer:', err.message);
      }
    });

    // 5. ICE Candidate
    socket.off('call:ice_candidate');
    socket.on('call:ice_candidate', async ({ candidate }) => {
      if (candidate) {
        await webrtcService.addIceCandidate(candidate);
      }
    });

    // 6. Call Declined
    socket.off('call:declined');
    socket.on('call:declined', (data) => {
      console.log('📞 [CallService] Call declined:', data);
      this.cleanupCallState('DECLINED', data.reason === 'busy' ? 'Commuter is currently busy.' : 'Call declined');
    });

    // 7. Call Ended
    socket.off('call:ended');
    socket.on('call:ended', (data) => {
      console.log('📞 [CallService] Call ended by remote peer:', data);
      this.cleanupCallState('ENDED', 'Call ended');
    });
  }

  /**
   * Start an Outgoing Call (Voice or Video)
   */
  async initiateCall({
    receiverId,
    connectionId,
    type = 'VOICE',
    peerHandle = 'Metro Buddy',
    peerAvatar = '🧑‍🤝‍🧑',
    peerPhoto = null,
  }) {
    try {
      // 1. Check microphone permission
      const micGranted = await requestMicrophonePermission();
      if (!micGranted) return false;

      // 2. If video call, check camera permission (allow voice fallback if denied)
      let isVideo = type.toUpperCase() === 'VIDEO';
      if (isVideo) {
        const cameraGranted = await requestCameraPermission();
        if (!cameraGranted) {
          isVideo = false;
          type = 'VOICE';
        }
      }

      useCallStore.getState().setCallStatus('CALLING', {
        type,
        role: 'caller',
        connectionId,
        peer: {
          id: receiverId,
          handle: peerHandle,
          avatar: peerAvatar,
          photo: peerPhoto,
        },
      });

      // 3. Play outgoing ringback tone
      callAudioService.startRingback();

      // 4. Request backend initiate call
      const res = await client.post('/calls/initiate', {
        receiverId,
        connectionId,
        type,
      });

      const { call, iceServers } = res.data;

      useCallStore.getState().setCallStatus('CALLING', {
        callId: call.id,
        connectionId: call.connectionId,
      });

      // Join call socket room
      const socket = getSocket();
      if (socket) {
        socket.emit('call:join_room', { callId: call.id });
      }

      // 5. Initialize WebRTC peer connection
      await webrtcService.init({
        iceServers,
        onRemoteStream: (stream) => {
          console.log('📡 [CallService] Remote stream ready');
          useCallStore.getState().setRemoteStream(stream);
        },
        onIceCandidate: (candidate) => {
          if (socket) {
            socket.emit('call:ice_candidate', {
              callId: call.id,
              candidate,
              targetUserId: receiverId,
            });
          }
        },
        onConnectionStateChange: (state) => {
          if (state === 'connected') {
            this.handleCallConnected(type);
          } else if (state === 'failed' || state === 'disconnected') {
            useCallStore.getState().setConnectionQuality('poor');
          }
        },
      });

      // 6. Capture local media stream
      const localStream = await webrtcService.startLocalStream({ isVideo });
      useCallStore.getState().setStreams({ localStream });

      // Start ringing timeout (35s)
      this.startRingingTimeout(call.id, true);

      // Navigate to active call screen
      if (this.navigationRef) {
        this.navigationRef.navigate(isVideo ? 'VideoCall' : 'VoiceCall');
      }

      return true;
    } catch (err) {
      console.warn('⚠️ [CallService] Initiate call failed:', err.response?.data?.error || err.message);
      callAudioService.stopRingback();

      const errorMsg = err.response?.data?.error || "Calling isn't available for this connection.";
      const isBusy = err.response?.status === 486 || err.response?.data?.busy;

      useCallStore.getState().setCallStatus(isBusy ? 'BUSY' : 'FAILED', {
        errorMessage: errorMsg,
      });

      Alert.alert(isBusy ? 'Commuter Unavailable' : 'Cannot Start Call', errorMsg);
      setTimeout(() => useCallStore.getState().resetCall(), 2500);
      return false;
    }
  }

  /**
   * Accept an Incoming Call
   */
  async acceptCall() {
    const { callId, type, peer } = useCallStore.getState();
    if (!callId) return;

    try {
      this.clearRingingTimeout();
      callAudioService.stopRingtone();

      // Check mic permission
      const micGranted = await requestMicrophonePermission();
      if (!micGranted) {
        this.declineCall({ reason: 'permission_denied' });
        return;
      }

      let isVideo = type === 'VIDEO';
      if (isVideo) {
        const cameraGranted = await requestCameraPermission();
        if (!cameraGranted) {
          isVideo = false;
        }
      }

      useCallStore.getState().setCallStatus('CONNECTING');

      // Backend accept call
      const res = await client.post(`/calls/${callId}/accept`);
      const { iceServers } = res.data;

      const socket = getSocket();
      if (socket) {
        socket.emit('call:join_room', { callId });
      }

      // Initialize WebRTC as receiver
      await webrtcService.init({
        iceServers,
        onRemoteStream: (stream) => {
          console.log('📡 [CallService] Receiver got remote stream');
          useCallStore.getState().setRemoteStream(stream);
        },
        onIceCandidate: (candidate) => {
          if (socket) {
            socket.emit('call:ice_candidate', {
              callId,
              candidate,
              targetUserId: peer.id,
            });
          }
        },
        onConnectionStateChange: (state) => {
          if (state === 'connected') {
            this.handleCallConnected(type);
          } else if (state === 'failed') {
            useCallStore.getState().setConnectionQuality('poor');
          }
        },
      });

      // Capture local stream
      const localStream = await webrtcService.startLocalStream({ isVideo });
      useCallStore.getState().setStreams({ localStream });

      // Navigate to call screen
      if (this.navigationRef) {
        this.navigationRef.navigate(isVideo ? 'VideoCall' : 'VoiceCall');
      }
    } catch (err) {
      console.error('❌ [CallService] Error accepting call:', err.message);
      this.declineCall({ reason: 'accept_failed' });
    }
  }

  /**
   * Decline an Incoming Call
   */
  async declineCall({ reason = 'declined' } = {}) {
    const { callId } = useCallStore.getState();
    this.clearRingingTimeout();
    callAudioService.stopRingtone();
    callAudioService.stopRingback();

    if (callId) {
      try {
        await client.post(`/calls/${callId}/decline`, { reason });
      } catch (err) {
        console.warn('⚠️ [CallService] Error reporting decline to backend:', err.message);
      }
    }

    this.cleanupCallState('DECLINED');
  }

  /**
   * End an Active Call
   */
  async endCall({ reason = 'user_ended' } = {}) {
    const { callId } = useCallStore.getState();
    this.clearRingingTimeout();
    this.stopDurationTimer();
    callAudioService.stop();

    if (callId) {
      try {
        await client.post(`/calls/${callId}/end`, { reason });
      } catch (err) {
        console.warn('⚠️ [CallService] Error ending call on backend:', err.message);
      }
    }

    this.cleanupCallState('ENDED');
  }

  /**
   * Handles call connected state: starts audio routing and timer
   */
  handleCallConnected(type) {
    console.log('✅ [CallService] Call successfully CONNECTED!');
    this.clearRingingTimeout();
    callAudioService.stopRingback();
    callAudioService.stopRingtone();

    // Start InCallManager audio session
    callAudioService.start(type === 'VIDEO' ? 'video' : 'audio');

    useCallStore.getState().setCallStatus('CONNECTED');
    this.startDurationTimer();
  }

  startDurationTimer() {
    this.stopDurationTimer();
    this.timerInterval = setInterval(() => {
      useCallStore.getState().incrementDuration();
    }, 1000);
  }

  stopDurationTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  startRingingTimeout(callId, isCaller) {
    this.clearRingingTimeout();
    this.ringingTimeoutTimer = setTimeout(async () => {
      console.log('⏰ [CallService] Ringing timed out after 35s');
      if (isCaller) {
        this.endCall({ reason: 'timeout' });
      } else {
        this.declineCall({ reason: 'missed' });
      }
    }, CALL_RINGING_TIMEOUT_MS);
  }

  clearRingingTimeout() {
    if (this.ringingTimeoutTimer) {
      clearTimeout(this.ringingTimeoutTimer);
      this.ringingTimeoutTimer = null;
    }
  }

  cleanupCallState(finalStatus = 'ENDED', errorMsg = null) {
    this.stopDurationTimer();
    this.clearRingingTimeout();
    callAudioService.stop();
    webrtcService.cleanup();

    useCallStore.getState().setCallStatus(finalStatus, {
      errorMessage: errorMsg,
    });

    setTimeout(() => {
      useCallStore.getState().resetCall();
      if (this.navigationRef && this.navigationRef.canGoBack()) {
        this.navigationRef.goBack();
      }
    }, 1500);
  }
}

export default new CallService();
