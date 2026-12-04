import React from 'react';
import {
  View, Text, TouchableOpacity, SafeAreaView,
  StyleSheet, StatusBar, useWindowDimensions,
} from 'react-native';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function MutualMatchScreen({ route, navigation }) {
  const {
    connectionId,
    conversationId,
    buddyName = 'Alex',
    departureStation = 'Millennium City Centre',
    destinationStation = 'Rajiv Chowk',
  } = route.params || {};

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 480 : '100%';

  const handleStartChat = () => {
    navigation.replace('Chat', {
      conversationId: conversationId || connectionId,
      connectionId,
      matchId: connectionId,
      buddyHandle: buddyName,
      departureStation,
      destinationStation,
    });
  };

  const handleViewJourney = () => {
    navigation.replace('Home');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      <View style={[styles.content, isTablet && { alignItems: 'center' }]}>
        <View style={[styles.innerBox, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* Celebration icon */}
          <View style={styles.celebrationCircle}>
            <Text style={styles.celebrationEmoji}>🎉</Text>
          </View>

          {/* Title & subtitle */}
          <Text style={styles.title}>You're Metro Buddies!</Text>
          <Text style={styles.subtitle}>
            You and <Text style={styles.buddyHighlight}>{buddyName}</Text> are travelling a similar route.
          </Text>

          {/* Route confirmation card */}
          <View style={styles.matchCard}>
            <View style={styles.avatarRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarEmoji}>🧑‍🤝‍🧑</Text>
              </View>
              <View>
                <Text style={styles.buddyName}>{buddyName}</Text>
                <Text style={styles.buddyRole}>Commute Companion • Matched</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.routeSection}>
              <Text style={styles.routeLabel}>CONFIRMED ROUTE</Text>
              <View style={styles.routeDisplay}>
                <Text style={styles.station}>{departureStation}</Text>
                <Text style={styles.arrow}>→</Text>
                <Text style={styles.station}>{destinationStation}</Text>
              </View>
            </View>

            <View style={styles.meetupHint}>
              <Text style={styles.meetupIcon}>📍</Text>
              <Text style={styles.meetupText}>
                Meet inside the departure station near the ticket barriers.
              </Text>
            </View>
          </View>

          {/* Primary & Secondary CTAs */}
          <TouchableOpacity
            style={styles.startChatBtn}
            onPress={handleStartChat}
            activeOpacity={0.88}
          >
            <Text style={styles.startChatBtnText}>💬 Start Chatting</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.viewJourneyBtn}
            onPress={handleViewJourney}
            activeOpacity={0.75}
          >
            <Text style={styles.viewJourneyBtnText}>View Journey & Home</Text>
          </TouchableOpacity>

          {/* Privacy footer */}
          <Text style={styles.privacyNote}>
            🔒 Your real phone number and email remain completely private. Messages auto-expire when your commute ends.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BEIGE,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  innerBox: {
    alignItems: 'center',
  },
  celebrationCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: TEAL + '40',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  celebrationEmoji: {
    fontSize: 44,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: DARK,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  buddyHighlight: {
    color: TEAL,
    fontWeight: '800',
  },
  matchCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 20,
    width: '100%',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarEmoji: {
    fontSize: 22,
  },
  buddyName: {
    fontSize: 17,
    fontWeight: '900',
    color: DARK,
  },
  buddyRole: {
    fontSize: 12,
    color: '#10b981',
    fontWeight: '700',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginBottom: 14,
  },
  routeSection: {
    marginBottom: 12,
  },
  routeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  routeDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  station: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
    flex: 1,
  },
  arrow: {
    fontSize: 16,
    fontWeight: '800',
    color: TEAL,
    marginHorizontal: 8,
  },
  meetupHint: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    gap: 8,
  },
  meetupIcon: {
    fontSize: 14,
  },
  meetupText: {
    fontSize: 12,
    color: '#64748b',
    flex: 1,
  },
  startChatBtn: {
    backgroundColor: TEAL,
    width: '100%',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  startChatBtnText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 0.3,
  },
  viewJourneyBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#fff',
    alignItems: 'center',
    marginBottom: 16,
  },
  viewJourneyBtnText: {
    color: '#64748b',
    fontWeight: '800',
    fontSize: 15,
  },
  privacyNote: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 12,
  },
});
