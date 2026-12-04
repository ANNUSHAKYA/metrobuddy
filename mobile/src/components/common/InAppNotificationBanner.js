/**
 * Metro Buddy — In-App Notification Banner
 * Sliding top banner displayed when a real-time notification arrives while user is in the app.
 * Auto-dismisses in 4 seconds; tapping it deep-links to the referenced screen.
 */

import React, { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Platform,
} from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';

export default function InAppNotificationBanner({ notification, onDismiss, onPress }) {
  const translateY = useRef(new Animated.Value(-100)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (notification) {
      Animated.parallel([
        Animated.timing(translateY, { toValue: 0, duration: 280, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]).start();

      const timer = setTimeout(() => {
        handleDismiss();
      }, 4500);

      return () => clearTimeout(timer);
    }
  }, [notification]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(translateY, { toValue: -100, duration: 220, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => {
      if (onDismiss) onDismiss();
    });
  };

  if (!notification) return null;

  const getEmoji = (type) => {
    switch (type) {
      case 'message':
      case 'media':
        return '💬';
      case 'connection_request':
        return '👋';
      case 'connection_accepted':
        return '🎉';
      case 'match':
        return '🚇';
      case 'meeting_confirmed':
      case 'meeting_arrived':
        return '📍';
      case 'journey_started':
      case 'journey_completed':
        return '🚆';
      case 'safety_block':
        return '🛡️';
      default:
        return '🔔';
    }
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => {
          handleDismiss();
          if (onPress) onPress(notification);
        }}
      >
        <View style={styles.iconCircle}>
          <Text style={styles.iconEmoji}>{getEmoji(notification.type)}</Text>
        </View>

        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>
            {notification.title || 'Metro Buddy Alert'}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>

        <TouchableOpacity onPress={handleDismiss} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 20,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    borderLeftWidth: 4,
    borderLeftColor: TEAL,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,128,128,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: { fontSize: 20 },
  textCol: { flex: 1 },
  title: { fontSize: 14, fontWeight: '800', color: DARK, marginBottom: 2 },
  body: { fontSize: 13, color: '#64748b', lineHeight: 17 },
  closeBtn: { padding: 4 },
  closeText: { fontSize: 14, color: '#94a3b8', fontWeight: 'bold' },
});
