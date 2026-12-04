import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  useWindowDimensions,
  RefreshControl,
  Alert,
} from 'react-native';
import chatService from '../../services/chatService';
import matchingService, { MATCH_STATUS } from '../../services/matchingService';
import { blockUser, reportUser } from '../../services/profileService';
import { useAuthStore } from '../../store/useAuthStore';
import MatchCard from '../../components/matching/MatchCard';
import MatchFilterBar from '../../components/matching/MatchFilterBar';
import NoMatchSuggestions from '../../components/matching/NoMatchSuggestions';
import MatchProfileModal from '../../components/matching/MatchProfileModal';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const MUTED = '#64748b';
const LIGHT_TEAL = '#f0fdfa';

export default function MatchesScreen({ navigation, route }) {
  const currentUser = useAuthStore((state) => state.user);

  // Segmented tab: 'discover' | 'buddies'
  const [activeTab, setActiveTab] = useState(route.params?.initialTab || 'discover');

  // Discover state
  const [activeJourney, setActiveJourney] = useState(null);
  const [matches, setMatches] = useState([]);
  const [suggestions, setSuggestions] = useState({ alternativeTimes: [], nearbyStations: [] });
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [connectingCommuterId, setConnectingCommuterId] = useState(null);

  // Filters & Search options
  const [sortBy, setSortBy] = useState('best_match');
  const [sameDestinationOnly, setSameDestinationOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [timeWindow, setTimeWindow] = useState(30);

  // Profile modal state
  const [selectedProfileMatch, setSelectedProfileMatch] = useState(null);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  // Buddies / Conversations state
  const [conversations, setConversations] = useState([]);
  const [loadingBuddies, setLoadingBuddies] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  // ─── Fetch Active Journey & Matches ───
  const fetchDiscoveryMatches = useCallback(
    async (overrideParams = {}) => {
      setLoadingMatches(true);
      try {
        const journey = await matchingService.getMyActiveJourney();
        setActiveJourney(journey);

        const depStation = overrideParams.departureStation || journey?.departureStation || 'Millennium City Centre';
        const destStation = overrideParams.destinationStation || journey?.destinationStation || 'Rajiv Chowk';
        const depTime = overrideParams.departureTime || journey?.departureTime;

        const results = await matchingService.findMatchesForJourney({
          departureStation: depStation,
          destinationStation: destStation,
          departureTime: depTime,
          timeWindowMinutes: overrideParams.timeWindow || timeWindow,
          sortBy: overrideParams.sortBy || sortBy,
          sameDestinationOnly:
            overrideParams.sameDestinationOnly !== undefined
              ? overrideParams.sameDestinationOnly
              : sameDestinationOnly,
          verifiedOnly:
            overrideParams.verifiedOnly !== undefined ? overrideParams.verifiedOnly : verifiedOnly,
        });

        setMatches(results || []);
        if (results && results.suggestions) {
          setSuggestions(results.suggestions);
        }
      } catch (err) {
        console.warn('Error fetching discovery matches:', err.message);
      } finally {
        setLoadingMatches(false);
      }
    },
    [timeWindow, sortBy, sameDestinationOnly, verifiedOnly]
  );

  // ─── Fetch Buddies / Conversations ───
  const fetchConversations = useCallback(async () => {
    setLoadingBuddies(true);
    try {
      const data = await chatService.getConversations();
      setConversations(data || []);
    } catch (err) {
      console.warn('Error fetching conversations:', err.message);
    } finally {
      setLoadingBuddies(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDiscoveryMatches();
    fetchConversations();

    // Subscribe to realtime matching events
    const unsub = matchingService.subscribeToRealtimeEvents((eventType) => {
      if (eventType === 'connection_accepted') {
        fetchConversations();
        fetchDiscoveryMatches();
      }
    });

    return () => {
      unsub();
    };
  }, [fetchDiscoveryMatches, fetchConversations]);

  // ─── Connect Action ───
  const handleConnect = async (matchItem) => {
    const commuterId = matchItem.commuterId || matchItem.userId;
    setConnectingCommuterId(commuterId);
    try {
      await matchingService.sendConnectionRequest(commuterId, matchItem.journeyId);
      setMatches((prev) =>
        prev.map((m) =>
          (m.commuterId || m.userId) === commuterId
            ? { ...m, connectionStatus: 'request_sent' }
            : m
        )
      );
      Alert.alert(
        'Request Sent! 🚇',
        `Your connection request was sent to ${matchItem.handle || 'this commuter'}. You will be connected as soon as they accept.`
      );
    } catch (err) {
      Alert.alert('Connection Request', err.message || 'Failed to send request');
    } finally {
      setConnectingCommuterId(null);
    }
  };

  // ─── Cancel Request Action ───
  const handleCancelRequest = async (matchItem) => {
    const commuterId = matchItem.commuterId || matchItem.userId;
    try {
      await matchingService.cancelConnectionRequest(matchItem.id, commuterId);
      setMatches((prev) =>
        prev.map((m) =>
          (m.commuterId || m.userId) === commuterId
            ? { ...m, connectionStatus: null }
            : m
        )
      );
    } catch (err) {
      Alert.alert('Notice', 'Unable to cancel request at this time.');
    }
  };

  // ─── View Profile Action ───
  const handleViewProfile = (matchItem) => {
    setSelectedProfileMatch(matchItem);
    setProfileModalVisible(true);
  };

  // ─── Block Action from Profile ───
  const handleBlockUser = async (targetUserId) => {
    try {
      if (currentUser?.id) {
        await blockUser(currentUser.id, targetUserId);
      }
      setMatches((prev) => prev.filter((m) => (m.commuterId || m.userId) !== targetUserId));
      Alert.alert('User Blocked', 'This commuter will no longer appear in your searches.');
    } catch (err) {
      Alert.alert('Block Error', err.message || 'Failed to block user');
    }
  };

  // ─── Report Action from Profile ───
  const handleReportUser = (matchItem) => {
    const targetUserId = matchItem.commuterId || matchItem.userId;
    Alert.alert(
      'Report Commuter',
      `Please select the primary reason for reporting ${matchItem.handle || 'this commuter'}:`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Inappropriate Conduct',
          onPress: () => submitReport(targetUserId, 'inappropriate_behavior', 'Inappropriate conduct in discovery'),
        },
        {
          text: 'Suspected Spam / Bot',
          onPress: () => submitReport(targetUserId, 'spam_or_solicitation', 'Suspected spam profile'),
        },
        {
          text: 'Safety Concern',
          style: 'destructive',
          onPress: () => submitReport(targetUserId, 'safety_concern', 'Safety concern raised by user'),
        },
      ]
    );
  };

  const submitReport = async (reportedUserId, category, description) => {
    try {
      if (currentUser?.id) {
        await reportUser(currentUser.id, {
          reportedUserId,
          category,
          description,
        });
      }
      Alert.alert('Report Submitted', 'Thank you. Our Safety Team will inspect this report.');
    } catch (err) {
      Alert.alert('Report Error', 'Failed to submit report. Please try again.');
    }
  };

  // ─── Open Chat with Buddy ───
  const handleOpenChat = (item) => {
    navigation.navigate('Chat', {
      conversationId: item.conversationId || item.id,
      connectionId: item.connectionId,
      buddyHandle: item.buddy?.handle || item.buddyName || 'Metro Buddy',
      buddyAvatar: item.buddy?.avatar || item.buddyAvatar || '🧑‍🤝‍🧑',
      departureStation: item.departureStation,
      destinationStation: item.destinationStation,
    });
  };

  const formatMessageTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const totalUnreadBuddies = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

      {/* Main Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Metro Commuters</Text>
        <TouchableOpacity
          style={styles.planIconBtn}
          onPress={() => navigation.navigate('JourneyCreation')}
        >
          <Text style={styles.planIconText}>➕ Plan</Text>
        </TouchableOpacity>
      </View>

      {/* Segmented Control Tabs */}
      <View style={styles.segmentedContainer}>
        <TouchableOpacity
          style={[styles.segmentBtn, activeTab === 'discover' && styles.segmentBtnActive]}
          onPress={() => setActiveTab('discover')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, activeTab === 'discover' && styles.segmentTextActive]}>
            🔍 Discover Matches {matches.length > 0 ? `(${matches.length})` : ''}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.segmentBtn, activeTab === 'buddies' && styles.segmentBtnActive]}
          onPress={() => setActiveTab('buddies')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, activeTab === 'buddies' && styles.segmentTextActive]}>
            💬 My Buddies {totalUnreadBuddies > 0 ? `(● ${totalUnreadBuddies})` : `(${conversations.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* TAB 1: DISCOVER MATCHES */}
      {activeTab === 'discover' ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchDiscoveryMatches().then(() => setRefreshing(false));
              }}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>
            {/* Active Route Header Banner */}
            {activeJourney ? (
              <View style={styles.activeRouteBanner}>
                <View style={styles.routeHeaderTop}>
                  <View style={styles.activeBadge}>
                    <View style={styles.activeDot} />
                    <Text style={styles.activeBadgeText}>ACTIVE ROUTE</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('JourneyCreation')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.changeRouteLink}>Change ✏️</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.activeRouteText}>
                  {activeJourney.departureStation} ➔ {activeJourney.destinationStation}
                </Text>
                <Text style={styles.activeRouteSub}>
                  Searching within {timeWindow} min window for today's commute
                </Text>
              </View>
            ) : (
              <View style={styles.noRouteBanner}>
                <Text style={styles.noRouteTitle}>No Active Journey Planned</Text>
                <Text style={styles.noRouteSubtitle}>
                  Plan a trip on Delhi Metro to discover matching commuters.
                </Text>
                <TouchableOpacity
                  style={styles.planJourneyCta}
                  onPress={() => navigation.navigate('JourneyCreation')}
                >
                  <Text style={styles.planJourneyCtaText}>Plan Metro Journey 🚇</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Filter and Sort Bar */}
            <MatchFilterBar
              sortBy={sortBy}
              onSortChange={(val) => {
                setSortBy(val);
                fetchDiscoveryMatches({ sortBy: val });
              }}
              sameDestinationOnly={sameDestinationOnly}
              onToggleSameDestination={() => {
                const nextVal = !sameDestinationOnly;
                setSameDestinationOnly(nextVal);
                fetchDiscoveryMatches({ sameDestinationOnly: nextVal });
              }}
              verifiedOnly={verifiedOnly}
              onToggleVerifiedOnly={() => {
                const nextVal = !verifiedOnly;
                setVerifiedOnly(nextVal);
                fetchDiscoveryMatches({ verifiedOnly: nextVal });
              }}
              timeWindow={timeWindow}
              onTimeWindowChange={(val) => {
                setTimeWindow(val);
                fetchDiscoveryMatches({ timeWindow: val });
              }}
            />

            {/* Content List */}
            {loadingMatches ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={TEAL} />
                <Text style={styles.loadingText}>Finding compatible commuters...</Text>
              </View>
            ) : matches.length > 0 ? (
              <View style={styles.matchesList}>
                <Text style={styles.matchesCountHeader}>
                  {matches.length} Commuter{matches.length > 1 ? 's' : ''} on Your Route
                </Text>
                {matches.map((item) => (
                  <MatchCard
                    key={item.id || item.journeyId || item.commuterId}
                    match={item}
                    onConnect={handleConnect}
                    onCancelRequest={handleCancelRequest}
                    onViewProfile={handleViewProfile}
                    isConnecting={connectingCommuterId === (item.commuterId || item.userId)}
                  />
                ))}
              </View>
            ) : (
              <NoMatchSuggestions
                suggestions={suggestions}
                currentWindow={timeWindow}
                onExpandWindow={(newWindow) => {
                  setTimeWindow(newWindow);
                  fetchDiscoveryMatches({ timeWindow: newWindow });
                }}
                onSelectAlternativeTime={(timeSlot) => {
                  fetchDiscoveryMatches({ departureTime: timeSlot });
                }}
                onSelectNearbyStation={(stationName) => {
                  fetchDiscoveryMatches({ departureStation: stationName });
                }}
                onChangeRoute={() => navigation.navigate('JourneyCreation')}
              />
            )}

            <View style={{ height: 32 }} />
          </View>
        </ScrollView>
      ) : (
        /* TAB 2: MY BUDDIES (ACTIVE CONVERSATIONS) */
        <ScrollView
          contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchConversations();
              }}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>
            <Text style={styles.subtitle}>
              Active mutual connections for your Delhi Metro commutes.
            </Text>

            {loadingBuddies ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={TEAL} />
                <Text style={styles.loadingText}>Loading buddies...</Text>
              </View>
            ) : conversations.length > 0 ? (
              conversations.map((item) => {
                const buddyName = item.buddy?.handle || item.buddyName || 'Metro Buddy';
                const avatar = item.buddy?.avatar || item.buddyAvatar || '🧑‍🤝‍🧑';
                const unread = item.unreadCount || 0;
                const hasLastMsg = !!item.lastMessage?.content;
                const lastMsgText = item.lastMessage?.content || 'Say hello to your Metro Buddy!';
                const lastMsgTime = item.lastMessage?.createdAt
                  ? formatMessageTime(item.lastMessage.createdAt)
                  : '';

                return (
                  <View key={item.id || item.conversationId} style={styles.connectionCard}>
                    <View style={styles.cardHeader}>
                      <View style={styles.avatarBox}>
                        <Text style={styles.avatarEmoji}>{avatar}</Text>
                      </View>

                      <View style={styles.headerInfo}>
                        <View style={styles.nameRow}>
                          <Text style={styles.buddyName}>{buddyName}</Text>
                          <View style={styles.statusBadge}>
                            <View style={styles.statusDot} />
                            <Text style={styles.statusText}>Connected</Text>
                          </View>
                        </View>

                        <Text style={styles.routeText} numberOfLines={1}>
                          {item.departureStation} → {item.destinationStation}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.lastMsgBox}>
                      <View style={styles.lastMsgLeft}>
                        <Text
                          style={[
                            styles.lastMsgText,
                            unread > 0 && styles.lastMsgTextUnread,
                            !hasLastMsg && styles.lastMsgPlaceholder,
                          ]}
                          numberOfLines={1}
                        >
                          {lastMsgText}
                        </Text>
                      </View>

                      <View style={styles.lastMsgRight}>
                        {lastMsgTime ? <Text style={styles.timeTag}>{lastMsgTime}</Text> : null}
                        {unread > 0 ? (
                          <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>● {unread}</Text>
                          </View>
                        ) : (
                          <Text style={styles.chatArrow}>›</Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.cardActionsRow}>
                      <TouchableOpacity
                        style={styles.cardActionBtn}
                        onPress={() => handleOpenChat(item)}
                      >
                        <Text style={styles.cardActionBtnText}>💬 Chat</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.cardActionBtn, styles.cardActionBtnPrimary]}
                        onPress={() =>
                          navigation.navigate('JourneyDetails', {
                            connectionId: item.connectionId || item.id,
                          })
                        }
                      >
                        <Text style={[styles.cardActionBtnText, styles.cardActionBtnPrimaryText]}>
                          🚇 Journey Mode
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyEmoji}>🤝</Text>
                <Text style={styles.emptyTitle}>No connections yet</Text>
                <Text style={styles.emptySubtitle}>
                  Check the Discover tab to connect with active metro travelers!
                </Text>
                <TouchableOpacity
                  style={styles.findBuddiesBtn}
                  onPress={() => setActiveTab('discover')}
                >
                  <Text style={styles.findBuddiesBtnText}>Discover Commuters</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={{ height: 32 }} />
          </View>
        </ScrollView>
      )}

      {/* Profile & Trust Inspection Modal */}
      <MatchProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        match={selectedProfileMatch}
        onConnect={handleConnect}
        onBlock={handleBlockUser}
        onReport={handleReportUser}
        isConnecting={connectingCommuterId === (selectedProfileMatch?.commuterId || selectedProfileMatch?.userId)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#ffffff',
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
  planIconBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#ccfbf1',
  },
  planIconText: { fontSize: 12, fontWeight: '700', color: TEAL },

  segmentedContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
  segmentBtnActive: {
    backgroundColor: TEAL,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  segmentTextActive: {
    color: '#ffffff',
  },

  scroll: { paddingBottom: 24 },
  content: { paddingHorizontal: 16, paddingTop: 14 },
  subtitle: { fontSize: 13, color: '#64748b', marginBottom: 16 },

  activeRouteBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  routeHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  changeRouteLink: {
    fontSize: 12,
    fontWeight: '700',
    color: TEAL,
  },
  activeRouteText: {
    fontSize: 15,
    fontWeight: '800',
    color: DARK,
    marginBottom: 3,
  },
  activeRouteSub: {
    fontSize: 12,
    color: MUTED,
  },

  noRouteBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  noRouteTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: DARK,
    marginBottom: 4,
  },
  noRouteSubtitle: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    marginBottom: 12,
  },
  planJourneyCta: {
    backgroundColor: TEAL,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  planJourneyCtaText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  matchesList: {
    marginTop: 10,
  },
  matchesCountHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  loadingBox: { paddingVertical: 48, alignItems: 'center' },
  loadingText: { marginTop: 12, fontSize: 14, color: '#64748b', fontWeight: '600' },

  connectionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatarBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarEmoji: { fontSize: 24 },
  headerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  buddyName: { fontSize: 16, fontWeight: '800', color: DARK },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 5,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981' },
  statusText: { fontSize: 11, fontWeight: '800', color: '#10b981' },
  routeText: { fontSize: 13, fontWeight: '600', color: '#475569' },

  lastMsgBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  lastMsgLeft: { flex: 1, marginRight: 10 },
  lastMsgText: { fontSize: 13, color: '#64748b' },
  lastMsgTextUnread: { color: DARK, fontWeight: '700' },
  lastMsgPlaceholder: { color: '#94a3b8', fontStyle: 'italic' },
  lastMsgRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeTag: { fontSize: 11, color: '#94a3b8' },
  unreadBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#86efac',
  },
  unreadBadgeText: { fontSize: 11, fontWeight: '800', color: '#15803d' },
  chatArrow: { fontSize: 18, color: '#cbd5e1', fontWeight: '800' },

  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyEmoji: { fontSize: 44, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: DARK, marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 18, marginBottom: 18 },
  findBuddiesBtn: {
    backgroundColor: TEAL,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  findBuddiesBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },

  cardActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  cardActionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  cardActionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
  },
  cardActionBtnPrimary: {
    backgroundColor: TEAL,
  },
  cardActionBtnPrimaryText: {
    color: '#fff',
  },
});
