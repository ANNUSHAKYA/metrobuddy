import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  Image,
} from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useCallStore } from '../../store/useCallStore';
import callService from '../../services/callService';

const TEAL = '#008080';
const RED = '#ef4444';
const DARK = '#0f172a';
const SLATE = 'rgba(15, 23, 42, 0.75)';

function formatDuration(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function VideoCallScreen({ navigation }) {
  const {
    status,
    peer,
    duration,
    isMuted,
    isSpeaker,
    isCameraOff,
    isFrontCamera,
    localStream,
    remoteStream,
    connectionQuality,
    connectionId,
  } = useCallStore();

  const isConnected = status === 'CONNECTED';
  const localStreamUrl = localStream?.toURL ? localStream.toURL() : null;
  const remoteStreamUrl = remoteStream?.toURL ? remoteStream.toURL() : null;

  const handleSafetyPress = () => {
    Alert.alert(
      'Commute Safety',
      `Options for this video call with ${peer.handle}:`,
      [
        {
          text: 'Report Commuter',
          onPress: () => {
            navigation.navigate('SafetyCenter', {
              reportUserId: peer.id,
              reportUserHandle: peer.handle,
              connectionId,
            });
          },
        },
        {
          text: 'End & Block Commuter',
          style: 'destructive',
          onPress: async () => {
            await callService.endCall({ reason: 'blocked' });
            navigation.navigate('SafetyCenter', {
              blockUserId: peer.id,
              blockUserHandle: peer.handle,
              connectionId,
            });
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* ─── 1. Remote Video (Full Screen) ─── */}
      {remoteStreamUrl ? (
        <RTCView
          streamURL={remoteStreamUrl}
          style={styles.remoteVideo}
          objectFit="cover"
          zOrder={0}
        />
      ) : (
        <View style={styles.remotePlaceholder}>
          <View style={styles.avatarCircle}>
            {peer.photo ? (
              <Image source={{ uri: peer.photo }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarEmoji}>{peer.avatar || '🧑‍🤝‍🧑'}</Text>
            )}
          </View>
          <Text style={styles.remoteName}>{peer.handle || 'Metro Buddy'}</Text>
          <Text style={styles.remoteStatus}>
            {isConnected ? 'Camera off' : status === 'CONNECTING' ? 'Connecting video...' : 'Calling...'}
          </Text>
        </View>
      )}

      {/* ─── 2. Local Video (Picture-in-Picture) ─── */}
      {!isCameraOff && localStreamUrl && (
        <View style={styles.pipContainer}>
          <RTCView
            streamURL={localStreamUrl}
            style={styles.localVideo}
            objectFit="cover"
            mirror={isFrontCamera}
            zOrder={1}
          />
        </View>
      )}

      {/* ─── 3. Top Overlay Bar ─── */}
      <SafeAreaView style={styles.topSafeArea}>
        <View style={styles.topBar}>
          <View style={styles.peerInfoBadge}>
            <Text style={styles.peerHandle}>{peer.handle}</Text>
            <View style={styles.statusIndicatorRow}>
              <View style={[styles.statusDot, isConnected && styles.statusDotConnected]} />
              <Text style={styles.timerText}>
                {isConnected ? formatDuration(duration) : status === 'CONNECTING' ? 'Connecting...' : 'Ringing...'}
              </Text>
            </View>
          </View>

          <TouchableOpacity style={styles.safetyBtn} onPress={handleSafetyPress}>
            <Text style={styles.safetyIcon}>🛡️</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* ─── 4. Floating Controls Bar ─── */}
      <SafeAreaView style={styles.bottomSafeArea}>
        <View style={styles.controlsBar}>
          {/* Mute Mic */}
          <TouchableOpacity
            style={[styles.actionBtn, isMuted && styles.actionBtnActive]}
            onPress={() => useCallStore.getState().toggleMute()}
          >
            <Text style={styles.btnEmoji}>{isMuted ? '🔇' : '🎙️'}</Text>
          </TouchableOpacity>

          {/* Camera On/Off */}
          <TouchableOpacity
            style={[styles.actionBtn, isCameraOff && styles.actionBtnActive]}
            onPress={() => useCallStore.getState().toggleCamera()}
          >
            <Text style={styles.btnEmoji}>{isCameraOff ? '🚫' : '📹'}</Text>
          </TouchableOpacity>

          {/* Flip Camera */}
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => useCallStore.getState().switchCamera()}
            disabled={isCameraOff}
          >
            <Text style={styles.btnEmoji}>🔄</Text>
          </TouchableOpacity>

          {/* Speaker Toggle */}
          <TouchableOpacity
            style={[styles.actionBtn, isSpeaker && styles.actionBtnActive]}
            onPress={() => useCallStore.getState().toggleSpeaker()}
          >
            <Text style={styles.btnEmoji}>{isSpeaker ? '🔊' : '🔈'}</Text>
          </TouchableOpacity>

          {/* End Call Button */}
          <TouchableOpacity
            style={styles.endBtn}
            onPress={() => callService.endCall({ reason: 'user_ended' })}
          >
            <Text style={styles.endEmoji}>✕</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK,
  },
  remoteVideo: {
    ...StyleSheet.absoluteFillObject,
  },
  remotePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: DARK,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(0, 128, 128, 0.25)',
    borderWidth: 3,
    borderColor: TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarImg: {
    width: 110,
    height: 110,
    borderRadius: 55,
  },
  avatarEmoji: {
    fontSize: 48,
  },
  remoteName: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 6,
  },
  remoteStatus: {
    color: '#94a3b8',
    fontSize: 14,
  },
  pipContainer: {
    position: 'absolute',
    top: 100,
    right: 18,
    width: 100,
    height: 150,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    backgroundColor: '#000000',
    elevation: 8,
    zIndex: 10,
  },
  localVideo: {
    width: '100%',
    height: '100%',
  },
  topSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  peerInfoBadge: {
    backgroundColor: SLATE,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  peerHandle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  statusIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#f59e0b',
    marginRight: 6,
  },
  statusDotConnected: {
    backgroundColor: '#10b981',
  },
  timerText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '500',
  },
  safetyBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: SLATE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  safetyIcon: {
    fontSize: 18,
  },
  bottomSafeArea: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    zIndex: 20,
    alignItems: 'center',
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SLATE,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 36,
    gap: 12,
  },
  actionBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnActive: {
    backgroundColor: '#ffffff',
  },
  btnEmoji: {
    fontSize: 20,
  },
  endBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: RED,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
    shadowColor: RED,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  endEmoji: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: 'bold',
  },
});
