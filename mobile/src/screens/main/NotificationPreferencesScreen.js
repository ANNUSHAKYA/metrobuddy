/**
 * Metro Buddy — Notification Preferences Screen
 * Allows toggling notification categories (Connection requests, Matches, Messages, Journey updates)
 * Safety & account security alerts remain permanently enabled.
 */

import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Switch, ActivityIndicator, Alert,
} from 'react-native';
import notificationService from '../../services/notificationService';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';

export default function NotificationPreferencesScreen({ navigation }) {
  const [preferences, setPreferences] = useState({
    connection_requests: true,
    matches: true,
    messages: true,
    journey_updates: true,
    safety: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function loadPrefs() {
      try {
        const prefs = await notificationService.getPreferences();
        setPreferences((prev) => ({ ...prev, ...prefs, safety: true }));
      } catch (err) {
        console.warn('Failed to load preferences:', err.message);
      } finally {
        setLoading(false);
      }
    }
    loadPrefs();
  }, []);

  const handleToggle = async (key) => {
    if (key === 'safety') {
      Alert.alert('Security Requirement', 'Safety and security notifications cannot be disabled to protect your account.');
      return;
    }

    const updated = { ...preferences, [key]: !preferences[key] };
    setPreferences(updated);

    try {
      setSaving(true);
      await notificationService.updatePreferences(updated);
    } catch (err) {
      // Revert on error
      setPreferences(preferences);
      Alert.alert('Error', 'Could not save notification preferences');
    } finally {
      setSaving(false);
    }
  };

  const PREF_ITEMS = [
    {
      key: 'connection_requests',
      icon: '👋',
      title: 'Connection Requests',
      description: 'Receive alerts when someone sends or accepts a connection request.',
      locked: false,
    },
    {
      key: 'matches',
      icon: '🚇',
      title: 'Potential Matches',
      description: 'Get notified when commuters traveling your metro route are discovered.',
      locked: false,
    },
    {
      key: 'messages',
      icon: '💬',
      title: 'Messages & Media',
      description: 'Notify when you receive text messages, voice notes, or photos.',
      locked: false,
    },
    {
      key: 'journey_updates',
      icon: '📍',
      title: 'Journey & Meeting Updates',
      description: 'Meeting point confirmations, arrival alerts, and journey start notices.',
      locked: false,
    },
    {
      key: 'safety',
      icon: '🛡️',
      title: 'Safety & Security Alerts',
      description: 'Safety warnings, blocked user confirmations, and emergency notifications.',
      locked: true,
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notification Settings</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionHeader}>COMMUNICATION PREFERENCES</Text>
        <Text style={styles.subtext}>
          Choose the types of alerts you want to receive on your device. Changes are saved automatically.
        </Text>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={TEAL} />
            <Text style={styles.loadingText}>Loading settings…</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {PREF_ITEMS.map((item, idx) => (
              <View key={item.key}>
                <View style={styles.row}>
                  <View style={styles.iconBox}>
                    <Text style={styles.icon}>{item.icon}</Text>
                  </View>
                  <View style={styles.infoCol}>
                    <View style={styles.titleRow}>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      {item.locked && <Text style={styles.lockedBadge}>Always On</Text>}
                    </View>
                    <Text style={styles.itemDesc}>{item.description}</Text>
                  </View>
                  <Switch
                    value={preferences[item.key] !== false}
                    onValueChange={() => handleToggle(item.key)}
                    disabled={item.locked || saving}
                    trackColor={{ false: '#cbd5e1', true: TEAL }}
                    thumbColor="#fff"
                  />
                </View>
                {idx < PREF_ITEMS.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        )}

        <View style={styles.privacyNote}>
          <Text style={styles.privacyIcon}>🔒</Text>
          <Text style={styles.privacyText}>
            For your privacy, Metro Buddy never includes private message contents or personal phone/email in push notifications.
          </Text>
        </View>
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
  scroll: { padding: 20 },
  sectionHeader: { fontSize: 12, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, marginBottom: 6 },
  subtext: { fontSize: 13, color: '#64748b', lineHeight: 19, marginBottom: 20 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    gap: 14,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 20 },
  infoCol: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: DARK },
  lockedBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: TEAL,
    backgroundColor: 'rgba(0,128,128,0.1)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itemDesc: { fontSize: 12, color: '#64748b', lineHeight: 17 },
  divider: { height: 1, backgroundColor: '#f1f5f9' },
  loadingBox: { paddingVertical: 40, alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748b' },
  privacyNote: {
    marginTop: 24,
    backgroundColor: '#f0fdfa',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#99f6e4',
  },
  privacyIcon: { fontSize: 18 },
  privacyText: { fontSize: 12, color: '#0f766e', flex: 1, lineHeight: 17 },
});
