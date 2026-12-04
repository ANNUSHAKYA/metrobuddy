/**
 * Metro Buddy — Comprehensive Closed Beta & Analytics Test Suite
 *
 * Verifies:
 * 1. Privacy-preserving event tracking & forbidden data stripping
 * 2. 14-event commuter funnel tracking & 11-stage conversion rates
 * 3. Match quality bucketing & product health/safety metrics
 * 4. Categorized error monitoring (9 categories)
 * 5. Dynamic feature flags & remote config
 * 6. Closed beta invitation verification (valid vs invalid)
 * 7. In-app beta feedback submission & auto-diagnostics
 * 8. Enhanced beta healthcheck endpoint (version 0.1.0-beta)
 */

const BASE_URL = 'http://localhost:5001';

const results = {
  total: 0,
  passed: 0,
  failed: 0,
  failures: [],
};

function assert(condition, message) {
  results.total++;
  if (condition) {
    results.passed++;
    console.log(`  ✅ ${message}`);
  } else {
    results.failed++;
    console.error(`  ❌ FAIL: ${message}`);
    results.failures.push(message);
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('📊 METRO BUDDY — CLOSED BETA & ANALYTICS TEST SUITE');
  console.log('====================================================\n');

  // ─── 1. Healthcheck & Semantic App Version ───────────────────────
  console.log('🔍 1. Enhanced Healthcheck & Versioning (0.1.0-beta)');
  try {
    const res = await fetch(`${BASE_URL}/health`);
    const health = await res.json();
    assert(res.status === 200, 'GET /health returns HTTP 200');
    assert(health.status === 'ok', 'Health status is "ok"');
    assert(health.database === 'connected', 'Database reported "connected"');
    assert(health.version === '0.1.0-beta', `App version is "0.1.0-beta" (got ${health.version})`);
    assert(typeof health.uptime === 'number' && health.uptime >= 0, 'Server uptime reported');
  } catch (err) {
    assert(false, `Healthcheck failed: ${err.message}`);
  }

  // ─── 2. Closed Beta Invite Code Verification ─────────────────────
  console.log('\n🎟️ 2. Closed Beta Invite Code Verification');
  try {
    // Valid code
    const validRes = await fetch(`${BASE_URL}/api/beta/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'BETA2026' }),
    });
    const validData = await validRes.json();
    assert(validRes.status === 200, 'POST /api/beta/verify-code (BETA2026) returns 200');
    assert(validData.valid === true, 'Invite code BETA2026 is marked valid');
    assert(validData.cohort === 'Delhi NCR Commuter Cohort 1', 'Assigned to Delhi NCR Commuter Cohort 1');

    // Case-insensitivity test
    const caseRes = await fetch(`${BASE_URL}/api/beta/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '  metro2026  ' }),
    });
    const caseData = await caseRes.json();
    assert(caseRes.status === 200 && caseData.valid === true, 'Invite code verification is case-insensitive & trimmed');

    // Invalid code
    const invalidRes = await fetch(`${BASE_URL}/api/beta/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'INVALID999' }),
    });
    const invalidData = await invalidRes.json();
    assert(invalidRes.status === 400, 'POST /api/beta/verify-code (invalid) returns 400');
    assert(invalidData.valid === false, 'Invalid code rejected cleanly');
  } catch (err) {
    assert(false, `Beta invite test failed: ${err.message}`);
  }

  // ─── 3. Dynamic Feature Flags ────────────────────────────────────
  console.log('\n🚩 3. Dynamic Feature Flags');
  try {
    const flagsRes = await fetch(`${BASE_URL}/api/beta/feature-flags`);
    const flagsData = await flagsRes.json();
    assert(flagsRes.status === 200, 'GET /api/beta/feature-flags returns 200');
    assert(flagsData.success === true, 'Feature flags returned successfully');
    assert(flagsData.flags.voice_calls_enabled === true, 'voice_calls_enabled is active');
    assert(flagsData.flags.video_calls_enabled === true, 'video_calls_enabled is active');
    assert(flagsData.flags.new_matching_enabled === true, 'new_matching_enabled is active');
    assert(flagsData.flags.notifications_enabled === true, 'notifications_enabled is active');
    assert(flagsData.flags.beta_feedback_enabled === true, 'beta_feedback_enabled is active');
  } catch (err) {
    assert(false, `Feature flags test failed: ${err.message}`);
  }

  // ─── 4. Privacy Sanitization & Forbidden Keys Stripping ─────────
  console.log('\n🔒 4. Privacy Sanitization & Data Minimization');
  try {
    const eventRes = await fetch(`${BASE_URL}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'test_privacy_event',
        userId: 'usr_beta_tester_01',
        properties: {
          station_id: 'RAJIV_CHOWK',
          score: 95,
          // Forbidden keys that MUST be stripped:
          content: 'Secret private chat message',
          message: 'Personal coordinate notes',
          latitude: 28.6328,
          longitude: 77.2197,
          password: 'plain_password123',
          token: 'jwt_secret_token',
        },
      }),
    });
    const eventData = await eventRes.json();
    assert(eventRes.status === 200, 'POST /api/analytics/events returns 200');
    assert(eventData.success === true, 'Event ingested successfully');
    assert(eventData.event.properties.station_id === 'RAJIV_CHOWK', 'Allowed safe property preserved');
    assert(eventData.event.properties.score === 95, 'Numeric metric preserved');
    assert(eventData.event.properties.content === undefined, 'FORBIDDEN key "content" stripped');
    assert(eventData.event.properties.message === undefined, 'FORBIDDEN key "message" stripped');
    assert(eventData.event.properties.latitude === undefined, 'FORBIDDEN key "latitude" stripped');
    assert(eventData.event.properties.longitude === undefined, 'FORBIDDEN key "longitude" stripped');
    assert(eventData.event.properties.password === undefined, 'FORBIDDEN key "password" stripped');
    assert(eventData.event.properties.token === undefined, 'FORBIDDEN key "token" stripped');
  } catch (err) {
    assert(false, `Privacy sanitization test failed: ${err.message}`);
  }

  // ─── 5. 14-Stage Commuter Funnel & 11 Conversion Rates ───────────
  console.log('\n📈 5. Core Commuter Funnel & Conversion Rates');
  try {
    // Ingest events across the entire 14-stage funnel
    const funnelEvents = [
      { eventType: 'app_open', userId: 'user_cohort_1' },
      { eventType: 'user_signed_up', userId: 'user_cohort_1', properties: { method: 'phone' } },
      { eventType: 'onboarding_completed', userId: 'user_cohort_1' },
      { eventType: 'profile_created', userId: 'user_cohort_1' },
      { eventType: 'journey_created', userId: 'user_cohort_1', properties: { departure_station_id: 'HUDA_CITY_CENTRE', destination_station_id: 'RAJIV_CHOWK' } },
      { eventType: 'match_found', userId: 'user_cohort_1', properties: { score: 92, score_bucket: '90-100' } },
      { eventType: 'match_profile_viewed', userId: 'user_cohort_1' },
      { eventType: 'connection_request_sent', userId: 'user_cohort_1', properties: { target_user_id: 'user_cohort_2' } },
      { eventType: 'connection_request_accepted', userId: 'user_cohort_2', properties: { requester_id: 'user_cohort_1' } },
      { eventType: 'conversation_started', userId: 'user_cohort_1' },
      { eventType: 'meeting_confirmed', userId: 'user_cohort_1', properties: { landmark: 'Platform 2, Coach 4' } },
      { eventType: 'journey_started', userId: 'user_cohort_1' },
      { eventType: 'journey_completed', userId: 'user_cohort_1', properties: { duration_minutes: 42 } },
      { eventType: 'feedback_submitted', userId: 'user_cohort_1', properties: { rating: 5 } },
    ];

    const batchRes = await fetch(`${BASE_URL}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: funnelEvents }),
    });
    const batchData = await batchRes.json();
    assert(batchRes.status === 200, 'Batch funnel events ingested with status 200');
    assert(batchData.count === 14, 'All 14 funnel events successfully tracked');

    // Retrieve metrics
    const metricsRes = await fetch(`${BASE_URL}/api/analytics/metrics`);
    const metricsData = await metricsRes.json();
    assert(metricsRes.status === 200, 'GET /api/analytics/metrics returns 200');

    const { funnel, matchQuality, productHealth } = metricsData.metrics;
    assert(funnel.counts.app_open >= 1, 'funnel.counts.app_open tracked');
    assert(funnel.counts.user_signed_up >= 1, 'funnel.counts.user_signed_up tracked');
    assert(funnel.counts.onboarding_completed >= 1, 'funnel.counts.onboarding_completed tracked');
    assert(funnel.counts.journey_created >= 1, 'funnel.counts.journey_created tracked');
    assert(funnel.counts.journey_completed >= 1, 'funnel.counts.journey_completed tracked');
    assert(funnel.counts.feedback_submitted >= 1, 'funnel.counts.feedback_submitted tracked');

    // Check conversion rates
    assert(typeof funnel.conversionRates.activationRate === 'number', 'activationRate computed');
    assert(typeof funnel.conversionRates.matchRate === 'number', 'matchRate computed');
    assert(typeof funnel.conversionRates.connectionAcceptanceRate === 'number', 'connectionAcceptanceRate computed');
    assert(typeof funnel.conversionRates.journeyCompletionRate === 'number', 'journeyCompletionRate computed');
    assert(typeof funnel.conversionRates.feedbackRate === 'number', 'feedbackRate computed');
    assert(funnel.conversionRates.journeyCompletionRate > 0, `journeyCompletionRate is ${funnel.conversionRates.journeyCompletionRate}%`);

    // Check match quality buckets
    assert(matchQuality.scoreBuckets['90-100'] >= 1, 'Score bucket 90-100 recorded');
  } catch (err) {
    assert(false, `Funnel metrics test failed: ${err.message}`);
  }

  // ─── 6. Safety Metrics Tracking ─────────────────────────────────
  console.log('\n🛡️ 6. Safety Metrics Tracking');
  try {
    await fetch(`${BASE_URL}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: [
          { eventType: 'user_blocked', userId: 'user_cohort_1', properties: { target_user_id: 'user_bad_actor' } },
          { eventType: 'user_reported', userId: 'user_cohort_1', properties: { category: 'Harassment' } },
          { eventType: 'journey_ended_for_safety', userId: 'user_cohort_1' },
        ],
      }),
    });

    const metricsRes = await fetch(`${BASE_URL}/api/analytics/metrics`);
    const metricsData = await metricsRes.json();
    const safety = metricsData.metrics.productHealth.safety;
    assert(safety.user_blocked >= 1, 'user_blocked metric incremented');
    assert(safety.user_reported >= 1, 'user_reported metric incremented');
    assert(safety.journey_ended_for_safety >= 1, 'journey_ended_for_safety metric incremented');
  } catch (err) {
    assert(false, `Safety metrics test failed: ${err.message}`);
  }

  // ─── 7. Categorized Error Monitoring ────────────────────────────
  console.log('\n⚠️ 7. Categorized Error Monitoring (9 Categories)');
  try {
    const errorCategories = [
      'AUTH_ERROR',
      'NETWORK_ERROR',
      'DATABASE_ERROR',
      'MATCHING_ERROR',
      'MEDIA_UPLOAD_ERROR',
      'CALL_ERROR',
      'NOTIFICATION_ERROR',
      'JOURNEY_ERROR',
      'UNKNOWN_ERROR',
    ];

    for (const cat of errorCategories) {
      const errPost = await fetch(`${BASE_URL}/api/analytics/errors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: cat,
          message: `Simulated error for category ${cat}`,
          metadata: { route: '/test', screen: 'TestScreen' },
        }),
      });
      assert(errPost.status === 200, `Report error for ${cat} returns 200`);
    }

    const summaryRes = await fetch(`${BASE_URL}/api/analytics/errors`);
    const summaryData = await summaryRes.json();
    assert(summaryRes.status === 200, 'GET /api/analytics/errors returns 200');
    assert(summaryData.totalErrors >= 9, 'All 9 categorized errors recorded in buffer');
    for (const cat of errorCategories) {
      assert(summaryData.categoryCounts[cat] >= 1, `Category ${cat} count >= 1`);
    }
  } catch (err) {
    assert(false, `Error monitoring test failed: ${err.message}`);
  }

  // ─── 8. In-App Beta Feedback & Bug Reporting ────────────────────
  console.log('\n📝 8. In-App Beta Feedback & Bug Reporting');
  try {
    const feedbackPayload = {
      category: 'Bug',
      feedbackText: 'Platform landmark dropdown closed unexpectedly when keyboard popped up.',
      rating: 4,
      appVersion: '0.1.0-beta',
      platform: 'android',
      osVersion: 'Android 14',
      screen: 'MeetingCoordinationScreen',
      metadata: { station: 'Rajiv Chowk', line: 'Yellow' },
    };

    const fbPost = await fetch(`${BASE_URL}/api/beta/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feedbackPayload),
    });
    const fbData = await fbPost.json();
    assert(fbPost.status === 200, 'POST /api/beta/feedback returns 200');
    assert(fbData.success === true, 'Beta feedback submission succeeded');
    assert(Boolean(fbData.feedbackId), `Received feedback ID: ${fbData.feedbackId}`);

    // Retrieve feedback
    const fbGet = await fetch(`${BASE_URL}/api/beta/feedback`);
    const fbList = await fbGet.json();
    assert(fbGet.status === 200, 'GET /api/beta/feedback returns 200');
    assert(fbList.total >= 1, 'Submitted feedback is queryable in feedback store');
    const latest = fbList.feedback[0];
    assert(latest.category === 'Bug', 'Feedback category preserved');
    assert(latest.app_version === '0.1.0-beta', 'Feedback app version is 0.1.0-beta');
    assert(latest.rating === 4, 'Feedback rating is 4');
  } catch (err) {
    assert(false, `Feedback test failed: ${err.message}`);
  }

  // ─── Test Summary ──────────────────────────────────────────────
  console.log('\n====================================================');
  console.log(`🏁 CLOSED BETA & ANALYTICS RESULTS: ${results.passed}/${results.total} PASSED`);
  if (results.failed > 0) {
    console.error(`❌ FAILED TESTS (${results.failed}):`);
    results.failures.forEach((f) => console.error(`   - ${f}`));
    process.exit(1);
  } else {
    console.log('🎉 ALL CLOSED BETA & ANALYTICS TESTS PASSED WITH ZERO FAILURES!');
    console.log('====================================================\n');
    process.exit(0);
  }
}

runTests();
