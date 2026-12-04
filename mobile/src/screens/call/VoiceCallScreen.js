import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Animated,
  Image,
  Alert,
} from 'react-native';
import { useCallStore } from '../../store/useCallStore';
import callService from '../../services/callService';

const TEAL = '#008080';
const RED = '#ef4444';
const DARK = '#0f172a';
const SLATE = '#334155';

function formatDuration(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function VoiceCallScreen({ navigation }) {
  const {
    status,
    role,
    peer,
    duration,
    isMuted,
    isSpeaker,
    connectionQuality,
    connectionId,
  } = useCallStore();

  const pulseAnim = useRef(new Animated.Value(1)).current;

  const isConnected = status === 'CONNECTED';
  const isCalling = status === 'CALLING';
  const isConnecting = status === 'CONNECTING';

  useEffect(() => {
    if (isCalling || isConnecting) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isCalling, isConnecting]);

  const handleSafetyPress = () => {
    Alert.alert(
      'Commute Safety',
      `Options for this call with ${peer.handle}:`,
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

  // Status subtitle
  let statusText = 'Calling...';
  if (isConnecting) statusText = 'Connecting...';
  if (isConnected) statusText = '● Connected';
  if (status === 'DECLINED') statusText = 'Call Declined';
  if (status === 'BUSY') statusText = 'Commuter Busy';
  if (status === 'ENDED') statusText = 'Call Ended';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={DARK} />

      {/* ─── Top Bar ─── */}
      <View style={styles.topBar}>
        <View style={styles.secureBadge}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.secureText}>1-to-1 Voice Call</Text>
        </View>

        <TouchableOpacity style={styles.safetyBtn} onPress={handleSafetyPress}>
          <Text style={styles.safetyIcon}>🛡️</Text>
        </TouchableOpacity>
      </View>

      {/* ─── Center Commuter Profile ─── */}
      <View style={styles.centerSection}>
        <Animated.View style={[styles.avatarWrapper, { transform: [{ scale: pulseAnim }] }]}>
          {peer.photo ? (
            <Image source={{ uri: peer.photo }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarEmoji}>{peer.avatar || '🧑‍🤝‍🧑'}</Text>
            </View>
          )}
        </Animated.View>

        <Text style={styles.peerName}>{peer.handle || 'Metro Buddy'}</Text>

        {/* Status Badge / Timer */}
        <View style={styles.statusRow}>
          <Text
            style={[
              styles.statusText,
              isConnected && styles.statusConnected,
              status === 'DECLINED' && styles.statusDeclined,
            ]}
          >
            {statusText}
          </Text>
          {isConnected && (
            <Text style={styles.durationText}> — {formatDuration(duration)}</Text>
          )}
        </View>

        {connectionQuality === 'poor' && isConnected && (
          <View style={styles.qualityPill}>
            <Text style={styles.qualityText}>⚠️ Poor connection</Text>
          </View>
        )}
      </View>

      {/* ─── Bottom Call Controls ─── */}
      <View style={styles.bottomControls}>
        <View style={styles.controlsRow}>
          {/* Mute Toggle */}
          <TouchableOpacity
            style={[styles.controlBtn, isMuted && styles.controlBtnActive]}
            onPress={() => useCallStore.getState().toggleMute()}
            disabled={!isConnected && !isCalling}
            activeOpacity={0.8}
          >
            <View style={[styles.iconBox, isMuted && styles.iconBoxActive]}>
              <Text style={styles.controlEmoji}>{isMuted ? '🔇' : '🎙️'}</Text>
            </View>
            <Text style={[styles.controlLabel, isMuted && styles.controlLabelActive]}>
              {isMuted ? 'Muted' : 'Mute'}
            </Text>
          </TouchableOpacity>

          {/* End Call Button */}
          <TouchableOpacity
            style={styles.endCallBtn}
            onPress={() => callService.endCall({ reason: 'user_ended' })}
            activeOpacity={0.85}
          >
            <Text style={styles.endCallIcon}>✕</Text>
          </TouchableOpacity>

          {/* Speakerphone Toggle */}
          <TouchableOpacity
            style={[styles.controlBtn, isSpeaker && styles.controlBtnActive]}
            onPress={() => useCallStore.getState().toggleSpeaker()}
            activeOpacity={0.8}
          >
            <View style={[styles.iconBox, isSpeaker && styles.iconBoxActive]}>
              <Text style={styles.controlEmoji}>{isSpeaker ? '🔊' : '🔈'}</Text>
            </View>
            <Text style={[styles.controlLabel, isSpeaker && styles.controlLabelActive]}>
              {isSpeaker ? 'Speaker' : 'Earpiece'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  lockIcon: {
    fontSize: 12,
    marginRight: 6,
  },
  secureText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
  },
  safetyBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  safetyIcon: {
    fontSize: 18,
  },
  centerSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  avatarWrapper: {
    marginBottom: 20,
  },
  avatarCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(0, 128, 128, 0.25)',
    borderWidth: 3,
    borderColor: TEAL,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImg: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: TEAL,
  },
  avatarEmoji: {
    fontSize: 54,
  },
  peerName: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 15,
    color: '#94a3b8',
    fontWeight: '500',
  },
  statusConnected: {
    color: '#10b981',
    fontWeight: '600',
  },
  statusDeclined: {
    color: RED,
  },
  durationText: {
    fontSize: 15,
    color: '#cbd5e1',
    fontWeight: '600',
  },
  qualityPill: {
    marginTop: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  qualityText: {
    color: '#f59e0b',
    fontSize: 12,
    fontWeight: '500',
  },
  bottomControls: {
    paddingBottom: 40,
    paddingHorizontal: 24,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  controlBtn: {
    alignItems: 'center',
    width: 76,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: SLATE,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  iconBoxActive: {
    backgroundColor: '#ffffff',
  },
  controlEmoji: {
    fontSize: 24,
  },
  controlLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
  },
  controlLabelActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  endCallBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: RED,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: RED,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  endCallIcon: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: 'bold',
  },
});
