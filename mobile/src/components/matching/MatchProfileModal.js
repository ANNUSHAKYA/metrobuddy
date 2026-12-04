import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
} from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';
const MUTED = '#64748b';

export default function MatchProfileModal({
  visible,
  onClose,
  match,
  onConnect,
  onBlock,
  onReport,
  isConnecting = false,
}) {
  if (!match) return null;

  const handleBlockPress = () => {
    Alert.alert(
      'Block Commuter',
      `Are you sure you want to block ${match.handle || 'this commuter'}? They will no longer appear in your matches or be able to contact you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: () => {
            onBlock && onBlock(match.userId || match.commuterId);
            onClose();
          },
        },
      ]
    );
  };

  const handleReportPress = () => {
    onClose();
    onReport && onReport(match);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.sheetContainer}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Commuter Profile</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Avatar & Handle Card */}
            <View style={styles.userCard}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarEmoji}>{match.avatar || '🧑‍💼'}</Text>
              </View>

              <Text style={styles.handleText}>{match.handle || 'Metro Commuter'}</Text>

              <View style={styles.badgeRow}>
                <View style={styles.tierBadge}>
                  <Text style={styles.tierBadgeText}>
                    {match.tierBadge || '🥈 Trusted Commuter'}
                  </Text>
                </View>
                <View style={styles.trustBadge}>
                  <Text style={styles.trustBadgeText}>
                    🛡️ {match.trustScore || 100}% Trust
                  </Text>
                </View>
              </View>
            </View>

            {/* Match Compatibility Details */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Route Compatibility</Text>
              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Overall Compatibility</Text>
                  <Text style={styles.infoValueHighlight}>{match.matchRate || `${match.matchScore}%`}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Travel Corridor</Text>
                  <Text style={styles.infoValue}>
                    {match.overlapPercentage ? `${match.overlapPercentage}% overlap` : 'Shared Route'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Timing Difference</Text>
                  <Text style={styles.infoValue}>{match.departureOffsetLabel || 'Leaves nearby'}</Text>
                </View>
              </View>
            </View>

            {/* Truthful Explanations */}
            {match.explanations && match.explanations.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Match Explanations</Text>
                <View style={styles.explanationsList}>
                  {match.explanations.map((exp, idx) => (
                    <View key={idx} style={styles.explanationItem}>
                      <Text style={styles.checkIcon}>✓</Text>
                      <Text style={styles.explanationItemText}>{exp}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Privacy & Safety Guarantee */}
            <View style={styles.safetyCallout}>
              <Text style={styles.safetyCalloutTitle}>🛡️ Privacy Guaranteed</Text>
              <Text style={styles.safetyCalloutText}>
                Metro Buddy protects both commuters. Phone numbers, live GPS, and personal profiles are never shared.
              </Text>
            </View>

            {/* Safety Actions: Report / Block */}
            <View style={styles.safetyActionsRow}>
              <TouchableOpacity
                style={styles.reportBtn}
                onPress={handleReportPress}
                activeOpacity={0.7}
              >
                <Text style={styles.reportBtnText}>🚩 Report User</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.blockBtn}
                onPress={handleBlockPress}
                activeOpacity={0.7}
              >
                <Text style={styles.blockBtnText}>🚫 Block</Text>
              </TouchableOpacity>
            </View>

            {/* Connect CTA */}
            <TouchableOpacity
              style={[styles.connectMainBtn, isConnecting && styles.btnDisabled]}
              onPress={() => {
                onClose();
                onConnect && onConnect(match);
              }}
              disabled={isConnecting || match.connectionStatus === 'request_sent'}
              activeOpacity={0.8}
            >
              <Text style={styles.connectMainBtnText}>
                {match.connectionStatus === 'request_sent'
                  ? 'Request Pending ✓'
                  : isConnecting
                  ? 'Connecting...'
                  : `Connect with ${match.handle || 'Commuter'} 🤝`}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: DARK,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  scrollContent: {
    padding: 20,
  },
  userCard: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#f0fdfa',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: TEAL,
    marginBottom: 10,
  },
  avatarEmoji: {
    fontSize: 38,
  },
  handleText: {
    fontSize: 20,
    fontWeight: '800',
    color: DARK,
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tierBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  tierBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  trustBadge: {
    backgroundColor: '#f0fdfa',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#99f6e4',
  },
  trustBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: TEAL,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: DARK,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  infoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  infoLabel: {
    fontSize: 13,
    color: MUTED,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: DARK,
  },
  infoValueHighlight: {
    fontSize: 13,
    fontWeight: '800',
    color: TEAL,
  },
  explanationsList: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  explanationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkIcon: {
    fontSize: 14,
    fontWeight: '800',
    color: TEAL,
  },
  explanationItemText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  safetyCallout: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  safetyCalloutTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1d4ed8',
    marginBottom: 2,
  },
  safetyCalloutText: {
    fontSize: 12,
    color: '#1e40af',
    lineHeight: 16,
  },
  safetyActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  reportBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  reportBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  blockBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
  },
  blockBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dc2626',
  },
  connectMainBtn: {
    backgroundColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  connectMainBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
