import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, Alert,
  useWindowDimensions, RefreshControl,
} from 'react-native';
import matchingService from '../../services/matchingService';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function RequestsScreen({ navigation }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [respondingId, setRespondingId] = useState(null);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const fetchRequests = useCallback(async () => {
    try {
      const data = await matchingService.getIncomingRequests();
      setRequests(data);
    } catch (err) {
      console.warn('Error fetching requests:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();

    // Subscribe to realtime incoming requests
    const unsubscribe = matchingService.subscribeToRealtimeEvents((eventType, payload) => {
      if (eventType === 'new_request') {
        console.log('⚡ [Realtime] New connection request arrived:', payload);
        fetchRequests();
      }
    });

    return () => unsubscribe();
  }, [fetchRequests]);

  const handleRespond = async (request, action) => {
    setRespondingId(request.id);
    try {
      const result = await matchingService.respondToRequest(request.id, action);

      if (action === 'accept') {
        // Navigate to Mutual Match screen!
        navigation.navigate('MutualMatch', {
          connectionId: result.connection?.id || request.id,
          conversationId: result.conversationId || result.connection?.id,
          buddyName: request.senderName || request.senderHandle,
          departureStation: request.departureStation,
          destinationStation: request.destinationStation,
        });
      } else {
        // Remove declined request
        setRequests((prev) => prev.filter((r) => r.id !== request.id));
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to respond to request');
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Connection Requests</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchRequests(); }} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>

          <Text style={styles.subtitle}>
            Commuters who want to join your Delhi Metro commute.
          </Text>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={TEAL} />
              <Text style={styles.loadingText}>Checking requests...</Text>
            </View>
          ) : requests.length > 0 ? (
            requests.map((req) => (
              <View key={req.id} style={styles.requestCard}>
                {/* User details */}
                <View style={styles.cardHeader}>
                  <View style={styles.avatarBox}>
                    <Text style={styles.avatarEmoji}>{req.senderAvatar || '🧑‍💻'}</Text>
                  </View>
                  <View style={styles.headerInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName}>{req.senderName || req.senderHandle}</Text>
                      <View style={styles.trustBadge}>
                        <Text style={styles.trustText}>{req.senderTier || '🥇 Verified'}</Text>
                      </View>
                    </View>
                    <Text style={styles.subInfo}>Trust Score: {req.senderTrustScore || 100}/100</Text>
                  </View>
                </View>

                {/* Route box */}
                <View style={styles.routeBox}>
                  <Text style={styles.routeLabel}>PROPOSED ROUTE</Text>
                  <View style={styles.routeRow}>
                    <Text style={styles.stationText}>{req.departureStation}</Text>
                    <Text style={styles.arrowText}>→</Text>
                    <Text style={styles.stationText}>{req.destinationStation}</Text>
                  </View>
                  <Text style={styles.timeText}>🕒 {req.approxDepartureTime}</Text>
                </View>

                {/* Action buttons */}
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.declineBtn, respondingId === req.id && styles.disabledBtn]}
                    onPress={() => handleRespond(req, 'reject')}
                    disabled={respondingId === req.id}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.declineBtnText}>Decline</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.acceptBtn, respondingId === req.id && styles.disabledBtn]}
                    onPress={() => handleRespond(req, 'accept')}
                    disabled={respondingId === req.id}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.acceptBtnText}>
                      {respondingId === req.id ? 'Connecting...' : 'Accept Request'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>📬</Text>
              <Text style={styles.emptyTitle}>No pending requests</Text>
              <Text style={styles.emptySubtitle}>
                When commuters travelling your route send connection requests, they'll show up here in real time.
              </Text>
              <TouchableOpacity
                style={styles.findBuddiesBtn}
                onPress={() => navigation.navigate('JourneyCreation')}
              >
                <Text style={styles.findBuddiesBtnText}>Find Metro Buddies</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={{ height: 32 }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: { fontSize: 20, fontWeight: '700', color: DARK },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },
  scroll: { paddingBottom: 24 },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 18 },

  loadingBox: { paddingVertical: 48, alignItems: 'center' },
  loadingText: { marginTop: 12, fontSize: 14, color: '#64748b', fontWeight: '600' },

  requestCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  avatarBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarEmoji: { fontSize: 24 },
  headerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userName: { fontSize: 17, fontWeight: '900', color: DARK },
  trustBadge: {
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  trustText: { fontSize: 11, fontWeight: '800', color: '#15803d' },
  subInfo: { fontSize: 12, color: '#64748b', marginTop: 2 },

  routeBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  routeLabel: { fontSize: 10, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.5, marginBottom: 4 },
  routeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  stationText: { fontSize: 14, fontWeight: '800', color: '#334155' },
  arrowText: { fontSize: 14, fontWeight: '800', color: TEAL, marginHorizontal: 6 },
  timeText: { fontSize: 12, color: '#64748b', fontWeight: '500' },

  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  declineBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  declineBtnText: { fontSize: 14, fontWeight: '700', color: '#64748b' },
  acceptBtn: {
    flex: 1,
    backgroundColor: TEAL,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  acceptBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  disabledBtn: { opacity: 0.5 },

  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginTop: 10,
  },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: DARK, marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 18, marginBottom: 20 },
  findBuddiesBtn: {
    backgroundColor: TEAL,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  findBuddiesBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
