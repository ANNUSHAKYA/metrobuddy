/**
 * Metro Buddy — Mobile Privacy-Preserving Analytics Service
 *
 * Lightweight, non-blocking telemetry and core commuter funnel tracking.
 * Strictly adheres to data minimization: never records content, GPS coords, media, or secrets.
 */

import client from '../api/client';
import { Platform } from 'react-native';

const FORBIDDEN_KEYS = [
  'content', 'text', 'message', 'audio', 'video', 'latitude', 'longitude',
  'lat', 'lng', 'password', 'token', 'secret', 'phone', 'email', 'address',
  'sdp', 'candidate', 'authorization'
];

/**
 * Strips disallowed keys to guarantee user privacy
 */
function sanitizeProperties(props = {}) {
  if (!props || typeof props !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(props)) {
    const lower = k.toLowerCase();
    if (!FORBIDDEN_KEYS.some((f) => lower.includes(f))) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        clean[k] = v;
      } else if (Array.isArray(v)) {
        clean[k] = v.slice(0, 5).filter((i) => typeof i === 'string' || typeof i === 'number');
      }
    }
  }
  return clean;
}

class MobileAnalyticsService {
  constructor() {
    this.sessionId = `sess_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  /**
   * Primary non-blocking tracking method
   */
  trackEvent(eventType, properties = {}) {
    if (!eventType) return;

    const payload = {
      eventType,
      sessionId: this.sessionId,
      platform: Platform.OS || 'android',
      properties: sanitizeProperties(properties),
    };

    // Non-blocking fire-and-forget
    Promise.resolve().then(async () => {
      try {
        await client.post('/analytics/events', payload);
      } catch (_) {
        // Analytics failure must NEVER interrupt application flows
      }
    });
  }

  // ─── 14-Stage Commuter Funnel Helper Methods ─────────────────────

  trackAppOpen() {
    this.trackEvent('app_open', { timestamp: Date.now() });
  }

  trackSignUp(method = 'phone') {
    this.trackEvent('user_signed_up', { method });
  }

  trackOnboardingComplete() {
    this.trackEvent('onboarding_completed');
  }

  trackProfileComplete() {
    this.trackEvent('profile_created');
  }

  trackJourneyCreated({ departureStationId, destinationStationId, timeWindow } = {}) {
    this.trackEvent('journey_created', {
      departure_station_id: departureStationId,
      destination_station_id: destinationStationId,
      time_window: timeWindow,
    });
  }

  trackMatchFound({ score, scoreBucket, commonStationCount } = {}) {
    this.trackEvent('match_found', {
      score,
      score_bucket: scoreBucket || (score >= 90 ? '90-100' : score >= 80 ? '80-89' : score >= 70 ? '70-79' : 'below-70'),
      common_station_count: commonStationCount,
    });
  }

  trackMatchProfileViewed({ matchId } = {}) {
    this.trackEvent('match_profile_viewed', { match_id: matchId });
  }

  trackConnectionRequestSent({ targetUserId } = {}) {
    this.trackEvent('connection_request_sent', { target_user_id: targetUserId });
  }

  trackConnectionRequestAccepted({ requesterId } = {}) {
    this.trackEvent('connection_request_accepted', { requester_id: requesterId });
  }

  trackChatStarted({ conversationId } = {}) {
    this.trackEvent('conversation_started', { conversation_id: conversationId });
  }

  trackMeetingConfirmed({ matchId, landmark } = {}) {
    this.trackEvent('meeting_confirmed', { match_id: matchId, landmark });
  }

  trackJourneyStarted({ matchId } = {}) {
    this.trackEvent('journey_started', { match_id: matchId });
  }

  trackJourneyCompleted({ matchId, durationMinutes } = {}) {
    this.trackEvent('journey_completed', {
      match_id: matchId,
      duration_minutes: durationMinutes,
    });
  }

  trackFeedbackSubmitted({ matchId, rating } = {}) {
    this.trackEvent('feedback_submitted', {
      match_id: matchId,
      rating,
    });
  }

  trackUserBlocked({ targetUserId } = {}) {
    this.trackEvent('user_blocked', { target_user_id: targetUserId });
  }

  trackUserReported({ targetUserId, category } = {}) {
    this.trackEvent('user_reported', { target_user_id: targetUserId, category });
  }
}

export const analytics = new MobileAnalyticsService();
export default analytics;
