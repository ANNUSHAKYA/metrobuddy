import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';
const MUTED = '#64748b';

export default function MatchCard({
  match,
  onConnect,
  onCancelRequest,
  onViewProfile,
  isConnecting = false,
}) {
  const score = match.matchScore || 0;
  let badgeBg = '#e2e8f0';
  let badgeColor = '#475569';

  if (score >= 85) {
    badgeBg = '#dcfce7';
    badgeColor = '#15803d';
  } else if (score >= 70) {
    badgeBg = '#ccfbf1';
    badgeColor = '#0f766e';
  } else if (score >= 50) {
    badgeBg = '#e0e7ff';
    badgeColor = '#4338ca';
  }

  const isRequested = match.connectionStatus === 'request_sent';

  return (
    <View style={styles.card}>
      {/* Top row: Avatar, Commuter info, Score Badge */}
      <View style={styles.topRow}>
        <View style={styles.avatarBox}>
          <Text style={styles.avatarEmoji}>{match.avatar || '🧑‍💼'}</Text>
        </View>

        <View style={styles.userInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.userName} numberOfLines={1}>
              {match.handle || match.name || 'Metro Commuter'}
            </Text>
            {match.verificationTier >= 2 && (
              <View style={styles.verifiedPill}>
                <Text style={styles.verifiedText}>✓ Verified</Text>
              </View>
            )}
          </View>

          <Text style={styles.trustLabel}>
            🛡️ {match.trustScore || 100}% Trust • {match.departureOffsetLabel || 'Commuting today'}
          </Text>
        </View>

        <View style={[styles.scoreBadge, { backgroundColor: badgeBg }]}>
          <Text style={[styles.scoreText, { color: badgeColor }]}>{score}%</Text>
          <Text style={[styles.scoreSub, { color: badgeColor }]}>Match</Text>
        </View>
      </View>

      {/* Route Corridor */}
      <View style={styles.routeBox}>
        <View style={styles.stationRow}>
          <View style={styles.stationDotOrigin} />
          <Text style={styles.stationName} numberOfLines={1}>
            {match.departureStation}
          </Text>
        </View>

        <View style={styles.routeLine} />

        <View style={styles.stationRow}>
          <View style={styles.stationDotDest} />
          <Text style={styles.stationName} numberOfLines={1}>
            {match.destinationStation}
          </Text>
          {match.destMatchStatus === 'exact' && (
            <View style={styles.sameDestTag}>
              <Text style={styles.sameDestText}>Same Destination</Text>
            </View>
          )}
        </View>
      </View>

      {/* Data-Driven Match Explanations */}
      {match.explanations && match.explanations.length > 0 && (
        <View style={styles.explanationsContainer}>
          {match.explanations.map((exp, idx) => (
            <View key={idx} style={styles.explanationPill}>
              <Text style={styles.explanationCheck}>✓</Text>
              <Text style={styles.explanationText}>{exp}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Action Row */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => onViewProfile && onViewProfile(match)}
          activeOpacity={0.7}
        >
          <Text style={styles.profileBtnText}>Profile & Trust</Text>
        </TouchableOpacity>

        {isRequested ? (
          <View style={styles.requestedRow}>
            <View style={styles.requestedBadge}>
              <Text style={styles.requestedText}>Requested ✓</Text>
            </View>
            {onCancelRequest && (
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => onCancelRequest(match)}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.connectBtn, isConnecting && styles.btnDisabled]}
            onPress={() => onConnect && onConnect(match)}
            disabled={isConnecting}
            activeOpacity={0.8}
          >
            <Text style={styles.connectBtnText}>
              {isConnecting ? 'Connecting...' : 'Connect 🤝'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarEmoji: {
    fontSize: 24,
  },
  userInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: DARK,
  },
  verifiedPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  trustLabel: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    fontSize: 15,
    fontWeight: '800',
  },
  scoreSub: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  routeBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stationDotOrigin: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: TEAL,
    marginRight: 8,
  },
  stationDotDest: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
    marginRight: 8,
  },
  stationName: {
    fontSize: 13,
    fontWeight: '600',
    color: DARK,
    flexShrink: 1,
  },
  sameDestTag: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  sameDestText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b45309',
  },
  routeLine: {
    width: 2,
    height: 8,
    backgroundColor: '#cbd5e1',
    marginLeft: 3,
    marginVertical: 2,
  },
  explanationsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  explanationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  explanationCheck: {
    fontSize: 11,
    fontWeight: '800',
    color: TEAL,
    marginRight: 4,
  },
  explanationText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#334155',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  profileBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  profileBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  connectBtn: {
    flex: 1.2,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: TEAL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  requestedRow: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  requestedBadge: {
    flex: 1,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  requestedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  cancelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
  },
  cancelBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#dc2626',
  },
});
