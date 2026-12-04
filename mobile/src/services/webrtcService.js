import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
} from 'react-native-webrtc';

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

class WebRTCService {
  constructor() {
    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;
    this.onRemoteStream = null;
    this.onIceCandidate = null;
    this.onConnectionStateChange = null;
    this.isFrontCamera = true;
    this.iceCandidateQueue = [];
  }

  /**
   * Initialize Peer Connection with provided or default ICE servers
   */
  async init({
    iceServers = DEFAULT_ICE_SERVERS,
    onRemoteStream,
    onIceCandidate,
    onConnectionStateChange,
  }) {
    this.cleanup();

    this.onRemoteStream = onRemoteStream;
    this.onIceCandidate = onIceCandidate;
    this.onConnectionStateChange = onConnectionStateChange;
    this.iceCandidateQueue = [];

    const config = {
      iceServers: iceServers && iceServers.length > 0 ? iceServers : DEFAULT_ICE_SERVERS,
      iceCandidatePoolSize: 10,
    };

    console.log('📡 [WebRTC] Creating RTCPeerConnection...');
    this.peerConnection = new RTCPeerConnection(config);

    // ICE Candidate handler
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.onIceCandidate) {
        this.onIceCandidate(event.candidate);
      }
    };

    // Remote Track / Stream handler
    this.peerConnection.ontrack = (event) => {
      console.log('📡 [WebRTC] Received remote track:', event.track?.kind);
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
      } else if (!this.remoteStream) {
        // Fallback for some Android builds where streams array is empty
        this.remoteStream = new event.target.MediaStream();
        this.remoteStream.addTrack(event.track);
      }
      if (this.onRemoteStream && this.remoteStream) {
        this.onRemoteStream(this.remoteStream);
      }
    };

    // Connection State Change
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection?.connectionState;
      console.log(`📡 [WebRTC] Connection state: ${state}`);
      if (this.onConnectionStateChange) {
        this.onConnectionStateChange(state);
      }
    };

    this.peerConnection.oniceconnectionstatechange = () => {
      console.log(`📡 [WebRTC] ICE connection state: ${this.peerConnection?.iceConnectionState}`);
    };

    return this.peerConnection;
  }

  /**
   * Capture local audio/video media stream
   */
  async startLocalStream({ isVideo = false }) {
    try {
      const constraints = {
        audio: true,
        video: isVideo
          ? {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { ideal: 24 },
            }
          : false,
      };

      console.log(`🎤 [WebRTC] Requesting local user media (video: ${isVideo})...`);
      const stream = await mediaDevices.getUserMedia(constraints);
      this.localStream = stream;

      // Add tracks to peer connection
      if (this.peerConnection) {
        stream.getTracks().forEach((track) => {
          this.peerConnection.addTrack(track, stream);
        });
      }

      return stream;
    } catch (err) {
      console.error('❌ [WebRTC] Error acquiring user media:', err.message);
      throw err;
    }
  }

  /**
   * Create SDP Offer (Caller)
   */
  async createOffer() {
    if (!this.peerConnection) throw new Error('PeerConnection not initialized');

    const offerOptions = {
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    };

    const offer = await this.peerConnection.createOffer(offerOptions);
    await this.peerConnection.setLocalDescription(offer);
    console.log('📡 [WebRTC] Created local SDP offer');

    return offer;
  }

  /**
   * Handle Remote Offer and Create SDP Answer (Receiver)
   */
  async handleRemoteOfferAndCreateAnswer(sdp) {
    if (!this.peerConnection) throw new Error('PeerConnection not initialized');

    const remoteDesc = new RTCSessionDescription(sdp);
    await this.peerConnection.setRemoteDescription(remoteDesc);
    console.log('📡 [WebRTC] Set remote SDP offer');

    // Flush queued ICE candidates
    await this.flushIceCandidates();

    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);
    console.log('📡 [WebRTC] Created local SDP answer');

    return answer;
  }

  /**
   * Handle Remote Answer (Caller)
   */
  async handleRemoteAnswer(sdp) {
    if (!this.peerConnection) return;
    const remoteDesc = new RTCSessionDescription(sdp);
    await this.peerConnection.setRemoteDescription(remoteDesc);
    console.log('📡 [WebRTC] Set remote SDP answer');

    // Flush queued candidates
    await this.flushIceCandidates();
  }

  /**
   * Add ICE Candidate
   */
  async addIceCandidate(candidateData) {
    if (!candidateData) return;

    try {
      const candidate = new RTCIceCandidate(candidateData);
      if (this.peerConnection && this.peerConnection.remoteDescription) {
        await this.peerConnection.addIceCandidate(candidate);
      } else {
        // Queue until remote description is set
        this.iceCandidateQueue.push(candidate);
      }
    } catch (err) {
      console.warn('⚠️ [WebRTC] Error adding ICE candidate:', err.message);
    }
  }

  async flushIceCandidates() {
    while (this.iceCandidateQueue.length > 0) {
      const candidate = this.iceCandidateQueue.shift();
      try {
        if (this.peerConnection) {
          await this.peerConnection.addIceCandidate(candidate);
        }
      } catch (err) {
        console.warn('⚠️ [WebRTC] Error flushing candidate:', err.message);
      }
    }
  }

  /**
   * Mute or unmute microphone
   */
  setMicrophoneMuted(muted) {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    console.log(`🎤 [WebRTC] Mic muted: ${muted}`);
  }

  /**
   * Turn camera on or off
   */
  setCameraEnabled(enabled) {
    if (!this.localStream) return;
    this.localStream.getVideoTracks().forEach((track) => {
      track.enabled = !!enabled;
    });
    console.log(`📹 [WebRTC] Camera enabled: ${enabled}`);
  }

  /**
   * Switch between front and rear cameras
   */
  async switchCamera() {
    if (!this.localStream) return;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack && typeof videoTrack._switchCamera === 'function') {
      try {
        videoTrack._switchCamera();
        this.isFrontCamera = !this.isFrontCamera;
        console.log(`🔄 [WebRTC] Camera switched (front: ${this.isFrontCamera})`);
        return this.isFrontCamera;
      } catch (err) {
        console.warn('⚠️ [WebRTC] Error switching camera:', err.message);
      }
    }
    return this.isFrontCamera;
  }

  /**
   * Full teardown of streams and peer connection
   */
  cleanup() {
    console.log('🧹 [WebRTC] Cleaning up WebRTC session...');

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {}
      });
      this.localStream = null;
    }

    if (this.peerConnection) {
      try {
        this.peerConnection.close();
      } catch (e) {}
      this.peerConnection = null;
    }

    this.remoteStream = null;
    this.iceCandidateQueue = [];
    this.isFrontCamera = true;
  }
}

export default new WebRTCService();
