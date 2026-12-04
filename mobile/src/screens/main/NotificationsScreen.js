/**
 * Metro Buddy — In-App Notification Center
 * Grouped into "Today" and "Earlier", supports Mark All As Read,
 * visual unread indicators, and safe deep-linking with fallback handling.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, RefreshControl,
  Alert,
} from 'react-native';
import notificationService from '../../services/notificationService';
import { useAuthStore } from '../../store/useAuthStore';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';

export default function NotificationsScreen({ navigation }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { unreadNotifCount } = useAuthStore();

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationService.getNotifications(50, 0);
      setNotifications(data.notifications || []);
    } catch (err) {
      console.warn('Error loading notifications:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    // Subscribe to incoming real-time notifications
    const unsubscribe = notificationService.subscribeToNotifications((newNotif) => {
      setNotifications((prev) => [newNotif, ...prev]);
    });

    return () => unsubscribe();
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      Alert.alert('Error', 'Could not mark notifications as read');
    }
  };

  const handleTapNotification = async (notif) => {
    // Mark as read in background
    if (!notif.isRead) {
      notificationService.markAsRead(notif.id).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
    }

    // Safe deep-link navigation
    const { type, referenceType, referenceId, metadata } = notif;

    try {
      if (type === 'message' || type === 'media') {
        navigation.navigate('Chat', {
          conversationId: referenceId,
          buddyHandle: metadata?.senderName || 'Metro Buddy',
        });
      } else if (type === 'connection_request') {
        navigation.navigate('Requests');
      } else if (type === 'connection_accepted') {
        navigation.navigate('Matches');
      } else if (type === 'match') {
        navigation.navigate('Matches');
      } else if (type === 'meeting_confirmed' || type === 'meeting_arrived' || type === 'journey_started') {
        navigation.navigate('JourneyMode', {
          sessionId: referenceId,
        });
      } else if (type === 'journey_completed') {
        navigation.navigate('JourneyHistory');
      } else if (type === 'safety_block') {
        navigation.navigate('BlockedUsers');
      }
    } catch (err) {
      Alert.alert('Notice', 'This item is no longer active or available.');
    }
  };

  const handleDelete = async (notifId) => {
    try {
      await notificationService.deleteNotification(notifId);
      setNotifications((prev) => prev.filter((n) => n.id !== notifId));
    } catch (err) {
      console.warn('Delete error:', err.message);
    }
  };

  // Group notifications into Today vs Earlier
  const isToday = (isoString) => {
    if (!isoString) return false;
    const date = new Date(isoString);
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const diffMin = Math.round((Date.now() - date.getTime()) / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin} min ago`;
    const diffHours = Math.round(diffMin / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const todayList = notifications.filter((n) => isToday(n.createdAt));
  const earlierList = notifications.filter((n) => !isToday(n.createdAt));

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

  const renderNotifItem = (item) => (
    <TouchableOpacity
      key={item.id}
      style={[styles.notifCard, !item.isRead && styles.notifCardUnread]}
      onPress={() => handleTapNotification(item)}
      activeOpacity={0.75}
    >
      <View style={styles.notifIconWrap}>
        <Text style={styles.notifEmoji}>{getEmoji(item.type)}</Text>
        {!item.isRead && <View style={styles.unreadDot} />}
      </View>

      <View style={styles.notifInfo}>
        <View style={styles.notifHeaderRow}>
          <Text style={[styles.notifTitle, !item.isRead && styles.notifTitleBold]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.notifTime}>{formatTime(item.createdAt)}</Text>
        </View>
        <Text style={styles.notifBody} numberOfLines={2}>
          {item.body}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        {notifications.some((n) => !n.isRead) ? (
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>Read All</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadNotifications();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={TEAL} />
            <Text style={styles.loadingText}>Loading notifications…</Text>
          </View>
        ) : notifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyEmoji}>🎉</Text>
            <Text style={styles.emptyTitle}>You're all caught up</Text>
            <Text style={styles.emptySub}>
              We'll notify you when someone matches your metro route, sends a connection request, or coordinates a journey.
            </Text>
          </View>
        ) : (
          <>
            {todayList.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionHeader}>TODAY</Text>
                {todayList.map(renderNotifItem)}
              </View>
            )}

            {earlierList.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionHeader}>EARLIER</Text>
                {earlierList.map(renderNotifItem)}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  backBtn: { padding: 4 },
  backIcon: { fontSize: 22, color: DARK },
  headerTitle: { fontSize: 18, fontWeight: '800', color: DARK },
  markAllBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  markAllText: { fontSize: 13, fontWeight: '700', color: TEAL },
  scroll: { padding: 16 },
  section: { marginBottom: 20 },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  notifCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  notifCardUnread: {
    backgroundColor: '#f0fdfa',
    borderColor: '#99f6e4',
  },
  notifIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifEmoji: { fontSize: 22 },
  unreadDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: TEAL,
    borderWidth: 2,
    borderColor: '#fff',
  },
  notifInfo: { flex: 1 },
  notifHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: { fontSize: 14, fontWeight: '700', color: DARK, flex: 1, marginRight: 8 },
  notifTitleBold: { color: TEAL, fontWeight: '800' },
  notifTime: { fontSize: 11, color: '#94a3b8', fontWeight: '500' },
  notifBody: { fontSize: 13, color: '#64748b', lineHeight: 18 },
  loadingBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  loadingText: { marginTop: 12, fontSize: 14, color: '#64748b' },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 32,
  },
  emptyEmoji: { fontSize: 56, marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: DARK, marginBottom: 8 },
  emptySub: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 22 },
});
