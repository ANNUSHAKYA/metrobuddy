import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, Alert, Modal,
  useWindowDimensions,
} from 'react-native';
import journeyModeService, { CANCELLATION_REASONS } from '../../services/journeyModeService';
import { useAuthStore } from '../../store/useAuthStore';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function JourneyDetailsScreen({ route, navigation }) {
  const { connectionId, sessionId: initialSessionId } = route.params || {};
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState(CANCELLATION_REASONS[0]);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const loadSession = useCallback(async () => {
    try {
      let data = null;
      if (initialSessionId) {
        data = await journeyModeService.getSession(initialSessionId);
      } else if (connectionId) {
        data = await journeyModeService.createSession(connectionId);
      }
      setSession(data);
    } catch (err) {
      console.warn('Error loading journey session:', err.message);
      Alert.alert('Error', 'Failed to load journey details.');
    } finally {
      setLoading(false);
    }
  }, [connectionId, initialSessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Real-time socket updates
  useEffect(() => {
    if (!session?.id) return;

    journeyModeService.joinSession(session.id);

    const unsubscribe = journeyModeService.subscribeToJourneyEvents(session.id, (data) => {
      if (data.session) {
        setSession(data.session);

        // Auto-navigate to Journey Mode if started
        if (data.session.status === 'journey_active') {
          navigation.replace('JourneyMode', { sessionId: data.session.id });
        }
      }
    });

    return () => {
      journeyModeService.leaveSession(session.id);
      unsubscribe();
    };
  }, [session?.id, navigation]);

  const handleMarkAtStation = async () => {
    if (!session?.id) return;
    setActionLoading(true);
    try {
      const updated = await journeyModeService.markAtStation(session.id);
      setSession(updated);
      Alert.alert('Arrival Confirmed', "You've marked yourself as arrived at the station.");
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to update arrival status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkReady = async () => {
    if (!session?.id) return;
    setActionLoading(true);
    try {
      const updated = await journeyModeService.markReady(session.id);
      setSession(updated);

      if (updated.status === 'journey_active') {
        navigation.replace('JourneyMode', { sessionId: updated.id });
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to mark ready');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartJourney = async () => {
    if (!session?.id) return;
    setActionLoading(true);
    try {
      const updated = await journeyModeService.startJourney(session.id);
      navigation.replace('JourneyMode', { sessionId: updated.id });
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to start journey');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!session?.id) return;
    setShowCancelModal(false);
    setActionLoading(true);
    try {
      await journeyModeService.cancelJourney(session.id, selectedCancelReason);
      Alert.alert('Journey Cancelled', 'Your journey has been cancelled.', [
        { text: 'OK', onPress: () => navigation.navigate('Matches') },
      ]);
    } catch (err) {
      Alert.alert('Error', 'Failed to cancel journey');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={TEAL} />
          <Text style={styles.loadingText}>Loading journey details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isUserA = session?.userAId === currentUserId;
  const myParticipant = session?.myParticipant;
  const buddyParticipant = session?.buddyParticipant;
  const buddy = session?.buddy;

  const isAtStation = myParticipant?.status === 'at_station';
  const isBuddyAtStation = buddyParticipant?.status === 'at_station';
  const isReady = myParticipant?.isReady;
  const isBuddyReady = buddyParticipant?.isReady;
  const bothReady = isReady && isBuddyReady;
  const isActive = session?.status === 'journey_active';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.iconBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Match Journey</Text>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() =>
            navigation.navigate('SafetyCenter', {
              buddyId: buddy?.id,
              buddyHandle: buddy?.handle,
              connectionId: session?.connectionId,
              sessionId: session?.id,
            })
          }
        >
          <Text style={styles.safetyIcon}>🛡️</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.mainWrapper, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* Buddy Card */}
          <View style={styles.card}>
            <View style={styles.buddyRow}>
              <View style={styles.avatarBox}>
                <Text style={styles.avatarText}>🧑‍🤝‍🧑</Text>
              </View>
              <View style={styles.buddyInfo}>
                <Text style={styles.buddyName}>{buddy?.handle || 'Metro Buddy'}</Text>
                <View style={styles.badgeRow}>
                  <View style={styles.tierBadge}>
                    <Text style={styles.tierBadgeText}>Verified Tier {buddy?.verificationTier || 1}</Text>
                  </View>
                  <Text style={styles.trustText}>⭐ {buddy?.trustScore || 100}% Trust</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Route Card */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>COMMUTE ROUTE</Text>
            <View style={styles.stationBlock}>
              <View style={styles.stationRow}>
                <View style={[styles.dot, { backgroundColor: TEAL }]} />
                <View>
                  <Text style={styles.stationSub}>DEPARTURE STATION</Text>
                  <Text style={styles.stationName}>{session?.departureStation}</Text>
                </View>
              </View>

              <View style={styles.routeConnector} />

              <View style={styles.stationRow}>
                <View style={[styles.dot, { backgroundColor: '#ef4444' }]} />
                <View>
                  <Text style={styles.stationSub}>DESTINATION STATION</Text>
                  <Text style={styles.stationName}>{session?.destinationStation}</Text>
                </View>
              </View>
            </View>

            <View style={styles.divider} />
            <View style={styles.routeMetaRow}>
              <Text style={styles.routeMetaText}>📅 Today</Text>
              <Text style={styles.routeMetaText}>⏱️ Approx. 35-45 mins</Text>
            </View>
          </View>

          {/* Meeting Coordination Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardLabel}>MEETING POINT & TIME</Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('MeetingCoordination', { sessionId: session?.id })
                }
              >
                <Text style={styles.cardActionText}>
                  {session?.meetingPoint ? 'Change' : '+ Select'}
                </Text>
              </TouchableOpacity>
            </View>

            {session?.meetingPoint ? (
              <View style={styles.meetingPointBox}>
                <Text style={styles.meetingPointText}>📍 {session.meetingPoint}</Text>
                <View style={styles.confirmStatusRow}>
                  <Text style={styles.confirmBadge}>
                    You: {session.myMeetingPointConfirmed ? '✓ Confirmed' : '⏳ Pending'}
                  </Text>
                  <Text style={styles.confirmBadge}>
                    {buddy?.handle}: {session.buddyMeetingPointConfirmed ? '✓ Confirmed' : '⏳ Pending'}
                  </Text>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.emptyMeetingBtn}
                onPress={() =>
                  navigation.navigate('MeetingCoordination', { sessionId: session?.id })
                }
              >
                <Text style={styles.emptyMeetingText}>👉 Select where to meet inside the station</Text>
              </TouchableOpacity>
            )}

            {session?.meetingTime && (
              <View style={styles.meetingTimeRow}>
                <Text style={styles.meetingTimeLabel}>⏰ Planned Meetup:</Text>
                <Text style={styles.meetingTimeVal}>
                  {new Date(session.meetingTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            )}
          </View>

          {/* Station Arrival & Status */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>STATION ARRIVAL STATUS</Text>

            <View style={styles.arrivalBox}>
              <View style={styles.arrivalItem}>
                <Text style={styles.arrivalIcon}>{isAtStation ? '✅' : '🚶'}</Text>
                <View>
                  <Text style={styles.arrivalTitle}>You</Text>
                  <Text style={styles.arrivalSub}>
                    {isAtStation ? 'At the station' : 'Heading to station'}
                  </Text>
                </View>
              </View>

              <View style={styles.arrivalItem}>
                <Text style={styles.arrivalIcon}>{isBuddyAtStation ? '✅' : '🚶'}</Text>
                <View>
                  <Text style={styles.arrivalTitle}>{buddy?.handle}</Text>
                  <Text style={styles.arrivalSub}>
                    {isBuddyAtStation ? 'At the station' : 'Heading to station'}
                  </Text>
                </View>
              </View>
            </View>

            {!isAtStation && (
              <TouchableOpacity
                style={styles.atStationBtn}
                onPress={handleMarkAtStation}
                disabled={actionLoading}
              >
                <Text style={styles.atStationBtnText}>📍 I'm at the Station</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Readiness & Start */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>READY TO TRAVEL</Text>

            <View style={styles.readyStatusRow}>
              <View style={[styles.readyBadge, isReady && styles.readyBadgeActive]}>
                <Text style={[styles.readyBadgeText, isReady && styles.readyBadgeTextActive]}>
                  You: {isReady ? '✓ Ready' : 'Not ready'}
                </Text>
              </View>
              <View style={[styles.readyBadge, isBuddyReady && styles.readyBadgeActive]}>
                <Text style={[styles.readyBadgeText, isBuddyReady && styles.readyBadgeTextActive]}>
                  {buddy?.handle}: {isBuddyReady ? '✓ Ready' : 'Not ready'}
                </Text>
              </View>
            </View>

            {isActive ? (
              <TouchableOpacity
                style={styles.activeJourneyBanner}
                onPress={() => navigation.navigate('JourneyMode', { sessionId: session?.id })}
              >
                <Text style={styles.activeBannerTitle}>🚇 Journey is Active!</Text>
                <Text style={styles.activeBannerSub}>Tap to enter Journey Mode</Text>
              </TouchableOpacity>
            ) : bothReady ? (
              <TouchableOpacity
                style={styles.startBtn}
                onPress={handleStartJourney}
                disabled={actionLoading}
              >
                <Text style={styles.startBtnText}>🚇 Start Journey</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.readyBtn, isReady && styles.readyBtnActive]}
                onPress={handleMarkReady}
                disabled={actionLoading}
              >
                <Text style={styles.readyBtnText}>
                  {isReady ? '✓ You are Ready' : "I'm Ready to Start Journey"}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Action Links */}
          <View style={styles.bottomActions}>
            <TouchableOpacity
              style={styles.chatActionBtn}
              onPress={() =>
                navigation.navigate('Chat', {
                  conversationId: session?.conversationId,
                  connectionId: session?.connectionId,
                  buddyHandle: buddy?.handle,
                  departureStation: session?.departureStation,
                  destinationStation: session?.destinationStation,
                })
              }
            >
              <Text style={styles.chatActionText}>💬 Open Chat with {buddy?.handle}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelLinkBtn}
              onPress={() => setShowCancelModal(true)}
            >
              <Text style={styles.cancelLinkText}>Cancel Journey</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>

      {/* Cancel Journey Modal */}
      <Modal visible={showCancelModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.cancelModalCard}>
            <Text style={styles.cancelModalTitle}>Cancel Journey</Text>
            <Text style={styles.cancelModalSub}>
              Please select a reason for cancelling this planned journey with {buddy?.handle}:
            </Text>

            {CANCELLATION_REASONS.map((reason, idx) => (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.reasonOption,
                  selectedCancelReason === reason && styles.reasonOptionSelected,
                ]}
                onPress={() => setSelectedCancelReason(reason)}
              >
                <Text
                  style={[
                    styles.reasonText,
                    selectedCancelReason === reason && styles.reasonTextSelected,
                  ]}
                >
                  {reason}
                </Text>
              </TouchableOpacity>
            ))}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowCancelModal(false)}
              >
                <Text style={styles.modalCloseText}>Keep Journey</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalDestructiveBtn}
                onPress={handleConfirmCancel}
              >
                <Text style={styles.modalDestructiveText}>Confirm Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnText: { fontSize: 20, fontWeight: '700', color: DARK },
  safetyIcon: { fontSize: 18 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },

  scrollContent: { paddingVertical: 16, paddingHorizontal: 16 },
  mainWrapper: { alignSelf: 'center', gap: 14 },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 14, color: '#64748b' },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  cardLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8, marginBottom: 12 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardActionText: { fontSize: 13, fontWeight: '700', color: TEAL },

  buddyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 24 },
  buddyInfo: { flex: 1 },
  buddyName: { fontSize: 18, fontWeight: '800', color: DARK },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  tierBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  tierBadgeText: { color: '#059669', fontSize: 11, fontWeight: '700' },
  trustText: { fontSize: 11, color: '#64748b', fontWeight: '600' },

  stationBlock: { paddingLeft: 4 },
  stationRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  stationSub: { fontSize: 10, fontWeight: '700', color: '#94a3b8' },
  stationName: { fontSize: 15, fontWeight: '800', color: DARK, marginTop: 1 },
  routeConnector: { width: 2, height: 22, backgroundColor: '#cbd5e1', marginLeft: 5, marginVertical: 4 },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 12 },
  routeMetaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  routeMetaText: { fontSize: 12, color: '#64748b', fontWeight: '600' },

  meetingPointBox: {
    backgroundColor: LIGHT_TEAL,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ccfbf1',
  },
  meetingPointText: { fontSize: 15, fontWeight: '800', color: DARK, marginBottom: 6 },
  confirmStatusRow: { flexDirection: 'row', gap: 8 },
  confirmBadge: { fontSize: 12, fontWeight: '700', color: TEAL },
  emptyMeetingBtn: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  emptyMeetingText: { fontSize: 13, fontWeight: '700', color: TEAL },
  meetingTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  meetingTimeLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  meetingTimeVal: { fontSize: 13, fontWeight: '800', color: DARK },

  arrivalBox: { flexDirection: 'row', justifyContent: 'space-around', marginVertical: 8 },
  arrivalItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrivalIcon: { fontSize: 20 },
  arrivalTitle: { fontSize: 13, fontWeight: '800', color: DARK },
  arrivalSub: { fontSize: 11, color: '#64748b' },
  atStationBtn: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  atStationBtnText: { fontSize: 13, fontWeight: '800', color: TEAL },

  readyStatusRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  readyBadge: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  readyBadgeActive: { backgroundColor: '#ecfdf5' },
  readyBadgeText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  readyBadgeTextActive: { color: '#059669' },

  readyBtn: {
    backgroundColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  readyBtnActive: { backgroundColor: '#059669' },
  readyBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },

  startBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  startBtnText: { fontSize: 16, fontWeight: '900', color: '#fff' },

  activeJourneyBanner: {
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    padding: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  activeBannerTitle: { fontSize: 16, fontWeight: '900', color: '#1d4999' },
  activeBannerSub: { fontSize: 12, fontWeight: '600', color: '#3b82f6', marginTop: 2 },

  bottomActions: { gap: 10, marginTop: 4, marginBottom: 20 },
  chatActionBtn: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  chatActionText: { fontSize: 14, fontWeight: '800', color: TEAL },
  cancelLinkBtn: { paddingVertical: 8, alignItems: 'center' },
  cancelLinkText: { fontSize: 13, fontWeight: '700', color: '#ef4444' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  cancelModalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 20 },
  cancelModalTitle: { fontSize: 18, fontWeight: '800', color: DARK, marginBottom: 6 },
  cancelModalSub: { fontSize: 13, color: '#64748b', marginBottom: 16 },
  reasonOption: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reasonOptionSelected: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  reasonText: { fontSize: 14, fontWeight: '600', color: DARK },
  reasonTextSelected: { color: '#dc2626', fontWeight: '800' },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modalCloseBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#f1f5f9', alignItems: 'center' },
  modalCloseText: { fontWeight: '700', color: '#64748b' },
  modalDestructiveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#ef4444', alignItems: 'center' },
  modalDestructiveText: { fontWeight: '800', color: '#fff' },
});
