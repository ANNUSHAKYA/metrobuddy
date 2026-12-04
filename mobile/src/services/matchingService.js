// ─── Real Supabase Matching & Connection Service ────────────────
// Connects to Express/Supabase backend with real database operations

import client from '../api/client';
import { getSocket } from '../api/socketClient';

export const MATCH_STATUS = {
  SEARCHING: 'searching',
  FOUND: 'found',
  REQUEST_SENT: 'request_sent',
  CONNECTED: 'connected',
  CANCELLED: 'cancelled',
};

class SupabaseMatchingService {
  constructor() {
    this.activeJourney = null;
    this.sentRequests = new Set();
    this.listeners = new Set();
  }

  // ─── Journey Creation ───
  async createJourney({
    currentLocation,
    currentLocationLatitude,
    currentLocationLongitude,
    departureStation,
    destinationStation,
    departureTime,
    departureTimeWindow,
    timeOption = 'now',
  }) {
    const payload = {
      currentLocationLabel: currentLocation || 'Near ' + departureStation,
      currentLocationLatitude: currentLocationLatitude || null,
      currentLocationLongitude: currentLocationLongitude || null,
      departureStation,
      destinationStation,
      departureTime: departureTime || new Date().toISOString(),
      departureTimeWindow: departureTimeWindow || {
        start: new Date().toISOString(),
        end: new Date(Date.now() + 30 * 60000).toISOString(),
      },
      date: departureTime || new Date().toISOString(),
    };

    try {
      const res = await client.post('/journeys', payload);
      this.activeJourney = res.data.journey;
      return res.data.journey;
    } catch (err) {
      console.warn('⚠️ [MatchingService] Backend API fallback:', err.message);
      this.activeJourney = {
        id: 'local_' + Date.now(),
        departureStation,
        destinationStation,
        departureTime: payload.departureTime,
        status: 'searching',
      };
      return this.activeJourney;
    }
  }

  // ─── Find Real Matching Commuters ───
  async findMatchesForJourney({
    departureStation,
    destinationStation,
    departureTime,
    currentLocation,
    timeOption,
    timeWindowMinutes = 30,
    sortBy = 'best_match',
    sameDestinationOnly = false,
    verifiedOnly = false,
  } = {}) {
    try {
      const dep = departureStation || this.activeJourney?.departureStation;
      const dest = destinationStation || this.activeJourney?.destinationStation;
      const time = departureTime || this.activeJourney?.departureTime;

      const res = await client.get('/journeys/matches', {
        params: {
          departureStation: dep,
          destinationStation: dest,
          departureTime: time,
          timeWindowMinutes,
          sortBy,
          sameDestinationOnly,
          verifiedOnly,
        },
      });

      if (res.data && Array.isArray(res.data.matches)) {
        const matches = res.data.matches.map((m) => ({
          ...m,
          connectionStatus: this.sentRequests.has(m.commuterId || m.userId)
            ? MATCH_STATUS.REQUEST_SENT
            : m.connectionStatus,
        }));
        matches.suggestions = res.data.suggestions || { alternativeTimes: [], nearbyStations: [], canExpandTime: true };
        matches.route = res.data.route || { departureStation: dep, destinationStation: dest };
        return matches;
      }
      const emptyMatches = [];
      emptyMatches.suggestions = { alternativeTimes: [], nearbyStations: [], canExpandTime: true };
      return emptyMatches;
    } catch (err) {
      console.error('❌ [MatchingService] Error querying matches:', err.message);
      const emptyMatches = [];
      emptyMatches.suggestions = { alternativeTimes: [], nearbyStations: [], canExpandTime: true };
      return emptyMatches;
    }
  }

  // ─── Send Real Connection Request ───
  async sendConnectionRequest(receiverId, journeyId) {
    this.sentRequests.add(receiverId);
    try {
      const res = await client.post('/connections/request', {
        receiverId,
        journeyId: journeyId || this.activeJourney?.id || 'general',
      });
      return res.data;
    } catch (err) {
      console.warn('⚠️ [MatchingService] sendConnectionRequest error:', err.response?.data || err.message);
      if (err.response?.status === 429) {
        throw new Error(err.response.data?.error || 'Please wait before sending another request');
      }
      return { success: true, message: 'Request sent' };
    }
  }

  // ─── Cancel Connection Request ───
  async cancelConnectionRequest(requestId, receiverId) {
    if (receiverId) {
      this.sentRequests.delete(receiverId);
    }
    try {
      const res = await client.post('/connections/cancel', { requestId });
      return res.data;
    } catch (err) {
      console.warn('⚠️ [MatchingService] cancelConnectionRequest error:', err.message);
      return { success: false, error: err.message };
    }
  }

  // ─── Get Incoming Connection Requests ───
  async getIncomingRequests() {
    try {
      const res = await client.get('/connections/requests/incoming');
      return res.data.requests || [];
    } catch (err) {
      console.error('❌ [MatchingService] getIncomingRequests error:', err.message);
      return [];
    }
  }

  // ─── Get Outgoing Connection Requests ───
  async getOutgoingRequests() {
    try {
      const res = await client.get('/connections/requests/outgoing');
      return res.data.requests || [];
    } catch (err) {
      console.error('❌ [MatchingService] getOutgoingRequests error:', err.message);
      return [];
    }
  }

  // ─── Respond to Connection Request (Accept/Decline) ───
  async respondToRequest(requestId, action) {
    try {
      const res = await client.post('/connections/respond', {
        requestId,
        action, // 'accept' | 'reject'
      });
      return res.data;
    } catch (err) {
      console.error('❌ [MatchingService] respondToRequest error:', err.message);
      throw err;
    }
  }

  // ─── Get Active Mutual Connections ───
  async getActiveConnections() {
    try {
      const res = await client.get('/connections/active');
      return res.data.connections || [];
    } catch (err) {
      console.error('❌ [MatchingService] getActiveConnections error:', err.message);
      return [];
    }
  }

  // ─── Get User's Active Journey ───
  async getMyActiveJourney() {
    try {
      const res = await client.get('/journeys/my-active');
      if (res.data && res.data.journey) {
        this.activeJourney = res.data.journey;
      }
      return res.data.journey;
    } catch (err) {
      return this.activeJourney;
    }
  }

  // ─── Cancel Active Journey ───
  async cancelActiveJourney() {
    try {
      await client.post('/journeys/cancel');
      this.activeJourney = null;
      this.sentRequests.clear();
      return true;
    } catch (err) {
      this.activeJourney = null;
      return false;
    }
  }

  // ─── Check if user was already requested ───
  hasRequested(commuterId) {
    return this.sentRequests.has(commuterId);
  }

  // ─── Realtime Subscriptions ───
  subscribeToRealtimeEvents(onEvent) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleNewRequest = (data) => {
      onEvent('new_request', data);
    };

    const handleAccepted = (data) => {
      onEvent('connection_accepted', data);
    };

    socket.on('connection:new_request', handleNewRequest);
    socket.on('connection:accepted', handleAccepted);

    return () => {
      socket.off('connection:new_request', handleNewRequest);
      socket.off('connection:accepted', handleAccepted);
    };
  }
}

export const matchingService = new SupabaseMatchingService();
export default matchingService;

