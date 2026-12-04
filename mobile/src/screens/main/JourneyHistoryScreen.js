import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { getMyJourneyHistory } from '../../services/profileService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

function JourneyCard({ item }) {
  const isCompleted = item.status === 'journey_completed';
  const date = item.journeyDate
    ? new Date(item.journeyDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.statusDot, { backgroundColor: isCompleted ? '#10b981' : '#94a3b8' }]} />
        <Text style={[styles.statusText, { color: isCompleted ? '#10b981' : '#94a3b8' }]}>
          {isCompleted ? 'Completed' : 'Cancelled'}
        </Text>
        <Text style={styles.dateText}>{date}</Text>
      </View>

      <View style={styles.routeRow}>
        <View style={styles.stationWrap}>
          <Text style={styles.stationLabel}>FROM</Text>
          <Text style={styles.stationName} numberOfLines={1}>{item.departureStation || '—'}</Text>
        </View>
        <Text style={styles.arrowText}>→</Text>
        <View style={styles.stationWrap}>
          <Text style={styles.stationLabel}>TO</Text>
          <Text style={styles.stationName} numberOfLines={1}>{item.destinationStation || '—'}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.buddyText}>with {item.buddyHandle || 'Metro Buddy'}</Text>
        {isCompleted && item.travelTimeMinutes > 0 && (
          <Text style={styles.durationText}>⏱ {item.travelTimeMinutes} min</Text>
        )}
      </View>
    </View>
  );
}

export default function JourneyHistoryScreen({ navigation }) {
  const { user } = useAuthStore();
  const [journeys, setJourneys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await getMyJourneyHistory(user.id);
      setJourneys(data.journeys || []);
    } catch (err) {
      console.warn('[JourneyHistory] load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);
  const onRefresh = () => { setRefreshing(true); load(); };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Journey History</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={TEAL} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={journeys}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <JourneyCard item={item} />}
          contentContainerStyle={journeys.length === 0 ? styles.emptyContainer : { padding: 16, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TEAL} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🚇</Text>
              <Text style={styles.emptyTitle}>No completed journeys yet</Text>
              <Text style={styles.emptySubtitle}>Your completed journeys will appear here — privately visible only to you.</Text>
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

  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  statusText: { fontSize: 12, fontWeight: '700', flex: 1 },
  dateText: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },

  routeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  stationWrap: { flex: 1 },
  stationLabel: { fontSize: 10, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 3 },
  stationName: { fontSize: 14, fontWeight: '800', color: DARK },
  arrowText: { fontSize: 18, color: '#94a3b8', marginHorizontal: 8 },

  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buddyText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  durationText: { fontSize: 12, color: '#10b981', fontWeight: '700' },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: DARK, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 20, fontWeight: '500' },
});
