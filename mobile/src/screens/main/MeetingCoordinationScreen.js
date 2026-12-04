import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, Alert, TextInput,
  useWindowDimensions,
} from 'react-native';
import journeyModeService, { PREDEFINED_MEETING_POINTS } from '../../services/journeyModeService';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function MeetingCoordinationScreen({ route, navigation }) {
  const { sessionId } = route.params || {};

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState('');
  const [customPoint, setCustomPoint] = useState('');

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const loadSession = useCallback(async () => {
    try {
      const data = await journeyModeService.getSession(sessionId);
      setSession(data);
      if (data.meetingPoint) {
        setSelectedPoint(data.meetingPoint);
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to load session');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Real-time updates
  useEffect(() => {
    if (!sessionId) return;
    journeyModeService.joinSession(sessionId);

    const unsubscribe = journeyModeService.subscribeToJourneyEvents(sessionId, (data) => {
      if (data.session) {
        setSession(data.session);
        if (data.session.meetingPoint) {
          setSelectedPoint(data.session.meetingPoint);
        }
      }
    });

    return () => {
      journeyModeService.leaveSession(sessionId);
      unsubscribe();
    };
  }, [sessionId]);

  const handleSelectPoint = async (point) => {
    setSelectedPoint(point);
    setCustomPoint('');
    try {
      setSaving(true);
      const updated = await journeyModeService.setMeetingPoint(sessionId, point);
      setSession(updated);
    } catch (err) {
      Alert.alert('Error', 'Failed to update meeting point');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyCustom = async () => {
    if (!customPoint.trim()) return;
    const point = customPoint.trim();
    setSelectedPoint(point);
    try {
      setSaving(true);
      const updated = await journeyModeService.setMeetingPoint(sessionId, point);
      setSession(updated);
    } catch (err) {
      Alert.alert('Error', 'Failed to set custom meeting point');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async () => {
    try {
      setSaving(true);
      const updated = await journeyModeService.confirmMeetingPoint(sessionId);
      setSession(updated);
      Alert.alert(
        'Meeting Point Confirmed',
        updated.status === 'meeting_confirmed'
          ? 'Both commuters have confirmed the meeting point!'
          : `You confirmed! Waiting for ${updated.buddy?.handle} to confirm.`,
        [{ text: 'Back to Journey', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to confirm');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={TEAL} />
          <Text style={styles.loadingText}>Loading meeting options...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const buddy = session?.buddy;
  const isConfirmedByMe = session?.myMeetingPointConfirmed;
  const isConfirmedByBuddy = session?.buddyMeetingPointConfirmed;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.iconBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Coordinate Meeting</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.mainWrapper, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* Intro Card */}
          <View style={styles.card}>
            <Text style={styles.cardStationTitle}>
              🚇 {session?.departureStation}
            </Text>
            <Text style={styles.cardStationSub}>
              Choose a public, easily identifiable spot inside the station to meet with {buddy?.handle}.
            </Text>
          </View>

          {/* Current Meeting Point & Dual Confirmation Status */}
          {session?.meetingPoint && (
            <View style={styles.statusCard}>
              <Text style={styles.statusLabel}>SELECTED MEETING POINT</Text>
              <Text style={styles.statusMeetingPoint}>📍 {session.meetingPoint}</Text>

              <View style={styles.confirmRow}>
                <View style={[styles.confirmBadge, isConfirmedByMe && styles.confirmBadgeActive]}>
                  <Text style={[styles.confirmText, isConfirmedByMe && styles.confirmTextActive]}>
                    You: {isConfirmedByMe ? '✓ Confirmed' : '⏳ Pending'}
                  </Text>
                </View>

                <View style={[styles.confirmBadge, isConfirmedByBuddy && styles.confirmBadgeActive]}>
                  <Text style={[styles.confirmText, isConfirmedByBuddy && styles.confirmTextActive]}>
                    {buddy?.handle}: {isConfirmedByBuddy ? '✓ Confirmed' : '⏳ Pending'}
                  </Text>
                </View>
              </View>

              {!isConfirmedByMe && (
                <TouchableOpacity
                  style={styles.confirmActionBtn}
                  onPress={handleConfirm}
                  disabled={saving}
                >
                  <Text style={styles.confirmActionText}>✓ Confirm This Meeting Point</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Predefined Options List */}
          <View style={styles.card}>
            <Text style={styles.sectionHeader}>WHERE SHOULD WE MEET?</Text>

            {PREDEFINED_MEETING_POINTS.map((point, index) => {
              const isSelected = selectedPoint === point;
              return (
                <TouchableOpacity
                  key={index}
                  style={[styles.pointOption, isSelected && styles.pointOptionSelected]}
                  onPress={() => handleSelectPoint(point)}
                  disabled={saving}
                  activeOpacity={0.8}
                >
                  <Text style={styles.pointRadio}>{isSelected ? '●' : '○'}</Text>
                  <Text style={[styles.pointText, isSelected && styles.pointTextSelected]}>
                    {point}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Custom Public Spot Option */}
          <View style={styles.card}>
            <Text style={styles.sectionHeader}>OR SPECIFY A PUBLIC LANDMARK</Text>
            <View style={styles.customRow}>
              <TextInput
                style={styles.customInput}
                placeholder="e.g. Near Chaayos on concourse"
                placeholderTextColor="#94a3b8"
                value={customPoint}
                onChangeText={setCustomPoint}
              />
              <TouchableOpacity
                style={[styles.customApplyBtn, !customPoint.trim() && styles.customApplyBtnDisabled]}
                onPress={handleApplyCustom}
                disabled={!customPoint.trim() || saving}
              >
                <Text style={styles.customApplyText}>Set</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.safetyTip}>
              🛡️ Safety reminder: Always pick well-lit, public areas inside the metro station premises.
            </Text>
          </View>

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
  },
  cardStationTitle: { fontSize: 18, fontWeight: '900', color: DARK, marginBottom: 4 },
  cardStationSub: { fontSize: 13, color: '#64748b', lineHeight: 18 },

  statusCard: {
    backgroundColor: LIGHT_TEAL,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#99f6e4',
  },
  statusLabel: { fontSize: 10, fontWeight: '800', color: TEAL, letterSpacing: 0.8, marginBottom: 6 },
  statusMeetingPoint: { fontSize: 17, fontWeight: '900', color: DARK, marginBottom: 12 },
  confirmRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  confirmBadge: {
    flex: 1,
    backgroundColor: '#fff',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ccfbf1',
  },
  confirmBadgeActive: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  confirmText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  confirmTextActive: { color: '#059669' },
  confirmActionBtn: {
    backgroundColor: TEAL,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmActionText: { color: '#fff', fontWeight: '800', fontSize: 14 },

  sectionHeader: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8, marginBottom: 12 },
  pointOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  pointOptionSelected: {
    backgroundColor: '#f0fdfa',
    borderColor: TEAL,
  },
  pointRadio: { fontSize: 16, color: TEAL, fontWeight: '800' },
  pointText: { fontSize: 14, fontWeight: '600', color: DARK, flex: 1 },
  pointTextSelected: { fontWeight: '800', color: TEAL },

  customRow: { flexDirection: 'row', gap: 8 },
  customInput: {
    flex: 1,
    height: 44,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    fontSize: 14,
    color: DARK,
  },
  customApplyBtn: {
    backgroundColor: TEAL,
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customApplyBtnDisabled: { backgroundColor: '#cbd5e1' },
  customApplyText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  safetyTip: { fontSize: 11, color: '#64748b', marginTop: 10, lineHeight: 16 },
});
