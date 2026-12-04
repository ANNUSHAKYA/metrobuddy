import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

const TEAL = '#008080';
const RED = '#ef4444';
const SLATE = '#64748b';

export default function CallEventBubble({ message, onCallBack }) {
  const isMissed =
    message.content?.includes('Missed') ||
    message.content?.includes('Declined') ||
    message.content?.includes('Unavailable');

  const isVideo = message.content?.includes('Video') || message.content?.includes('📹');

  return (
    <View style={styles.container}>
      <View style={[styles.bubble, isMissed ? styles.bubbleMissed : styles.bubbleStandard]}>
        <View style={[styles.iconBox, isMissed ? styles.iconBoxMissed : styles.iconBoxStandard]}>
          <Text style={styles.iconEmoji}>{isVideo ? '📹' : '📞'}</Text>
        </View>

        <View style={styles.textContainer}>
          <Text style={[styles.title, isMissed && styles.titleMissed]} numberOfLines={1}>
            {message.content || (isVideo ? 'Video Call' : 'Voice Call')}
          </Text>
          <Text style={styles.timeSubtext}>
            {new Date(message.createdAt || Date.now()).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>

        {onCallBack && (
          <TouchableOpacity
            style={styles.callBackBtn}
            onPress={() => onCallBack(isVideo ? 'VIDEO' : 'VOICE')}
            activeOpacity={0.7}
          >
            <Text style={styles.callBackText}>Call Back</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    marginVertical: 10,
    paddingHorizontal: 16,
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  bubbleStandard: {
    borderColor: '#ccfbf1',
    backgroundColor: '#f0fdfa',
  },
  bubbleMissed: {
    borderColor: '#fee2e2',
    backgroundColor: '#fef2f2',
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  iconBoxStandard: {
    backgroundColor: '#ccfbf1',
  },
  iconBoxMissed: {
    backgroundColor: '#fee2e2',
  },
  iconEmoji: {
    fontSize: 18,
  },
  textContainer: {
    flexShrink: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  titleMissed: {
    color: RED,
  },
  timeSubtext: {
    fontSize: 11,
    color: SLATE,
    marginTop: 2,
  },
  callBackBtn: {
    backgroundColor: TEAL,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  callBackText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
});
