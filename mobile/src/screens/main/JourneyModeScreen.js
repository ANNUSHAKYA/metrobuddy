import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, Alert,
  useWindowDimensions, BackHandler,
} from 'react-native';
import journeyModeService, { PREDEFINED_STATUS_OPTIONS } from '../../services/journeyModeService';
import { useAuthStore } from '../../store/useAuthStore';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function JourneyModeScreen({ route, navigation }) {
  const { sessionId } = route.params || {};
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const timerRef = useRef(null);
  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const loadSession = useCallback(async () => {
    try {
      const data = await journeyModeService.getSession(sessionId);
      setSession(data);

      if (data.status === 'journey_completed') {
        navigation.replace('JourneyCompleted', { sessionId: data.id });
        return;
      }

      if (data.startedAt) {
        const startMs = new Date(data.startedAt).getTime();
        const nowMs = Date.now();
        const diffSecs = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        setElapsedSeconds(diffSecs);
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to load journey session');
    } finally {
      setLoading(false);
    }
  }, [sessionId, navigation]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Elapsed time counter
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Back button protection (do not accidentally end journey!)
  useEffect(() => {
    const onBackPress = () => {
      Alert.alert(
        'Leave Journey Screen?',
        'Your journey will remain active in the background. You can return anytime from Matches or Home.',
        [
          { text: 'Stay Here', style: 'cancel' },
          { text: 'Leave Screen', onPress: () => navigation.navigate('Home') },
        ]
      );
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backHandler.remove();
  }, [navigation]);

  // Real-time socket events
  useEffect(() => {
    if (!sessionId) return;
    journeyModeService.joinSession(sessionId);

    const unsubscribe = journeyModeService.subscribeToJourneyEvents(sessionId, (data) => {
      if (data.session) {
        setSession(data.session);

        if (data.session.status === 'journey_completed') {
          navigation.replace('JourneyCompleted', { sessionId: data.session.id });
        } else if (data.session.status === 'cancelled') {
          Alert.alert('Journey Cancelled', 'This journey was cancelled.', [
            { text: 'OK', onPress: () => navigation.navigate('Matches') },
          ]);
        }
      }
    });

    return () => {
      journeyModeService.leaveSession(sessionId);
      unsubscribe();
    };
  }, [sessionId, navigation]);

  const handleUpdateStatus = async (statusId) => {
    if (updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const updated = await journeyModeService.updateStatus(sessionId, statusId);
      setSession(updated);
    } catch (err) {
      Alert.alert('Error', 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleEndJourney = () => {
    Alert.alert(
      'End Journey',
      'Are you sure you want to end this Metro Buddy journey?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Journey',
          style: 'destructive',
          onPress: async () => {
            try {
              const updated = await journeyModeService.completeJourney(sessionId);
              navigation.replace('JourneyCompleted', { sessionId: updated.id });
            } catch (err) {
              Alert.alert('Error', 'Failed to complete journey');
            }
          },
        },
      ]
    );
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={TEAL} />
          <Text style={styles.loadingText}>Opening Journey Mode...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const buddy = session?.buddy;
  const myParticipant = session?.myParticipant;
  const buddyParticipant = session?.buddyParticipant;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Dark Theme Header for Focus */}
      <View style={styles.headerBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Alert.alert(
              'Leave Journey Screen?',
              'Your journey will remain active. You can re-open it anytime.',
              [
                { text: 'Stay', style: 'cancel' },
                { text: 'Go Home', onPress: () => navigation.navigate('Home') },
              ]
            );
          }}
        >
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle}>🚇 Journey Mode</Text>
          <Text style={styles.headerSub}>Real-Time Commute</Text>
        </View>

        <TouchableOpacity
          style={styles.safetyBtn}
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

          {/* Active Status & Elapsed Timer Banner */}
          <View style={styles.timerCard}>
            <View style={styles.pulseDot} />
            <Text style={styles.activeLabel}>JOURNEY ACTIVE</Text>
            <Text style={styles.timerText}>{formatTimer(elapsedSeconds)}</Text>
            <Text style={styles.timerSub}>Elapsed Travel Time</Text>
          </View>

          {/* Route Overview */}
          <View style={styles.routeCard}>
            <View style={styles.routeRow}>
              <View style={styles.stationPoint}>
                <Text style={styles.stationLabel}>FROM</Text>
                <Text style={styles.stationName} numberOfLines={1}>{session?.departureStation}</Text>
              </View>

              <Text style={styles.routeArrow}>→</Text>

              <View style={styles.stationPoint}>
                <Text style={styles.stationLabel}>TO</Text>
                <Text style={styles.stationName} numberOfLines={1}>{session?.destinationStation}</Text>
              </View>
            </View>
          </View>

          {/* Buddy Card */}
          <View style={styles.buddyCard}>
            <View style={styles.buddyAvatar}>
              <Text style={styles.avatarEmoji}>🧑‍🤝‍🧑</Text>
            </View>
            <View style={styles.buddyDetails}>
              <Text style={styles.buddyTravelingLabel}>TRAVELING WITH</Text>
              <Text style={styles.buddyName}>{buddy?.handle || 'Metro Buddy'}</Text>
              <Text style={styles.buddyStatusText}>
                Status: {buddyParticipant?.status?.replace(/_/g, ' ').toUpperCase() || 'ON THE JOURNEY'}
              </Text>
            </View>
          </View>

          {/* Your Current Status & Quick Updates */}
          <View style={styles.statusUpdateCard}>
            <Text style={styles.cardHeaderTitle}>UPDATE YOUR STATUS</Text>
            <Text style={styles.cardHeaderSub}>
              Keep {buddy?.handle} informed without typing.
            </Text>

            <View style={styles.statusChipsGrid}>
              {PREDEFINED_STATUS_OPTIONS.map((opt) => {
                const isCurrent = myParticipant?.status === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.statusChip, isCurrent && styles.statusChipActive]}
                    onPress={() => handleUpdateStatus(opt.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.chipText, isCurrent && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Actions */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.chatBtn}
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
              <Text style={styles.chatBtnText}>💬 Open Chat with {buddy?.handle}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.endBtn} onPress={handleEndJourney}>
              <Text style={styles.endBtnText}>🏁 End Journey</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerTitleCol: { alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#fff' },
  headerSub: { fontSize: 11, color: '#94a3b8', marginTop: 1 },
  safetyBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  safetyIcon: { fontSize: 18 },

  scrollContent: { paddingVertical: 16, paddingHorizontal: 16 },
  mainWrapper: { alignSelf: 'center', gap: 14 },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#94a3b8', fontSize: 14 },

  timerCard: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10b981',
    marginBottom: 8,
  },
  activeLabel: { fontSize: 11, fontWeight: '800', color: '#10b981', letterSpacing: 1 },
  timerText: { fontSize: 42, fontWeight: '900', color: '#fff', marginVertical: 6, fontVariant: ['tabular-nums'] },
  timerSub: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },

  routeCard: {
    backgroundColor: '#1e293b',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stationPoint: { flex: 1 },
  stationLabel: { fontSize: 10, fontWeight: '800', color: '#64748b', letterSpacing: 0.5 },
  stationName: { fontSize: 14, fontWeight: '800', color: '#fff', marginTop: 2 },
  routeArrow: { fontSize: 18, color: '#94a3b8', marginHorizontal: 10 },

  buddyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 18,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  buddyAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarEmoji: { fontSize: 24 },
  buddyDetails: { flex: 1 },
  buddyTravelingLabel: { fontSize: 10, fontWeight: '800', color: '#64748b', letterSpacing: 0.5 },
  buddyName: { fontSize: 16, fontWeight: '800', color: '#fff', marginTop: 1 },
  buddyStatusText: { fontSize: 12, fontWeight: '700', color: '#38bdf8', marginTop: 2 },

  statusUpdateCard: {
    backgroundColor: '#1e293b',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeaderTitle: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8 },
  cardHeaderSub: { fontSize: 12, color: '#64748b', marginTop: 2, marginBottom: 12 },
  statusChipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusChip: {
    backgroundColor: '#334155',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  statusChipActive: {
    backgroundColor: 'rgba(0,128,128,0.25)',
    borderColor: TEAL,
  },
  chipText: { fontSize: 13, fontWeight: '700', color: '#cbd5e1' },
  chipTextActive: { color: '#2dd4bf', fontWeight: '900' },

  actionButtons: { gap: 10, marginTop: 6, marginBottom: 20 },
  chatBtn: {
    backgroundColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  chatBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  endBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  endBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
