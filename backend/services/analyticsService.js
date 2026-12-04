/**
 * Metro Buddy — Privacy-First Analytics & Funnel Metrics Service
 *
 * Provides privacy-preserving event ingestion, data minimization,
 * funnel calculation, match quality analysis, and product health tracking.
 */

const supabase = require('../supabaseClient');

// In-memory bounded cache for high-throughput querying & local fallback
const memoryEvents = [];
const MAX_MEMORY_EVENTS = 5000;

// Disallowed keys that must NEVER be stored in analytics
const FORBIDDEN_PROPERTY_KEYS = [
  'content', 'text', 'message', 'audio', 'video', 'latitude', 'longitude',
  'lat', 'lng', 'password', 'token', 'secret', 'phone', 'email', 'address',
  'sdp', 'candidate', 'authorization', 'cookie'
];

/**
 * Sanitize event properties to ensure zero private data leakage
 */
function sanitizeProperties(properties = {}) {
  if (!properties || typeof properties !== 'object') return {};

  const clean = {};
  for (const [key, value] of Object.entries(properties)) {
    const lowerKey = key.toLowerCase();
    const isForbidden = FORBIDDEN_PROPERTY_KEYS.some((f) => lowerKey.includes(f));
    if (!isForbidden) {
      // If primitive or safe array
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        clean[key] = value;
      } else if (Array.isArray(value)) {
        clean[key] = value.slice(0, 10).filter((v) => typeof v === 'string' || typeof v === 'number');
      } else if (value && typeof value === 'object') {
        clean[key] = sanitizeProperties(value);
      }
    }
  }
  return clean;
}

class AnalyticsService {
  /**
   * Track a single privacy-safe analytics event
   */
  async trackEvent({ eventType, userId = null, sessionId = null, platform = 'android', properties = {} }) {
    if (!eventType || typeof eventType !== 'string') return null;

    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      event_type: eventType.trim(),
      user_id: userId ? String(userId) : null,
      session_id: sessionId ? String(sessionId) : null,
      platform: platform || 'android',
      properties: sanitizeProperties(properties),
      created_at: new Date().toISOString(),
    };

    // Push to bounded in-memory buffer
    memoryEvents.push(event);
    if (memoryEvents.length > MAX_MEMORY_EVENTS) {
      memoryEvents.shift();
    }

    // Persist asynchronously to Supabase (non-blocking)
    try {
      if (supabase && typeof supabase.from === 'function') {
        supabase.from('analytics_events').insert([event]).catch?.(() => {});
      }
    } catch (_) {
      // Non-blocking
    }

    return event;
  }

  /**
   * Track a batch of events
   */
  async trackBatch(events = []) {
    if (!Array.isArray(events)) return [];
    const recorded = [];
    for (const evt of events) {
      const res = await this.trackEvent(evt);
      if (res) recorded.push(res);
    }
    return recorded;
  }

  /**
   * Calculate 11-Stage Core Commuter Funnel & Conversion Rates
   */
  getFunnelMetrics() {
    const counts = {
      app_open: 0,
      user_signed_up: 0,
      onboarding_completed: 0,
      profile_created: 0,
      journey_created: 0,
      match_found: 0,
      match_profile_viewed: 0,
      connection_request_sent: 0,
      connection_request_accepted: 0,
      conversation_started: 0,
      meeting_confirmed: 0,
      journey_started: 0,
      journey_completed: 0,
      feedback_submitted: 0,
    };

    for (const evt of memoryEvents) {
      if (counts[evt.event_type] !== undefined) {
        counts[evt.event_type]++;
      }
    }

    // Calculate conversion rates safely (prevent div-by-zero)
    const rate = (num, denom) => (denom > 0 ? Number(((num / denom) * 100).toFixed(1)) : 0);

    const conversionRates = {
      activationRate: rate(counts.onboarding_completed, counts.user_signed_up),
      profileCompletionRate: rate(counts.profile_created, counts.onboarding_completed),
      journeyCreationRate: rate(counts.journey_created, counts.profile_created),
      matchRate: rate(counts.match_found, counts.journey_created),
      connectionRequestRate: rate(counts.connection_request_sent, counts.match_found),
      connectionAcceptanceRate: rate(counts.connection_request_accepted, counts.connection_request_sent),
      conversationRate: rate(counts.conversation_started, counts.connection_request_accepted),
      meetingConfirmationRate: rate(counts.meeting_confirmed, counts.connection_request_accepted),
      journeyStartRate: rate(counts.journey_started, counts.meeting_confirmed),
      journeyCompletionRate: rate(counts.journey_completed, counts.journey_started),
      feedbackRate: rate(counts.feedback_submitted, counts.journey_completed),
    };

    return {
      counts,
      conversionRates,
      totalEvents: memoryEvents.length,
    };
  }

  /**
   * Calculate Match Quality & No-Match Metrics
   */
  getMatchQualityMetrics() {
    const scoreBuckets = {
      '90-100': 0,
      '80-89': 0,
      '70-79': 0,
      'below-70': 0,
    };

    let totalSearches = 0;
    let searchesWithZeroMatches = 0;
    const noMatchStations = {};

    for (const evt of memoryEvents) {
      if (evt.event_type === 'match_found') {
        const bucket = evt.properties?.score_bucket || '90-100';
        if (scoreBuckets[bucket] !== undefined) {
          scoreBuckets[bucket]++;
        }
      }
      if (evt.event_type === 'match_search_started' || evt.event_type === 'journey_created') {
        totalSearches++;
      }
      if (evt.event_type === 'match_search_no_results') {
        searchesWithZeroMatches++;
        const dep = evt.properties?.departure_station_id || 'Unknown';
        noMatchStations[dep] = (noMatchStations[dep] || 0) + 1;
      }
    }

    const noMatchRate = totalSearches > 0 ? Number(((searchesWithZeroMatches / totalSearches) * 100).toFixed(1)) : 0;

    return {
      totalSearches,
      searchesWithZeroMatches,
      noMatchRate,
      scoreBuckets,
      topNoMatchStations: Object.entries(noMatchStations)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([station, count]) => ({ station, count })),
    };
  }

  /**
   * Calculate Product Health & Safety Metrics
   */
  getProductHealthMetrics() {
    const userSet = new Set();
    const safetyCounts = {
      user_blocked: 0,
      user_reported: 0,
      journey_ended_for_safety: 0,
    };
    const reportCategories = {};

    for (const evt of memoryEvents) {
      if (evt.user_id) userSet.add(evt.user_id);
      if (safetyCounts[evt.event_type] !== undefined) {
        safetyCounts[evt.event_type]++;
      }
      if (evt.event_type === 'user_reported') {
        const cat = evt.properties?.category || 'Other';
        reportCategories[cat] = (reportCategories[cat] || 0) + 1;
      }
    }

    return {
      activeUsersTracked: userSet.size,
      totalEventsTracked: memoryEvents.length,
      safety: safetyCounts,
      reportCategories,
    };
  }

  /**
   * Get all aggregated metrics for beta dashboard
   */
  getAllMetrics() {
    return {
      funnel: this.getFunnelMetrics(),
      matchQuality: this.getMatchQualityMetrics(),
      productHealth: this.getProductHealthMetrics(),
      generatedAt: new Date().toISOString(),
    };
  }
}

const analyticsService = new AnalyticsService();
module.exports = analyticsService;
