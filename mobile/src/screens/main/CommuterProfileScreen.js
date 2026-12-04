import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Image, ActivityIndicator, Alert,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { getCommuterProfile, reportUser } from '../../services/profileService';
import client from '../../api/client';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

const REPORT_CATEGORIES = ['Harassment', 'Fake profile', 'Unsafe behavior', 'Inappropriate content', 'Spam', 'Other'];

export default function CommuterProfileScreen({ navigation, route }) {
  const { commuterUserId, connectionId, journeySessionId } = route.params || {};
  const { user } = useAuthStore();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!commuterUserId || !user?.id) return;
    (async () => {
      try {
        const data = await getCommuterProfile(user.id, commuterUserId);
        setProfile(data);
      } catch (err) {
        console.warn('[CommuterProfile] load error:', err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [commuterUserId, user?.id]);

  const handleBlock = () => {
    Alert.alert(
      'Block Commuter',
      `Block ${profile?.anonymousHandle || 'this commuter'}? They will no longer match with you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await client.post('/profile/safety/block', { userId: commuterUserId });
              Alert.alert('Blocked', 'Commuter has been blocked.', [
                { text: 'OK', onPress: () => navigation.goBack() },
              ]);
            } catch (err) {
              Alert.alert('Error', 'Could not block user. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleReport = () => {
    Alert.alert(
      'Report Commuter',
      'What is the reason for this report?',
      [
        ...REPORT_CATEGORIES.map((cat) => ({
          text: cat,
          onPress: async () => {
            setReporting(true);
            try {
              await reportUser(user.id, {
                reportedUserId: commuterUserId,
                category: cat,
                journeySessionId: journeySessionId || null,
                connectionId: connectionId || null,
              });
              Alert.alert('Report Submitted', 'Thank you. Our team will review this report. The commuter cannot see your report.', [
                { text: 'OK', onPress: () => navigation.goBack() },
              ]);
            } catch (err) {
              Alert.alert('Error', 'Could not submit report. Please try again.');
            } finally {
              setReporting(false);
            }
          },
        })),
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={TEAL} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Commuter</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.errorWrap}>
          <Text style={styles.errorText}>Profile not available</Text>
        </View>
      </SafeAreaView>
    );
  }

  const initial = (profile.anonymousHandle || 'M').charAt(0).toUpperCase();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Commuter Profile</Text>
        <TouchableOpacity onPress={() => navigation.navigate('SafetyCenter')} accessibilityLabel="Open Safety Center">
          <Text style={styles.shieldIcon}>🛡️</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.hero}>
          {profile.profilePhotoUrl ? (
            <Image source={{ uri: profile.profilePhotoUrl }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitial}>{initial}</Text>
            </View>
          )}
          <Text style={styles.handleText}>{profile.anonymousHandle}</Text>
          {profile.age && (
            <Text style={styles.subInfo}>
              {profile.age} yrs{profile.gender && profile.gender !== 'Prefer not to say' ? ` · ${profile.gender}` : ''}
            </Text>
          )}
          {profile.bio && <Text style={styles.bioText}>{profile.bio}</Text>}
        </View>

        {/* Trust Badges */}
        {profile.badges && profile.badges.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>TRUST INDICATORS</Text>
            <View style={styles.badgesWrap}>
              {profile.badges.map((badge, i) => (
                <View key={i} style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{profile.journeyCount || 0}</Text>
            <Text style={styles.statLabel}>Journeys</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{profile.trustScore || 100}</Text>
            <Text style={styles.statLabel}>Trust Score</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>
              {profile.memberSince ? new Date(profile.memberSince).getFullYear() : '—'}
            </Text>
            <Text style={styles.statLabel}>Member Since</Text>
          </View>
        </View>

        {/* Privacy Notice */}
        <View style={styles.privacyCard}>
          <Text style={styles.privacyIcon}>🔒</Text>
          <Text style={styles.privacyText}>
            Phone, email, and exact location are never shared. Metro Buddy only shows commuter indicators.
          </Text>
        </View>

        {/* Quick Actions */}
        <View style={styles.actions}>
          {connectionId && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Chat', { connectionId })}
              accessibilityLabel="Open chat"
            >
              <Text style={styles.actionBtnIcon}>💬</Text>
              <Text style={styles.actionBtnText}>Chat</Text>
            </TouchableOpacity>
          )}
          {journeySessionId && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('JourneyMode', { journeySessionId })}
              accessibilityLabel="Open Journey Mode"
            >
              <Text style={styles.actionBtnIcon}>🚇</Text>
              <Text style={styles.actionBtnText}>Journey</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Safety Actions */}
        <View style={styles.safetyActions}>
          <TouchableOpacity
            style={styles.safetyBtn}
            onPress={handleBlock}
            accessibilityLabel="Block this commuter"
          >
            <Text style={styles.safetyBtnText}>🚫 Block Commuter</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.safetyBtn, styles.reportBtn]}
            onPress={handleReport}
            disabled={reporting}
            accessibilityLabel="Report this commuter"
          >
            {reporting
              ? <ActivityIndicator size="small" color="#e11d48" />
              : <Text style={[styles.safetyBtnText, styles.reportBtnText]}>🚨 Report</Text>
            }
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, backgroundColor: BEIGE,
  },
  backBtn: { padding: 4 },
  backIcon: { fontSize: 22, color: TEAL, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },
  shieldIcon: { fontSize: 22 },
  scroll: { paddingBottom: 40 },

  hero: { alignItems: 'center', paddingTop: 20, paddingBottom: 16, paddingHorizontal: 20 },
  avatarImage: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: TEAL, marginBottom: 12 },
  avatarFallback: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: TEAL,
    justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#fff', marginBottom: 12,
  },
  avatarInitial: { color: '#fff', fontSize: 36, fontWeight: '900' },
  handleText: { fontSize: 24, fontWeight: '900', color: DARK, marginBottom: 4 },
  subInfo: { fontSize: 14, color: '#64748b', fontWeight: '600', marginBottom: 6 },
  bioText: { fontSize: 14, color: '#475569', textAlign: 'center', lineHeight: 20, maxWidth: 280 },

  section: { paddingHorizontal: 20, marginBottom: 12 },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 },
  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { backgroundColor: '#f0fdfa', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#99f6e4' },
  badgeText: { fontSize: 12, fontWeight: '700', color: '#0d9488' },

  statsRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 16 },
  statCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  statNum: { fontSize: 20, fontWeight: '900', color: DARK, marginBottom: 2 },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 },

  privacyCard: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff',
    borderRadius: 14, padding: 14, marginHorizontal: 20, gap: 10, marginBottom: 20,
  },
  privacyIcon: { fontSize: 18 },
  privacyText: { flex: 1, fontSize: 12, color: '#64748b', lineHeight: 18, fontWeight: '500' },

  actions: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 16 },
  actionBtn: {
    flex: 1, backgroundColor: TEAL, borderRadius: 14, paddingVertical: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  actionBtnIcon: { fontSize: 18 },
  actionBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },

  safetyActions: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 20 },
  safetyBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5,
    borderColor: '#e2e8f0', alignItems: 'center', backgroundColor: '#fff',
  },
  reportBtn: { borderColor: '#fda4af' },
  safetyBtnText: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  reportBtnText: { color: '#e11d48' },

  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { fontSize: 16, color: '#94a3b8', fontWeight: '600' },
});
