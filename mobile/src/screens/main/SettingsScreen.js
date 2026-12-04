import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Alert, ActivityIndicator,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { deactivateAccount, deleteAccount } from '../../services/profileService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

export default function SettingsScreen({ navigation }) {
  const { user, logout } = useAuthStore();
  const [deactivating, setDeactivating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDeactivate = () => {
    Alert.alert(
      'Deactivate Account',
      'Your account will be hidden from matching and searches. You can reactivate by logging in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            setDeactivating(true);
            try {
              await deactivateAccount(user.id);
              Alert.alert('Account Deactivated', 'Your account is now deactivated. Log in anytime to reactivate.', [
                { text: 'OK', onPress: () => logout() },
              ]);
            } catch (err) {
              Alert.alert('Error', 'Could not deactivate account. Please try again.');
            } finally {
              setDeactivating(false);
            }
          },
        },
      ]
    );
  };

  const handleDelete = () => {
    Alert.alert(
      '⚠️ Delete Account Permanently',
      'Deleting your account is permanent. All your profile data will be removed. Conversation history and safety records may be retained per our policy.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'I Understand, Delete',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final Confirmation',
              'This cannot be undone. Are you absolutely sure?',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Forever',
                  style: 'destructive',
                  onPress: async () => {
                    setDeleting(true);
                    try {
                      await deleteAccount(user.id);
                      Alert.alert('Account Deleted', 'Your account has been permanently deleted.', [
                        { text: 'OK', onPress: () => logout() },
                      ]);
                    } catch (err) {
                      Alert.alert('Error', err.response?.data?.error || 'Could not delete account. Please contact support.');
                    } finally {
                      setDeleting(false);
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        <Text style={styles.sectionLabel}>SAFETY</Text>
        <View style={styles.menu}>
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
        </View>

        <Text style={styles.sectionLabel}>PREFERENCES</Text>
        <View style={styles.menu}>
          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('NotificationPreferences')} accessibilityLabel="Open notification preferences">
            <Text style={styles.menuIcon}>🔔</Text>
            <Text style={styles.menuLabel}>Notifications</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>BETA & SUPPORT</Text>
        <View style={styles.menu}>
          <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('BetaFeedback')} accessibilityLabel="Open Beta Feedback">
            <Text style={styles.menuIcon}>💬</Text>
            <Text style={styles.menuLabel}>Beta Feedback & Bug Report</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.menu}>
          <TouchableOpacity style={styles.menuItem} onPress={logout} accessibilityLabel="Log out">
            <Text style={styles.menuIcon}>⏻</Text>
            <Text style={styles.menuLabel}>Log Out</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>DANGER ZONE</Text>
        <View style={styles.dangerCard}>
          <TouchableOpacity
            style={styles.dangerItem}
            onPress={handleDeactivate}
            disabled={deactivating}
            accessibilityLabel="Deactivate account"
          >
            {deactivating
              ? <ActivityIndicator size="small" color="#f59e0b" />
              : <>
                  <Text style={styles.dangerIcon}>💤</Text>
                  <View style={styles.dangerInfo}>
                    <Text style={styles.dangerLabel}>Deactivate Account</Text>
                    <Text style={styles.dangerSub}>Hidden from matching. Reversible by logging in.</Text>
                  </View>
                </>
            }
          </TouchableOpacity>

          <View style={styles.menuDivider} />

          <TouchableOpacity
            style={styles.dangerItem}
            onPress={handleDelete}
            disabled={deleting}
            accessibilityLabel="Delete account permanently"
          >
            {deleting
              ? <ActivityIndicator size="small" color="#e11d48" />
              : <>
                  <Text style={styles.dangerIcon}>🗑️</Text>
                  <View style={styles.dangerInfo}>
                    <Text style={[styles.dangerLabel, { color: '#e11d48' }]}>Delete Account</Text>
                    <Text style={styles.dangerSub}>Permanent. Cannot be undone.</Text>
                  </View>
                </>
            }
          </TouchableOpacity>
        </View>

        <View style={styles.appInfo}>
          <Text style={styles.appInfoText}>Metro Buddy · Version 0.1.0 Closed Beta</Text>
          <Text style={styles.appInfoText}>Your commuting companion — private, verified, and safe.</Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  backIcon: { fontSize: 22, color: TEAL, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 4 },

  sectionLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, marginTop: 16, marginLeft: 4 },
  menu: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 },
  menuIcon: { fontSize: 18, marginRight: 12 },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: DARK },
  menuChevron: { fontSize: 20, color: '#94a3b8', fontWeight: '700' },
  menuDivider: { height: 1, backgroundColor: '#f1f5f9', marginLeft: 48 },

  dangerCard: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#fda4af', marginBottom: 24 },
  dangerItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16, minHeight: 70 },
  dangerIcon: { fontSize: 20, marginRight: 12 },
  dangerInfo: { flex: 1 },
  dangerLabel: { fontSize: 15, fontWeight: '700', color: '#f59e0b', marginBottom: 2 },
  dangerSub: { fontSize: 12, color: '#94a3b8', fontWeight: '500' },

  appInfo: { alignItems: 'center', gap: 4 },
  appInfoText: { fontSize: 12, color: '#94a3b8', fontWeight: '500' },
});
