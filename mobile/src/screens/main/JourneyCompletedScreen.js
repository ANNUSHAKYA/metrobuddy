import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, useWindowDimensions,
} from 'react-native';
import journeyModeService from '../../services/journeyModeService';
import PostJourneyFeedbackModal from '../../components/profile/PostJourneyFeedbackModal';
import { useAuthStore } from '../../store/useAuthStore';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function JourneyCompletedScreen({ route, navigation }) {
  const { sessionId } = route.params || {};
  const { user } = useAuthStore();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedbackVisible, setFeedbackVisible] = useState(false);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  useEffect(() => {
    async function load() {
      try {
        const data = await journeyModeService.getSession(sessionId);
        setSession(data);
      } catch (err) {
        console.warn('Error loading completed session:', err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId]);

  useEffect(() => {
    if (session?.status === 'journey_completed') {
      const timer = setTimeout(() => setFeedbackVisible(true), 1200);
      return () => clearTimeout(timer);
    }
  }, [session?.status]);

  const calculateTravelTime = () => {
    if (session?.startedAt && session?.completedAt) {
      const diffMs = new Date(session.completedAt) - new Date(session.startedAt);
      const mins = Math.max(1, Math.round(diffMs / 60000));
      return `${mins} minutes`;
    }
    return 'Approx. 40 minutes';
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={TEAL} />
        </View>
      </SafeAreaView>
    );
  }

  const buddy = session?.buddy;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      <PostJourneyFeedbackModal
        visible={feedbackVisible}
        journeySessionId={sessionId}
        toUserId={session?.buddy?.id}
        buddyHandle={session?.buddy?.handle || 'your buddy'}
        onClose={() => setFeedbackVisible(false)}
      />

      <View style={[styles.mainWrapper, { maxWidth: contentMaxWidth, width: '100%' }]}>

        {/* Celebration Icon Circle */}
        <View style={styles.celebrationCircle}>
          <Text style={styles.celebrationEmoji}>🎉</Text>
        </View>

        <Text style={styles.congratsTitle}>Journey Completed!</Text>
        <Text style={styles.congratsSubtitle}>
          You and {buddy?.handle} completed your commute together.
        </Text>

        {/* Journey Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.routeRow}>
            <View style={styles.stationBlock}>
              <Text style={styles.stationSub}>DEPARTURE</Text>
              <Text style={styles.stationName}>{session?.departureStation}</Text>
            </View>
            <Text style={styles.routeArrow}>→</Text>
            <View style={styles.stationBlock}>
              <Text style={styles.stationSub}>DESTINATION</Text>
              <Text style={styles.stationName}>{session?.destinationStation}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>TRAVEL TIME</Text>
              <Text style={styles.metaValue}>{calculateTravelTime()}</Text>
            </View>

            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>COMMUTED WITH</Text>
              <Text style={styles.metaValue}>{buddy?.handle || 'Metro Buddy'}</Text>
            </View>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('Matches')}
          >
            <Text style={styles.primaryBtnText}>Back to Matches</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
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
            <Text style={styles.secondaryBtnText}>💬 Say Thanks in Chat</Text>
          </TouchableOpacity>
        </View>

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE, justifyContent: 'center', padding: 20 },
  mainWrapper: { alignSelf: 'center', alignItems: 'center' },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  celebrationCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#99f6e4',
  },
  celebrationEmoji: { fontSize: 40 },
  congratsTitle: { fontSize: 24, fontWeight: '900', color: DARK, marginBottom: 6 },
  congratsSubtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', marginBottom: 24, paddingHorizontal: 10 },

  summaryCard: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stationBlock: { flex: 1 },
  stationSub: { fontSize: 10, fontWeight: '800', color: '#94a3b8' },
  stationName: { fontSize: 15, fontWeight: '800', color: DARK, marginTop: 2 },
  routeArrow: { fontSize: 18, color: '#94a3b8', marginHorizontal: 10 },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 14 },
  metaGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  metaItem: { flex: 1 },
  metaLabel: { fontSize: 10, fontWeight: '800', color: '#94a3b8' },
  metaValue: { fontSize: 14, fontWeight: '800', color: DARK, marginTop: 2 },

  actionButtons: { width: '100%', gap: 12 },
  primaryBtn: {
    backgroundColor: TEAL,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryBtnText: { color: TEAL, fontSize: 15, fontWeight: '800' },
});
