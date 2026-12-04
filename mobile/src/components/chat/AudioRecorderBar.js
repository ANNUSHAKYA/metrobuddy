import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import mediaService from '../../services/mediaService';

const TEAL = '#008080';

export default function AudioRecorderBar({ onSendRecording, onCancelRecording }) {
  const [durationSec, setDurationSec] = useState(0);
  const timerRef = useRef(null);
  const blinkAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Start duration counter
    timerRef.current = setInterval(() => {
      setDurationSec((prev) => prev + 1);
    }, 1000);

    // Blinking red dot
    Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, { toValue: 0.2, duration: 500, useNativeDriver: true }),
        Animated.timing(blinkAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    ).start();

    return () => {
      clearInterval(timerRef.current);
    };
  }, [blinkAnim]);

  const handleStopAndSend = async () => {
    clearInterval(timerRef.current);
    const audioData = await mediaService.stopRecording();
    if (audioData) {
      onSendRecording(audioData);
    } else {
      onCancelRecording();
    }
  };

  const handleCancel = async () => {
    clearInterval(timerRef.current);
    await mediaService.cancelRecording();
    onCancelRecording();
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <View style={styles.container}>
      {/* Recording Indicator & Timer */}
      <View style={styles.recordStatusRow}>
        <Animated.View style={[styles.redDot, { opacity: blinkAnim }]} />
        <Text style={styles.recordLabel}>Recording</Text>
        <Text style={styles.timerText}>{formatTime(durationSec)}</Text>
      </View>

      {/* Action Buttons: Cancel and Send */}
      <View style={styles.actionButtons}>
        <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.75}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.sendBtn} onPress={handleStopAndSend} activeOpacity={0.85}>
          <Text style={styles.sendIcon}>⬆</Text>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  recordStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
  },
  recordLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ef4444',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timerText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    fontVariant: ['tabular-nums'],
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: TEAL,
    gap: 4,
  },
  sendIcon: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '900',
  },
  sendText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
});
