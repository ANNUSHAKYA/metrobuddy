const assert = require('assert');
const {
  evaluateCompatibility,
  generateNoMatchSuggestions,
  filterAndSortMatches,
  isSameCalendarDate,
  isJourneyExpired,
} = require('./services/matchingEngine');
const {
  getStationByName,
  getNearbyStations,
  calculateRouteOverlap,
  calculateDistanceKm,
} = require('./data/metroStations');
const db = require('./supabaseDb');

async function runTests() {
  console.log('🧪 Starting Matching 2.0 & Discovery Test Suite...\n');

  // Test 1: Station dataset & distances
  console.log('Test 1: Station lookup & Haversine distance');
  const rajiv = getStationByName('Rajiv Chowk');
  const barakhamba = getStationByName('Barakhamba Road');
  assert(rajiv !== null, 'Rajiv Chowk should exist');
  assert(barakhamba !== null, 'Barakhamba Road should exist');
  const dist = calculateDistanceKm(rajiv.latitude, rajiv.longitude, barakhamba.latitude, barakhamba.longitude);
  assert(dist > 0.5 && dist < 1.5, `Distance should be ~0.8 km, got ${dist}`);
  console.log(`  ✅ Rajiv Chowk <-> Barakhamba Road distance: ${dist} km`);

  // Test 2: Directional Route Overlap
  console.log('Test 2: Directional Route Overlap on Yellow Line');
  // Journey 1: Southbound (Rajiv Chowk -> Hauz Khas)
  // Journey 2: Southbound (Central Secretariat -> Hauz Khas) [Same direction]
  const overlapSameDir = calculateRouteOverlap('Rajiv Chowk', 'Hauz Khas', 'Central Secretariat', 'Hauz Khas');
  assert(overlapSameDir.percentage >= 80, `Expected high overlap, got ${overlapSameDir.percentage}%`);
  console.log(`  ✅ Same direction overlap: ${overlapSameDir.percentage}% (${overlapSameDir.sharedStations} shared stations)`);

  // Journey 3: Northbound (Hauz Khas -> Rajiv Chowk) [Opposite direction]
  const overlapOppDir = calculateRouteOverlap('Rajiv Chowk', 'Hauz Khas', 'Hauz Khas', 'Rajiv Chowk');
  assert(overlapOppDir.percentage === 0, `Opposite direction overlap should be 0%, got ${overlapOppDir.percentage}%`);
  console.log(`  ✅ Opposite direction overlap correctly rejected: ${overlapOppDir.percentage}%`);

  // Test 3: Multi-factor Compatibility Scoring
  console.log('Test 3: Match scoring model & structured explanations');
  const now = new Date();
  const baseJourney = {
    userId: 'user_tester_1',
    departureStation: 'Millennium City Centre',
    destinationStation: 'Rajiv Chowk',
    departureTime: now.toISOString(),
  };

  const perfectMatchCandidate = {
    userId: 'user_tester_2',
    departureStation: 'Millennium City Centre',
    destinationStation: 'Rajiv Chowk',
    departureTime: new Date(now.getTime() + 5 * 60000).toISOString(),
    user: { verificationTier: 3, trustScore: 98 },
  };

  const evalPerfect = evaluateCompatibility(baseJourney, perfectMatchCandidate);
  assert(evalPerfect.score >= 90, `Perfect match score should be >= 90, got ${evalPerfect.score}`);
  assert(evalPerfect.category === 'Best match', `Category should be 'Best match', got ${evalPerfect.category}`);
  assert(evalPerfect.explanations.includes('Same destination'), 'Should include Same destination explanation');
  console.log(`  ✅ Perfect match score: ${evalPerfect.score}% (${evalPerfect.category})`);
  console.log(`     Explanations: ${JSON.stringify(evalPerfect.explanations)}`);

  // Test 4: Same Destination Priority
  console.log('Test 4: Same Destination Priority weighting');
  // Candidate A: Same destination, different departure station along line
  const candSameDest = {
    userId: 'cand_dest',
    departureStation: 'Sikanderpur',
    destinationStation: 'Rajiv Chowk',
    departureTime: now.toISOString(),
    user: { verificationTier: 2, trustScore: 90 },
  };
  // Candidate B: Same origin, different destination
  const candSameDep = {
    userId: 'cand_dep',
    departureStation: 'Millennium City Centre',
    destinationStation: 'AIIMS',
    departureTime: now.toISOString(),
    user: { verificationTier: 2, trustScore: 90 },
  };
  const evalSameDest = evaluateCompatibility(baseJourney, candSameDest);
  const evalSameDep = evaluateCompatibility(baseJourney, candSameDep);
  assert(evalSameDest.score >= evalSameDep.score, 'Same destination should score higher or equal to same departure');
  console.log(`  ✅ Same destination score: ${evalSameDest.score}% vs Same departure score: ${evalSameDep.score}%`);

  // Test 5: Date Filtering & Expiration
  console.log('Test 5: Calendar date checking & journey expiration');
  const tomorrow = new Date(now.getTime() + 24 * 3600000);
  assert(!isSameCalendarDate(now.toISOString(), tomorrow.toISOString()), 'Tomorrow should not be same calendar date');
  const pastJourneyTime = new Date(now.getTime() - 75 * 60000).toISOString();
  assert(isJourneyExpired(pastJourneyTime, 60), 'Journey 75 min in past should be expired');
  console.log('  ✅ Date boundary & expiration checks passed');

  // Test 6: Deduplication & Suggestions via findCompatibleJourneys
  console.log('Test 6: findCompatibleJourneys with candidate deduplication');
  const matchesResult = await db.findCompatibleJourneys({
    userId: 'test_commuter_new',
    departureStation: 'Millennium City Centre',
    destinationStation: 'Rajiv Chowk',
    departureTime: now.toISOString(),
    timeWindowMinutes: 30,
  });

  assert(Array.isArray(matchesResult), 'findCompatibleJourneys should return an array');
  assert(matchesResult.suggestions !== undefined, 'matchesResult should attach suggestions');
  assert(matchesResult.suggestions.alternativeTimes.length > 0, 'Should have alternative departure times');
  console.log(`  ✅ Found ${matchesResult.length} deduplicated matches`);
  console.log(`  ✅ Suggestions generated: ${matchesResult.suggestions.alternativeTimes.join(', ')}`);
  if (matchesResult.length > 0) {
    const top = matchesResult[0];
    console.log(`     Top match: ${top.handle} | ${top.matchRate} | ${top.departureOffsetLabel}`);
    console.log(`     Top explanations: ${JSON.stringify(top.explanations)}`);
  }

  // Test 7: Anti-spam Request Cooldown
  console.log('Test 7: Anti-spam request cooldown & cancel');
  const senderId = 'commuter_tester_a';
  const receiverId = 'commuter_tester_b';
  
  // Initially allowed
  const cd1 = db.checkRequestCooldown(senderId, receiverId);
  assert(cd1.allowed === true, 'First request should be allowed');
  
  // Record cooldown
  db.recordRequestCooldown(senderId, receiverId);
  const cd2 = db.checkRequestCooldown(senderId, receiverId, true);
  assert(cd2.allowed === false, 'Immediate second request should be blocked by cooldown');
  assert(cd2.remainingSeconds > 0, 'Remaining seconds should be > 0');
  console.log(`  ✅ Cooldown successfully blocked rapid request (${cd2.remainingSeconds}s remaining)`);

  // Cancellation
  const cancelReq = await db.createConnectionRequest({
    senderId,
    receiverId,
    journeyId: 'jrn_test_cancel',
  });
  const cancelResult = await db.cancelConnectionRequest({
    requestId: cancelReq.id,
    senderId,
  });
  assert(cancelResult.success === true, 'Cancellation should succeed');
  assert(cancelReq.status === 'cancelled', 'Request status should be cancelled');
  console.log('  ✅ Connection request cancellation verified');

  console.log('\n🎉 ALL MATCHING 2.0 TEST SUITE CASES PASSED!\n');
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });
