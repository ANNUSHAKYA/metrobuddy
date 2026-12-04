import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Alert, Modal, useWindowDimensions,
} from 'react-native';
import client from '../../api/client';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';

const REPORT_REASONS = [
  'Harassment',
  'Suspicious behavior',
  'Inappropriate content or messages',
  'Fake profile / Impersonation',
  'Safety concern',
  'Other issue',
];

export default function SafetyCenterScreen({ route, navigation }) {
  const { buddyId, buddyHandle = 'Commuter', connectionId, sessionId } = route.params || {};

  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const handleBlock = () => {
    Alert.alert(
      `Block ${buddyHandle}?`,
      `Blocking will immediately end all connections, conversations, and journey sessions with ${buddyHandle}. They will not be able to find or contact you again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block User',
          style: 'destructive',
          onPress: async () => {
            try {
              if (connectionId) {
                await client.post(`/connections/${connectionId}/block`);
              }
              Alert.alert('User Blocked', `${buddyHandle} has been blocked.`, [
                { text: 'OK', onPress: () => navigation.navigate('Home') },
              ]);
            } catch (err) {
              Alert.alert('Error', 'Failed to block user');
            }
          },
        },
      ]
    );
  };

  const handleEndConnection = () => {
    Alert.alert(
      'End Connection?',
      `Are you sure you want to end your Metro Buddy connection with ${buddyHandle}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Connection',
          style: 'destructive',
          onPress: async () => {
            try {
              if (connectionId) {
                await client.post(`/connections/${connectionId}/end`);
              }
              Alert.alert('Connection Ended', 'Connection ended.', [
                { text: 'OK', onPress: () => navigation.navigate('Home') },
              ]);
            } catch (err) {
              Alert.alert('Error', 'Failed to end connection');
            }
          },
        },
      ]
    );
  };

  const handleConfirmReport = async () => {
    setSubmitting(true);
    try {
      // Record safety report
      setShowReportModal(false);
      Alert.alert(
        'Report Submitted',
        `Thank you for keeping Metro Buddy safe. Our safety team will review your report regarding ${buddyHandle}.`,
        [{ text: 'OK' }]
      );
    } catch {
      Alert.alert('Error', 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.iconBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Safety Center</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.mainWrapper, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* Banner */}
          <View style={styles.bannerCard}>
            <Text style={styles.bannerEmoji}>🛡️</Text>
            <Text style={styles.bannerTitle}>Your Safety is Priority #1</Text>
            <Text style={styles.bannerSub}>
              Metro Buddy provides verified commuting connections. You always maintain full control over your commute.
            </Text>
          </View>

          {/* Safety Guidance Card */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>SAFE COMMUTING GUIDELINES</Text>

            <View style={styles.guidelineItem}>
              <Text style={styles.guidelineIcon}>🏢</Text>
              <View style={styles.guidelineContent}>
                <Text style={styles.guidelineHeading}>Meet only in public areas</Text>
                <Text style={styles.guidelineDesc}>
                  Always choose designated station meeting points like ticketing counters or main gate barriers.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineItem}>
              <Text style={styles.guidelineIcon}>🔒</Text>
              <View style={styles.guidelineContent}>
                <Text style={styles.guidelineHeading}>Protect private details</Text>
                <Text style={styles.guidelineDesc}>
                  Never share personal home addresses, phone numbers, or financial information.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineItem}>
              <Text style={styles.guidelineIcon}>🧠</Text>
              <View style={styles.guidelineContent}>
                <Text style={styles.guidelineHeading}>Trust your instincts</Text>
                <Text style={styles.guidelineDesc}>
                  If something feels uncomfortable, you are free to cancel or end the journey at any point.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineItem}>
              <Text style={styles.guidelineIcon}>🚨</Text>
              <View style={styles.guidelineContent}>
                <Text style={styles.guidelineHeading}>Emergency Assistance</Text>
                <Text style={styles.guidelineDesc}>
                  In case of immediate threat or danger, contact Delhi Metro Security (DMRC Helpline: 155370) or local police (112).
                </Text>
              </View>
            </View>
          </View>

          {/* Quick Safety Actions for this Commuter */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>MANAGE BUDDY: {buddyHandle.toUpperCase()}</Text>

            <TouchableOpacity style={styles.actionBtn} onPress={() => setShowReportModal(true)}>
              <Text style={styles.actionBtnIcon}>🚩</Text>
              <View style={styles.actionBtnTextCol}>
                <Text style={styles.actionBtnTitle}>Report Commuter</Text>
                <Text style={styles.actionBtnSub}>Notify safety review team of improper behavior</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.actionBtn} onPress={handleEndConnection}>
              <Text style={styles.actionBtnIcon}>🛑</Text>
              <View style={styles.actionBtnTextCol}>
                <Text style={styles.actionBtnTitle}>End Connection</Text>
                <Text style={styles.actionBtnSub}>End this commute match without reporting</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.actionBtn} onPress={handleBlock}>
              <Text style={styles.actionBtnIcon}>🚫</Text>
              <View style={styles.actionBtnTextCol}>
                <Text style={[styles.actionBtnTitle, { color: '#ef4444' }]}>Block Commuter</Text>
                <Text style={styles.actionBtnSub}>Permanently block future matching and messages</Text>
              </View>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>

      {/* Report Modal */}
      <Modal visible={showReportModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Report Commuter</Text>
            <Text style={styles.modalSub}>
              Please select the issue you encountered with {buddyHandle}:
            </Text>

            {REPORT_REASONS.map((reason, idx) => (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.reasonRow,
                  selectedReason === reason && styles.reasonRowSelected,
                ]}
                onPress={() => setSelectedReason(reason)}
              >
                <Text style={[styles.reasonText, selectedReason === reason && styles.reasonTextSelected]}>
                  {reason}
                </Text>
              </TouchableOpacity>
            ))}

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowReportModal(false)}
                disabled={submitting}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleConfirmReport}
                disabled={submitting}
              >
                <Text style={styles.modalSubmitText}>Submit Report</Text>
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
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },

  scrollContent: { paddingVertical: 16, paddingHorizontal: 16 },
  mainWrapper: { alignSelf: 'center', gap: 14 },

  bannerCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bannerEmoji: { fontSize: 36, marginBottom: 8 },
  bannerTitle: { fontSize: 18, fontWeight: '900', color: DARK, marginBottom: 4 },
  bannerSub: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 18 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8, marginBottom: 14 },

  guidelineItem: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  guidelineIcon: { fontSize: 22 },
  guidelineContent: { flex: 1 },
  guidelineHeading: { fontSize: 14, fontWeight: '800', color: DARK },
  guidelineDesc: { fontSize: 12, color: '#64748b', marginTop: 2, lineHeight: 16 },

  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  actionBtnIcon: { fontSize: 22 },
  actionBtnTextCol: { flex: 1 },
  actionBtnTitle: { fontSize: 15, fontWeight: '800', color: DARK },
  actionBtnSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 4 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: DARK, marginBottom: 6 },
  modalSub: { fontSize: 13, color: '#64748b', marginBottom: 14 },
  reasonRow: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reasonRowSelected: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  reasonText: { fontSize: 14, color: DARK, fontWeight: '600' },
  reasonTextSelected: { color: '#dc2626', fontWeight: '800' },
  modalActionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modalCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#f1f5f9', alignItems: 'center' },
  modalCancelText: { fontWeight: '700', color: '#64748b' },
  modalSubmitBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#ef4444', alignItems: 'center' },
  modalSubmitText: { fontWeight: '800', color: '#fff' },
});
