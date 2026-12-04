import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, RefreshControl, Alert,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { getBlockedUsers, unblockUser } from '../../services/profileService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

export default function BlockedUsersScreen({ navigation }) {
  const { user } = useAuthStore();
  const [blocked, setBlocked] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unblocking, setUnblocking] = useState(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await getBlockedUsers(user.id);
      setBlocked(data.blocked || []);
    } catch (err) {
      console.warn('[BlockedUsers] load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);
  const onRefresh = () => { setRefreshing(true); load(); };

  const handleUnblock = (blockedUser) => {
    Alert.alert(
      'Unblock Commuter',
      `Unblock ${blockedUser.anonymousHandle}? They may match with you again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: async () => {
            setUnblocking(blockedUser.id);
            try {
              await unblockUser(user.id, blockedUser.id);
              setBlocked((prev) => prev.filter((u) => u.id !== blockedUser.id));
            } catch (err) {
              Alert.alert('Error', 'Could not unblock user. Please try again.');
            } finally {
              setUnblocking(null);
            }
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
        <Text style={styles.headerTitle}>Blocked Commuters</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={TEAL} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={blocked}
          keyExtractor={(item) => item.id}
          contentContainerStyle={blocked.length === 0 ? styles.emptyContainer : { padding: 16, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TEAL} />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(item.anonymousHandle || 'B').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.info}>
                <Text style={styles.name}>{item.anonymousHandle || 'Blocked Commuter'}</Text>
                {item.blockedAt && (
                  <Text style={styles.date}>
                    Blocked {new Date(item.blockedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.unblockBtn}
                onPress={() => handleUnblock(item)}
                disabled={unblocking === item.id}
                accessibilityLabel={`Unblock ${item.anonymousHandle}`}
              >
                {unblocking === item.id
                  ? <ActivityIndicator size="small" color={TEAL} />
                  : <Text style={styles.unblockText}>Unblock</Text>
                }
              </TouchableOpacity>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>✅</Text>
              <Text style={styles.emptyTitle}>You haven't blocked anyone</Text>
              <Text style={styles.emptySubtitle}>
                Commuters you block will appear here. Blocked users cannot match with you.
              </Text>
            </View>
          }
        />
      )}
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

  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 14, padding: 14, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#f1f5f9',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: '#64748b' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: DARK, marginBottom: 2 },
  date: { fontSize: 12, color: '#94a3b8', fontWeight: '500' },
  unblockBtn: {
    backgroundColor: '#f0fdfa', borderRadius: 20, paddingHorizontal: 14,
    paddingVertical: 8, borderWidth: 1.5, borderColor: TEAL, minWidth: 80, alignItems: 'center',
  },
  unblockText: { color: TEAL, fontWeight: '800', fontSize: 13 },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: DARK, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 20, fontWeight: '500' },
});
