import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
  Image,
} from 'react-native';
import { useCallStore } from '../../store/useCallStore';
import callService from '../../services/callService';

const TEAL = '#008080';
const RED = '#ef4444';
const DARK = '#0f172a';

export default function IncomingCallModal() {
  const { status, role, type, peer } = useCallStore();
  const isIncoming = status === 'RINGING' && role === 'receiver';

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isIncoming) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isIncoming]);

  if (!isIncoming) return null;

  const isVideo = type === 'VIDEO';

  return (
    <Modal visible={isIncoming} transparent animationType="fade" statusBarTranslucent>
      <StatusBar barStyle="light-content" backgroundColor="rgba(15, 23, 42, 0.95)" />
      <View style={styles.overlay}>
        <View style={styles.content}>
          {/* Call Type Indicator */}
          <View style={styles.typeBadge}>
            <Text style={styles.typeIcon}>{isVideo ? '📹' : '📞'}</Text>
            <Text style={styles.typeText}>
              Incoming {isVideo ? 'Video' : 'Voice'} Call
            </Text>
          </View>

          {/* Caller Avatar */}
          <Animated.View style={[styles.avatarWrapper, { transform: [{ scale: pulseAnim }] }]}>
            {peer.photo ? (
              <Image source={{ uri: peer.photo }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarEmoji}>{peer.avatar || '🧑‍🤝‍🧑'}</Text>
              </View>
            )}
          </Animated.View>

          {/* Caller Handle */}
          <Text style={styles.callerName}>{peer.handle || 'Metro Buddy'}</Text>
          <Text style={styles.subtext}>Metro Buddy Commuter</Text>

          {/* Action Buttons */}
          <View style={styles.buttonRow}>
            {/* Decline */}
            <TouchableOpacity
              style={[styles.actionBtn, styles.declineBtn]}
              onPress={() => callService.declineCall({ reason: 'user_declined' })}
              activeOpacity={0.8}
            >
              <View style={styles.btnIconCircle}>
                <Text style={styles.btnEmoji}>✕</Text>
              </View>
              <Text style={styles.btnLabel}>Decline</Text>
            </TouchableOpacity>

            {/* Accept */}
            <TouchableOpacity
              style={[styles.actionBtn, styles.acceptBtn]}
              onPress={() => callService.acceptCall()}
              activeOpacity={0.8}
            >
              <View style={[styles.btnIconCircle, styles.acceptIconCircle]}>
                <Text style={styles.btnEmoji}>{isVideo ? '📹' : '📞'}</Text>
              </View>
              <Text style={styles.btnLabel}>Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  content: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 36,
  },
  typeIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  typeText: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  avatarWrapper: {
    marginBottom: 24,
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
  },
  avatarImg: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: TEAL,
  },
  avatarEmoji: {
    fontSize: 48,
  },
  callerName: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 6,
    textAlign: 'center',
  },
  subtext: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 56,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 16,
  },
  actionBtn: {
    alignItems: 'center',
  },
  btnIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: RED,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: RED,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    marginBottom: 8,
  },
  acceptIconCircle: {
    backgroundColor: '#10b981',
    shadowColor: '#10b981',
  },
  btnEmoji: {
    fontSize: 26,
    color: '#ffffff',
  },
  btnLabel: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
  },
});
