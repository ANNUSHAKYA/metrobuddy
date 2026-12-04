import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Image, RefreshControl, ActivityIndicator,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { getMyProfile } from '../../services/profileService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

export default function ProfileScreen({ navigation }) {
  const { user, logout } = useAuthStore();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await getMyProfile(user.id);
      setProfile(data);
    } catch (err) {
      console.warn('[ProfileScreen] load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const handleRefresh = () => { setRefreshing(true); loadProfile(); };

  const p = profile || {};
  const handle = p.anonymousHandle || user?.anonymousHandle || 'Metro Commuter';
  const initial = handle.charAt(0).toUpperCase();

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={TEAL} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Profile</Text>
        <TouchableOpacity onPress={() => navigation.navigate('EditProfile')} style={styles.editBtn} accessibilityLabel="Edit profile">
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={TEAL} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar + Identity */}
        <View style={styles.profileHero}>
          <View style={styles.avatarWrap}>
            {p.profilePhotoUrl ? (
              <Image source={{ uri: p.profilePhotoUrl }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitial}>{initial}</Text>
              </View>
            )}
          </View>
          <Text style={styles.handleText}>{handle}</Text>
          {p.age && <Text style={styles.subInfo}>{p.age} yrs{p.gender && p.gender !== 'Prefer not to say' ? ` · ${p.gender}` : ''}</Text>}
          {p.bio ? (
            <Text style={styles.bioText}>{p.bio}</Text>
          ) : (
            <TouchableOpacity onPress={() => navigation.navigate('EditProfile')}>
              <Text style={styles.addBioHint}>+ Add a short bio</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Trust Badges */}
        {p.badges && p.badges.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>TRUST & VERIFICATION</Text>
            <View style={styles.badgesWrap}>
              {p.badges.map((badge, i) => (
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
            <Text style={styles.statNum}>{p.journeyCount || 0}</Text>
            <Text style={styles.statLabel}>Journeys</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{p.trustScore || 100}</Text>
            <Text style={styles.statLabel}>Trust Score</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>
              {p.memberSince ? new Date(p.memberSince).getFullYear() : '—'}
            </Text>
            <Text style={styles.statLabel}>Member Since</Text>
          </View>
        </View>

        {/* Menu */}
        <View style={styles.menu}>
          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('JourneyHistory')} accessibilityLabel="View journey history">
            <Text style={styles.menuIcon}>🚇</Text>
            <Text style={styles.menuLabel}>Journey History</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />

          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('SafetyCenter')} accessibilityLabel="Open Safety Center">
            <Text style={styles.menuIcon}>🛡️</Text>
            <Text style={styles.menuLabel}>Safety Center</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />

          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('BlockedUsers')} accessibilityLabel="View blocked users">
            <Text style={styles.menuIcon}>🚫</Text>
            <Text style={styles.menuLabel}>Blocked Commuters</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />

          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Settings')} accessibilityLabel="Open settings">
            <Text style={styles.menuIcon}>⚙️</Text>
            <Text style={styles.menuLabel}>Settings</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={logout} accessibilityLabel="Log out of Metro Buddy">
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.memberNote}>
          Member since {p.memberSince ? new Date(p.memberSince).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '—'}
        </Text>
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
  editBtn: { backgroundColor: TEAL, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 },
  editBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  scroll: { paddingBottom: 40 },

  profileHero: { alignItems: 'center', paddingTop: 24, paddingBottom: 16, paddingHorizontal: 20 },
  avatarWrap: { marginBottom: 14 },
  avatarImage: { width: 100, height: 100, borderRadius: 50, borderWidth: 3, borderColor: TEAL },
  avatarFallback: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: TEAL,
    justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#fff',
  },
  avatarInitial: { color: '#fff', fontSize: 42, fontWeight: '900' },
  handleText: { fontSize: 26, fontWeight: '900', color: DARK, marginBottom: 4 },
  subInfo: { fontSize: 14, color: '#64748b', fontWeight: '600', marginBottom: 8 },
  bioText: { fontSize: 14, color: '#475569', textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  addBioHint: { fontSize: 14, color: TEAL, fontWeight: '700' },

  section: { paddingHorizontal: 20, marginBottom: 12 },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 },
  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { backgroundColor: '#f0fdfa', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#99f6e4' },
  badgeText: { fontSize: 12, fontWeight: '700', color: '#0d9488' },

  statsRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 24 },
  statCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  statNum: { fontSize: 22, fontWeight: '900', color: DARK, marginBottom: 2 },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 },

  menu: { marginHorizontal: 20, backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 20 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 },
  menuIcon: { fontSize: 18, marginRight: 12 },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: DARK },
  menuChevron: { fontSize: 20, color: '#94a3b8', fontWeight: '700' },
  menuDivider: { height: 1, backgroundColor: '#f1f5f9', marginLeft: 48 },

  logoutBtn: { marginHorizontal: 20, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5, borderColor: '#e11d48', alignItems: 'center', marginBottom: 16 },
  logoutText: { color: '#e11d48', fontWeight: '800', fontSize: 15 },
  memberNote: { textAlign: 'center', fontSize: 12, color: '#94a3b8', fontWeight: '600' },
});
