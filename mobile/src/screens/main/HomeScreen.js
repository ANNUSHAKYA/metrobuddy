import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, useWindowDimensions, RefreshControl,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import matchingService from '../../services/matchingService';
import notificationService from '../../services/notificationService';
import journeyModeService from '../../services/journeyModeService';
import InAppNotificationBanner from '../../components/common/InAppNotificationBanner';
import client from '../../api/client';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

const RECENT_JOURNEYS = [
  {
    id: 'rj_1',
    departure: 'Millennium City Centre',
    destination: 'Rajiv Chowk',
    time: 'Leaving around 6:30 PM',
    line: 'Yellow Line',
    lineColor: '#FFCF20',
    buddyCount: 4,
  },
  {
    id: 'rj_2',
    departure: 'Sikanderpur',
    destination: 'Hauz Khas',
    time: 'Daily morning commute',
    line: 'Yellow Line',
    lineColor: '#FFCF20',
    buddyCount: 3,
  },
  {
    id: 'rj_3',
    departure: 'Noida Sector 18',
    destination: 'Mandi House',
    time: 'Evening return',
    line: 'Blue Line',
    lineColor: '#0070BB',
    buddyCount: 5,
  },
];

export default function HomeScreen({ navigation }) {
  const { user, logout, setAuth, unreadNotifCount } = useAuthStore();
  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  const handle = user?.anonymousHandle || 'Commuter';
  const trustScore = user?.trustScore || 100;

  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [activeConnectionsCount, setActiveConnectionsCount] = useState(0);
  const [activeSession, setActiveSession] = useState(null);
  const [incomingBannerNotif, setIncomingBannerNotif] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingUser, setSwitchingUser] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [reqs, conns, unreadCount, activeSessions] = await Promise.all([
        matchingService.getIncomingRequests().catch(() => []),
        matchingService.getActiveConnections().catch(() => []),
        notificationService.getUnreadCount().catch(() => 0),
        journeyModeService.getActiveSessions().catch(() => []),
      ]);
      setPendingRequestsCount(reqs?.length || 0);
      setActiveConnectionsCount(conns?.length || 0);
      setActiveSession(activeSessions && activeSessions.length > 0 ? activeSessions[0] : null);
    } catch {
      // ignore errors
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    // Subscribe to realtime updates
    const unsubscribeMatching = matchingService.subscribeToRealtimeEvents((eventType) => {
      if (eventType === 'new_request' || eventType === 'connection_accepted') {
        loadData();
      }
    });

    // Subscribe to incoming in-app notifications
    const unsubscribeNotifs = notificationService.subscribeToNotifications((notif) => {
      setIncomingBannerNotif(notif);
      loadData();
    });

    return () => {
      unsubscribeMatching();
      unsubscribeNotifs();
    };
  }, [loadData]);

  const handleStartPlanning = (prefillDeparture = null, prefillDestination = null) => {
    navigation.navigate('JourneyCreation', {
      prefillDeparture,
      prefillDestination,
    });
  };

  // ─── Fast Dev Account Switcher (Step 19: Test with Two Users) ───
  const handleQuickSwitchUser = async (targetPhone, targetHandle) => {
    setSwitchingUser(true);
    try {
      // Request dev OTP
      const res = await client.post('/auth/send-otp', { phone: targetPhone });
      const devOtp = res.data.mockOtp || '123456';
      // Verify immediately
      const verifyRes = await client.post('/auth/verify-otp', {
        identifier: targetPhone,
        otp: devOtp,
      });

      const { token, user: loggedInUser } = verifyRes.data;

      // Update handle if not set
      if (!loggedInUser.anonymousHandle) {
        await client.post('/auth/profile', { token, handle: targetHandle });
        loggedInUser.anonymousHandle = targetHandle;
      }

      setAuth(token, loggedInUser);
      loadData();
    } catch (err) {
      console.warn('Switch user error:', err.message);
    } finally {
      setSwitchingUser(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Floating In-App Real-Time Notification Toast */}
      <InAppNotificationBanner
        notification={incomingBannerNotif}
        onDismiss={() => setIncomingBannerNotif(null)}
        onPress={(notif) => {
          if (notif.type === 'message' || notif.type === 'media') {
            navigation.navigate('Chat', { conversationId: notif.referenceId });
          } else if (notif.type === 'connection_request') {
            navigation.navigate('Requests');
          } else if (notif.type === 'connection_accepted' || notif.type === 'match') {
            navigation.navigate('Matches');
          } else if (notif.referenceType === 'journey') {
            navigation.navigate('JourneyMode', { sessionId: notif.referenceId });
          } else {
            navigation.navigate('Notifications');
          }
        }}
      />

      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* ─── Top Header ─── */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.headerLeft}
              onPress={() => navigation.navigate('Profile')}
              activeOpacity={0.8}
              accessibilityLabel="View your profile"
            >
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>
                  {handle ? handle.charAt(0).toUpperCase() : '🚇'}
                </Text>
              </View>
              <View>
                <Text style={styles.greeting}>Good {getTimeOfDay()},</Text>
                <Text style={styles.handle} numberOfLines={1}>{handle}</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.headerRight}>
              <TouchableOpacity
                style={styles.notifBtn}
                onPress={() => navigation.navigate('Notifications')}
                accessibilityLabel="Open notifications"
                activeOpacity={0.7}
              >
                <Text style={styles.notifIcon}>🔔</Text>
                {unreadNotifCount > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifBadgeText}>
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedIcon}>🛡️</Text>
                <Text style={styles.verifiedText}>{trustScore} Trust</Text>
              </View>
              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={logout}
                accessibilityLabel="Log out"
                activeOpacity={0.7}
              >
                <Text style={styles.logoutIcon}>⏻</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ─── Quick Actions Bar: Requests & Matches ─── */}
          <View style={styles.topActionsRow}>
            {/* Requests Button */}
            <TouchableOpacity
              style={[styles.actionChip, pendingRequestsCount > 0 && styles.actionChipActive]}
              onPress={() => navigation.navigate('Requests')}
              activeOpacity={0.8}
            >
              <Text style={styles.actionChipIcon}>📬</Text>
              <View>
                <Text style={styles.actionChipTitle}>Requests</Text>
                <Text style={styles.actionChipSub}>
                  {pendingRequestsCount > 0 ? `${pendingRequestsCount} new` : 'None pending'}
                </Text>
              </View>
              {pendingRequestsCount > 0 && (
                <View style={styles.badgeCount}>
                  <Text style={styles.badgeCountText}>{pendingRequestsCount}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Matches / Connections Button */}
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => navigation.navigate('Matches')}
              activeOpacity={0.8}
            >
              <Text style={styles.actionChipIcon}>🧑‍🤝‍🧑</Text>
              <View>
                <Text style={styles.actionChipTitle}>My Buddies</Text>
                <Text style={styles.actionChipSub}>
                  {activeConnectionsCount > 0 ? `${activeConnectionsCount} connected` : 'View matches'}
                </Text>
              </View>
              <Text style={styles.actionChipArrow}>›</Text>
            </TouchableOpacity>
          </View>

          {/* ─── LIVE COMMUTE BANNER (If journey session in progress) ─── */}
          {activeSession && (
            <TouchableOpacity
              style={styles.liveCommuteBanner}
              onPress={() => navigation.navigate('JourneyMode', { sessionId: activeSession.id })}
              activeOpacity={0.88}
            >
              <View style={styles.liveBannerHeader}>
                <View style={styles.livePulseDot} />
                <Text style={styles.liveBannerTag}>LIVE COMMUTE</Text>
                <Text style={styles.liveStatusText}>
                  {activeSession.status === 'ready_to_start' ? 'Ready to Board' : activeSession.status === 'at_station' ? 'At Station' : 'In Progress'}
                </Text>
              </View>
              <Text style={styles.liveRouteText}>
                {activeSession.departureStation} → {activeSession.destinationStation}
              </Text>
              <View style={styles.liveBtnRow}>
                <Text style={styles.liveOpenText}>Open Journey Mode ›</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* ─── STEP 2 HERO CARD: "Where are you travelling today?" ─── */}
          <View style={styles.heroCard}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeEmoji}>🚇</Text>
              <Text style={styles.heroBadgeText}>METRO BUDDY COMMUTE</Text>
            </View>

            <Text style={styles.heroTitle}>Where are you travelling today?</Text>
            <Text style={styles.heroSubtitle}>
              Find trusted commuters travelling on your exact Delhi Metro route.
            </Text>

            {/* Visual Route Flow */}
            <View style={styles.routeVisualContainer}>
              {/* Step 1: Location */}
              <View style={styles.routeNode}>
                <View style={styles.nodeIconBg}>
                  <Text style={styles.nodeEmoji}>📍</Text>
                </View>
                <View style={styles.nodeInfo}>
                  <Text style={styles.nodeLabel}>CURRENT LOCATION</Text>
                  <Text style={styles.nodeValue}>Nearby your station or area</Text>
                </View>
              </View>

              {/* Vertical connector track */}
              <View style={styles.routeConnector}>
                <View style={styles.trackLine} />
              </View>

              {/* Step 2: Departure */}
              <View style={styles.routeNode}>
                <View style={[styles.nodeIconBg, { backgroundColor: '#fef3c7' }]}>
                  <Text style={styles.nodeEmoji}>🟡</Text>
                </View>
                <View style={styles.nodeInfo}>
                  <Text style={styles.nodeLabel}>DEPARTURE METRO STATION</Text>
                  <Text style={styles.nodePlaceholder}>e.g. Millennium City Centre</Text>
                </View>
              </View>

              {/* Vertical connector track */}
              <View style={styles.routeConnector}>
                <View style={styles.trackLine} />
              </View>

              {/* Step 3: Destination */}
              <View style={styles.routeNode}>
                <View style={[styles.nodeIconBg, { backgroundColor: '#fee2e2' }]}>
                  <Text style={styles.nodeEmoji}>🏁</Text>
                </View>
                <View style={styles.nodeInfo}>
                  <Text style={styles.nodeLabel}>DESTINATION METRO STATION</Text>
                  <Text style={styles.nodePlaceholder}>e.g. Rajiv Chowk (CP)</Text>
                </View>
              </View>
            </View>

            {/* Primary Action Button */}
            <TouchableOpacity
              style={styles.findBuddyBtn}
              onPress={() => handleStartPlanning()}
              activeOpacity={0.88}
            >
              <Text style={styles.findBuddyBtnText}>Find My Metro Buddy  →</Text>
            </TouchableOpacity>
          </View>

          {/* ─── My Active Journey / Quick Plan Banner ─── */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>My Journey</Text>
            <TouchableOpacity onPress={() => handleStartPlanning()}>
              <Text style={styles.sectionAction}>+ Plan New</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.activeJourneyCard}
            onPress={() => handleStartPlanning('Millennium City Centre', 'Rajiv Chowk')}
            activeOpacity={0.8}
          >
            <View style={styles.activeJourneyLeft}>
              <View style={styles.activeDot} />
              <View>
                <Text style={styles.activeJourneyTitle}>Daily Commute Route</Text>
                <Text style={styles.activeJourneyRoute}>Millennium City Centre → Rajiv Chowk</Text>
                <Text style={styles.activeJourneyMeta}>Yellow Line • Live Supabase matching</Text>
              </View>
            </View>
            <View style={styles.quickStartBtn}>
              <Text style={styles.quickStartText}>Quick Match</Text>
            </View>
          </TouchableOpacity>

          {/* ─── Recent Journeys ─── */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Journeys</Text>
          </View>

          <View style={styles.recentList}>
            {RECENT_JOURNEYS.map((rj) => (
              <TouchableOpacity
                key={rj.id}
                style={styles.recentCard}
                onPress={() => handleStartPlanning(rj.departure, rj.destination)}
                activeOpacity={0.75}
              >
                <View style={styles.recentHeader}>
                  <View style={[styles.lineDot, { backgroundColor: rj.lineColor }]} />
                  <Text style={styles.recentLineName}>{rj.line}</Text>
                  <Text style={styles.recentTime}>{rj.time}</Text>
                </View>
                <Text style={styles.recentRouteText}>
                  {rj.departure} <Text style={{ color: TEAL }}>→</Text> {rj.destination}
                </Text>
                <View style={styles.recentFooter}>
                  <Text style={styles.recentBuddies}>👥 {rj.buddyCount} active commuters</Text>
                  <Text style={styles.recentReorder}>Tap to match ›</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* ─── Two-User Quick Testing Switcher (Development Only) ─── */}
          {typeof __DEV__ !== 'undefined' && __DEV__ && (
            <View style={styles.devTestCard}>
              <Text style={styles.devTestLabel}>🛠️ DEVELOPER TESTING SWITCHER</Text>
              <Text style={styles.devTestDesc}>
                Quickly toggle test accounts to verify request & mutual acceptance on emulator:
              </Text>
              <View style={styles.devTestButtonsRow}>
                <TouchableOpacity
                  style={[styles.devUserBtn, handle === 'Alex' && styles.devUserBtnCurrent]}
                  onPress={() => handleQuickSwitchUser('+919810011111', 'Alex')}
                  disabled={switchingUser}
                >
                  <Text style={styles.devUserBtnText}>🧑‍💻 Alex (User A)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.devUserBtn, handle === 'Priya' && styles.devUserBtnCurrent]}
                  onPress={() => handleQuickSwitchUser('+919810022222', 'Priya')}
                  disabled={switchingUser}
                >
                  <Text style={styles.devUserBtnText}>👩‍🔬 Priya (User B)</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ─── Safety & Anonymity Guarantee ─── */}
          <View style={styles.safetyBox}>
            <Text style={styles.safetyIcon}>🔒</Text>
            <View style={styles.safetyContent}>
              <Text style={styles.safetyHeading}>Private & Anonymous Matching</Text>
              <Text style={styles.safetyDesc}>
                We never share your phone number, real name, or exact GPS coordinates. Connections only open after mutual consent.
              </Text>
            </View>
          </View>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function getTimeOfDay() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BEIGE,
  },
  scroll: {
    paddingBottom: 24,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },

  // ─── Header ───
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    marginTop: 4,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TEAL,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
  },
  greeting: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
  },
  handle: {
    fontSize: 26,
    fontWeight: '900',
    color: DARK,
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  verifiedIcon: {
    fontSize: 12,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '800',
    color: TEAL,
  },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  logoutIcon: {
    fontSize: 16,
    color: '#64748b',
  },
  notifBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    position: 'relative',
  },
  notifIcon: { fontSize: 17 },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#ef4444',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  notifBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },

  // ─── Top Actions Row ───
  topActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  actionChip: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  actionChipActive: {
    borderColor: TEAL,
    backgroundColor: LIGHT_TEAL,
  },
  actionChipIcon: {
    fontSize: 20,
  },
  actionChipTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: DARK,
  },
  actionChipSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  badgeCount: {
    backgroundColor: '#ef4444',
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 'auto',
  },
  badgeCountText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  actionChipArrow: {
    fontSize: 18,
    color: '#cbd5e1',
    marginLeft: 'auto',
  },

  // ─── LIVE COMMUTE BANNER ───
  liveCommuteBanner: {
    backgroundColor: '#0f766e',
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    shadowColor: '#0f766e',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  liveBannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  livePulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ade80' },
  liveBannerTag: { color: '#99f6e4', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  liveStatusText: { color: '#fff', fontSize: 12, fontWeight: '700', marginLeft: 'auto' },
  liveRouteText: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 12 },
  liveBtnRow: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  liveOpenText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // ─── HERO CARD ───
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 22,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LIGHT_TEAL,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 12,
    gap: 6,
  },
  heroBadgeEmoji: {
    fontSize: 14,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: TEAL,
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: DARK,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  heroSubtitle: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 19,
    marginBottom: 18,
  },

  // ─── Visual Route Flow in Card ───
  routeVisualContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  routeNode: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nodeIconBg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  nodeEmoji: {
    fontSize: 14,
  },
  nodeInfo: {
    flex: 1,
  },
  nodeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  nodeValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 1,
  },
  nodePlaceholder: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 1,
  },
  routeConnector: {
    paddingLeft: 15,
    height: 16,
    justifyContent: 'center',
  },
  trackLine: {
    width: 2,
    height: 16,
    backgroundColor: '#cbd5e1',
  },

  // ─── Primary CTA Button ───
  findBuddyBtn: {
    backgroundColor: TEAL,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  findBuddyBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 0.3,
  },

  // ─── Section Headers ───
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '700',
    color: TEAL,
  },

  // ─── Active Journey Card ───
  activeJourneyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  activeJourneyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  activeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10b981',
    marginRight: 12,
  },
  activeJourneyTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#10b981',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  activeJourneyRoute: {
    fontSize: 14,
    fontWeight: '800',
    color: DARK,
    marginTop: 2,
  },
  activeJourneyMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  quickStartBtn: {
    backgroundColor: LIGHT_TEAL,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TEAL + '40',
  },
  quickStartText: {
    fontSize: 12,
    fontWeight: '800',
    color: TEAL,
  },

  // ─── Recent Journeys List ───
  recentList: {
    gap: 10,
    marginBottom: 24,
  },
  recentCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  lineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  recentLineName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginRight: 8,
  },
  recentTime: {
    fontSize: 11,
    color: '#94a3b8',
  },
  recentRouteText: {
    fontSize: 15,
    fontWeight: '800',
    color: DARK,
    marginBottom: 6,
  },
  recentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f8fafc',
  },
  recentBuddies: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  recentReorder: {
    fontSize: 12,
    color: TEAL,
    fontWeight: '700',
  },

  // ─── Developer Testing Switcher ───
  devTestCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  devTestLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7c3aed',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  devTestDesc: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 10,
  },
  devTestButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  devUserBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  devUserBtnCurrent: {
    backgroundColor: '#ede9fe',
    borderColor: '#7c3aed',
  },
  devUserBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },

  // ─── Safety Guarantee Box ───
  safetyBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderLeftWidth: 4,
    borderLeftColor: TEAL,
    marginBottom: 10,
  },
  safetyIcon: {
    fontSize: 22,
    marginRight: 12,
    marginTop: 2,
  },
  safetyContent: {
    flex: 1,
  },
  safetyHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: DARK,
    marginBottom: 3,
  },
  safetyDesc: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 18,
  },
});
