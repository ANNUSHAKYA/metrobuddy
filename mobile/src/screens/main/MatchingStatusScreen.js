import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, Animated, Easing, Modal,
  useWindowDimensions, Alert,
} from 'react-native';
import matchingService, { MATCH_STATUS } from '../../services/matchingService';
import { getLinesForStation } from '../../data/metroStations';
import MatchCard from '../../components/matching/MatchCard';
import NoMatchSuggestions from '../../components/matching/NoMatchSuggestions';
import MatchProfileModal from '../../components/matching/MatchProfileModal';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

export default function MatchingStatusScreen({ route, navigation }) {
  const { journeyData } = route.params || {};

  const departureStation = journeyData?.departureStation || 'Millennium City Centre';
  const destinationStation = journeyData?.destinationStation || 'Rajiv Chowk';
  const formattedTime = journeyData?.formattedTime || 'Leaving now';

  // ─── Screen State ───
  // 'searching' | 'results'
  const [phase, setPhase] = useState('searching');
  const [matches, setMatches] = useState([]);
  const [suggestions, setSuggestions] = useState({ alternativeTimes: [], nearbyStations: [] });
  const [loading, setLoading] = useState(true);
  const [currentWindow, setCurrentWindow] = useState(30);

  // Profile Modal State
  const [selectedProfileMatch, setSelectedProfileMatch] = useState(null);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  // Connection request modal / confirmation state
  const [connectedCommuter, setConnectedCommuter] = useState(null);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  // ─── Route Animation ───
  const trainAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // 1. Start Train moving animation loop
    const trainLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(trainAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(trainAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    trainLoop.start();

    // 2. Radar pulse animation
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.3,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // 3. Load matches from service after 1.8s
    const timer = setTimeout(async () => {
      try {
        const results = await matchingService.findMatchesForJourney({
          currentLocation: journeyData?.currentLocation,
          departureStation,
          destinationStation,
          departureTime: journeyData?.departureTime,
          timeOption: journeyData?.timeOption,
          timeWindowMinutes: currentWindow,
        });
        setMatches(results || []);
        if (results && results.suggestions) {
          setSuggestions(results.suggestions);
        }
        setPhase('results');
        setLoading(false);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }).start();
      } catch (err) {
        setPhase('results');
        setLoading(false);
      }
    }, 1800);

    // Subscribe to realtime acceptance while browsing
    const unsubscribe = matchingService.subscribeToRealtimeEvents((eventType, payload) => {
      if (eventType === 'connection_accepted') {
        console.log('🎉 [MatchingStatus] Connection accepted in realtime!', payload);
        navigation.navigate('MutualMatch', {
          connectionId: payload.connectionId,
          buddyName: payload.userOne?.handle === journeyData?.userHandle ? payload.userTwo?.handle : payload.userOne?.handle || 'Your Buddy',
          departureStation,
          destinationStation,
        });
      }
    });

    return () => {
      trainLoop.stop();
      pulseLoop.stop();
      clearTimeout(timer);
      unsubscribe();
    };
  }, [departureStation, destinationStation, currentWindow]);

  // ─── Handle Expand Search ───
  const handleExpandSearch = async (newWindow = 60) => {
    setCurrentWindow(newWindow);
    setLoading(true);
    try {
      const results = await matchingService.findMatchesForJourney({
        currentLocation: journeyData?.currentLocation,
        departureStation,
        destinationStation,
        departureTime: journeyData?.departureTime,
        timeOption: journeyData?.timeOption,
        timeWindowMinutes: newWindow,
      });
      setMatches(results || []);
      if (results && results.suggestions) {
        setSuggestions(results.suggestions);
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Handle View Profile ───
  const handleViewProfile = (matchItem) => {
    setSelectedProfileMatch(matchItem);
    setProfileModalVisible(true);
  };

  // ─── Handle Connect ───
  const handleConnect = async (commuter) => {
    const targetUserId = commuter.commuterId || commuter.userId || commuter.id;
    await matchingService.sendConnectionRequest(targetUserId, journeyData?.journeyId);
    setMatches((prev) =>
      prev.map((m) =>
        (m.id === commuter.id || m.commuterId === targetUserId || m.userId === targetUserId)
          ? { ...m, connectionStatus: MATCH_STATUS.REQUEST_SENT }
          : m
      )
    );
    setConnectedCommuter(commuter);
    setConfirmModalVisible(true);
  };

  // ─── Handle Skip ───
  const handleSkip = (commuterId) => {
    setMatches((prev) => prev.filter((m) => m.id !== commuterId));
  };

  const departureLines = getLinesForStation(departureStation);
  const destinationLines = getLinesForStation(destinationStation);

  const trainTranslateY = trainAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 80],
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {phase === 'searching' ? 'Finding Buddies' : 'Matching Results'}
        </Text>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.navigate('Home')}>
          <Text style={styles.cancelBtnText}>Done</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* ═══════════════════════════════════════════════════════════
              STEP 6: MATCHING ANIMATION (Finding Metro Buddy)
          ═══════════════════════════════════════════════════════════ */}
          {phase === 'searching' ? (
            <View style={styles.searchingBox}>
              {/* Radar pulse emoji */}
              <Animated.View
                style={[
                  styles.radarPulseCircle,
                  { transform: [{ scale: pulseAnim }] },
                ]}
              >
                <Text style={styles.radarEmoji}>🚇</Text>
              </Animated.View>

              <Text style={styles.searchingTitle}>Finding your Metro Buddy...</Text>
              <Text style={styles.searchingSubtitle}>
                Scanning for commuters travelling a similar Delhi Metro route.
              </Text>

              {/* Animated Metro Route moving between stations */}
              <View style={styles.routeAnimationCard}>
                {/* Departure point */}
                <View style={styles.animStationRow}>
                  <View style={[styles.stationIndicatorCircle, { backgroundColor: '#10b981' }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.animStationLabel}>DEPARTURE STATION</Text>
                    <Text style={styles.animStationName}>{departureStation}</Text>
                  </View>
                </View>

                {/* Moving Metro Train track */}
                <View style={styles.animTrackContainer}>
                  <View style={styles.animTrackLine} />
                  <Animated.View
                    style={[
                      styles.animTrainCar,
                      { transform: [{ translateY: trainTranslateY }] },
                    ]}
                  >
                    <Text style={styles.trainEmoji}>🚆</Text>
                  </Animated.View>
                </View>

                {/* Destination point */}
                <View style={styles.animStationRow}>
                  <View style={[styles.stationIndicatorCircle, { backgroundColor: '#ef4444' }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.animStationLabel}>DESTINATION STATION</Text>
                    <Text style={styles.animStationName}>{destinationStation}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.timeTag}>
                <Text style={styles.timeTagText}>⏰ Travel time: {formattedTime}</Text>
              </View>
            </View>
          ) : (
            /* ═══════════════════════════════════════════════════════════
                STEP 7: MATCHING RESULTS (Match Cards)
            ═══════════════════════════════════════════════════════════ */
            <Animated.View style={[styles.resultsBox, { opacity: fadeAnim }]}>
              {/* Top summary banner */}
              <View style={styles.resultsBanner}>
                <View style={styles.bannerLeft}>
                  <Text style={styles.bannerEmoji}>✨</Text>
                  <View>
                    <Text style={styles.bannerTitle}>People travelling your way</Text>
                    <Text style={styles.bannerSubtitle}>
                      {matches.length} verified commuters found for your route
                    </Text>
                  </View>
                </View>
              </View>

              {/* Route pill */}
              <View style={styles.routePill}>
                <Text style={styles.routePillStation} numberOfLines={1}>{departureStation}</Text>
                <Text style={styles.routePillArrow}>→</Text>
                <Text style={styles.routePillStation} numberOfLines={1}>{destinationStation}</Text>
              </View>

              {/* Match Cards List */}
              {matches.length > 0 ? (
                matches.map((commuter) => (
                  <MatchCard
                    key={commuter.id || commuter.journeyId || commuter.commuterId}
                    match={commuter}
                    onConnect={() => handleConnect(commuter)}
                    onViewProfile={() => handleViewProfile(commuter)}
                    isConnecting={false}
                  />
                ))
              ) : (
                <NoMatchSuggestions
                  suggestions={suggestions}
                  currentWindow={currentWindow}
                  onExpandWindow={handleExpandSearch}
                  onSelectAlternativeTime={(timeSlot) => {
                    matchingService
                      .findMatchesForJourney({
                        currentLocation: journeyData?.currentLocation,
                        departureStation,
                        destinationStation,
                        departureTime: timeSlot,
                        timeWindowMinutes: currentWindow,
                      })
                      .then((res) => {
                        setMatches(res || []);
                        if (res && res.suggestions) setSuggestions(res.suggestions);
                      });
                  }}
                  onSelectNearbyStation={(stName) => {
                    matchingService
                      .findMatchesForJourney({
                        currentLocation: journeyData?.currentLocation,
                        departureStation: stName,
                        destinationStation,
                        departureTime: journeyData?.departureTime,
                        timeWindowMinutes: currentWindow,
                      })
                      .then((res) => {
                        setMatches(res || []);
                        if (res && res.suggestions) setSuggestions(res.suggestions);
                      });
                  }}
                  onChangeRoute={() => navigation.navigate('JourneyCreation')}
                />
              )}

              {/* Privacy Footer */}
              <View style={styles.privacyFooter}>
                <Text style={styles.privacyText}>
                  🛡️ Chat and contact info remain hidden until both commuters accept the connection.
                </Text>
              </View>
            </Animated.View>
          )}

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>

      {/* ═══════════════════════════════════════════════════════════
          STEP 8: CONNECTION REQUEST CONFIRMATION MODAL
      ═══════════════════════════════════════════════════════════ */}
      <Modal
        visible={confirmModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentCard}>
            <View style={styles.modalCheckCircle}>
              <Text style={styles.modalCheckEmoji}>🎉</Text>
            </View>

            <Text style={styles.modalTitle}>Connection request sent</Text>
            <Text style={styles.modalMessage}>
              <Text style={{ fontWeight: '800', color: DARK }}>{connectedCommuter?.name}</Text> will be notified. If they accept, you'll become Metro Buddies.
            </Text>

            <View style={styles.modalRouteSummary}>
              <Text style={styles.modalRouteText}>
                {departureStation} → {destinationStation}
              </Text>
              <Text style={styles.modalTimeText}>
                Leaves around {connectedCommuter?.approxDepartureTime}
              </Text>
            </View>

            {/* Keep browsing button (Does not immediately open private chat) */}
            <TouchableOpacity
              style={styles.keepBrowsingBtn}
              onPress={() => setConfirmModalVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.keepBrowsingBtnText}>Keep browsing</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backHomeLink}
              onPress={() => {
                setConfirmModalVisible(false);
                navigation.navigate('Home');
              }}
            >
              <Text style={styles.backHomeLinkText}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Profile & Safety Modal */}
      <MatchProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        match={selectedProfileMatch}
        onConnect={() => selectedProfileMatch && handleConnect(selectedProfileMatch)}
        onBlock={(targetUserId) => {
          setMatches((prev) => prev.filter((m) => (m.commuterId || m.userId || m.id) !== targetUserId));
        }}
        onReport={() => {
          Alert.alert('Report Commuter', 'Thank you. Safety report submitted.');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BEIGE,
  },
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
  backBtnText: {
    fontSize: 20,
    fontWeight: '700',
    color: DARK,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: DARK,
  },
  cancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: TEAL,
  },
  scroll: {
    paddingBottom: 24,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },

  // ─── STEP 6: SEARCHING STATE ───
  searchingBox: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  radarPulseCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: TEAL + '40',
  },
  radarEmoji: {
    fontSize: 44,
  },
  searchingTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: DARK,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  searchingSubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  routeAnimationCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 16,
  },
  animStationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stationIndicatorCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 14,
  },
  animStationLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
  },
  animStationName: {
    fontSize: 16,
    fontWeight: '800',
    color: DARK,
    marginTop: 2,
  },
  animTrackContainer: {
    height: 100,
    paddingLeft: 7,
    justifyContent: 'flex-start',
    position: 'relative',
    marginVertical: 4,
  },
  animTrackLine: {
    width: 3,
    height: '100%',
    backgroundColor: '#cbd5e1',
    borderRadius: 1.5,
  },
  animTrainCar: {
    position: 'absolute',
    left: -4,
    top: 0,
  },
  trainEmoji: {
    fontSize: 24,
  },
  timeTag: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeTagText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },

  // ─── STEP 7: RESULTS STATE ───
  resultsBox: {
    width: '100%',
  },
  resultsBanner: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerEmoji: {
    fontSize: 28,
    marginRight: 12,
  },
  bannerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: DARK,
  },
  bannerSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  routePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIGHT_TEAL,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: TEAL + '30',
  },
  routePillStation: {
    fontSize: 13,
    fontWeight: '800',
    color: TEAL,
    maxWidth: '42%',
  },
  routePillArrow: {
    fontSize: 14,
    fontWeight: '800',
    color: TEAL,
    marginHorizontal: 8,
  },

  // ─── MATCH CARDS ───
  matchCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  avatarEmoji: {
    fontSize: 26,
  },
  userInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userName: {
    fontSize: 18,
    fontWeight: '900',
    color: DARK,
  },
  matchRateBadge: {
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  matchRateText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803d',
  },
  userTier: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '600',
  },
  matchRouteBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  matchRouteLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  matchRouteStations: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  matchStationText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  matchArrow: {
    fontSize: 14,
    fontWeight: '800',
    color: TEAL,
    marginHorizontal: 6,
  },
  detailsRow: {
    gap: 6,
    marginBottom: 16,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailIcon: {
    fontSize: 13,
    marginRight: 8,
  },
  detailText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  skipBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  connectBtn: {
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
  connectBtnSent: {
    backgroundColor: '#f1f5f9',
    shadowOpacity: 0,
    elevation: 0,
  },
  connectBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
  },
  connectBtnTextSent: {
    color: '#10b981',
  },

  // ─── Empty state ───
  emptyStateBox: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginVertical: 16,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: DARK,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  planNewBtn: {
    backgroundColor: TEAL,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  planNewBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fff',
  },

  // ─── Privacy Footer ───
  privacyFooter: {
    marginTop: 8,
    paddingHorizontal: 12,
  },
  privacyText: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 16,
  },

  // ─── STEP 8: CONFIRMATION MODAL ───
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContentCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  modalCheckCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: TEAL + '40',
  },
  modalCheckEmoji: {
    fontSize: 32,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: DARK,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  modalRouteSummary: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalRouteText: {
    fontSize: 14,
    fontWeight: '800',
    color: DARK,
  },
  modalTimeText: {
    fontSize: 12,
    color: TEAL,
    marginTop: 4,
    fontWeight: '600',
  },
  keepBrowsingBtn: {
    backgroundColor: TEAL,
    width: '100%',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  keepBrowsingBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 16,
  },
  backHomeLink: {
    paddingVertical: 8,
  },
  backHomeLinkText: {
    color: '#64748b',
    fontWeight: '700',
    fontSize: 14,
  },
});
