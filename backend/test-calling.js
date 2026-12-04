const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('./supabaseDb');
const callRoutes = require('./routes/calls');

const JWT_SECRET = process.env.JWT_SECRET || 'metrobuddy_secret_dev';

function createTestToken(userId, phone = '+919999999999') {
  return jwt.sign(
    {
      user: {
        id: userId,
        phone,
      },
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function runCallingTests() {
  console.log('🧪 Starting Metro Buddy 1-to-1 Calling Tests...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, name) {
    if (condition) {
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${name}`);
      failed++;
    }
  }

  try {
    const userA = 'test_caller_' + Date.now();
    const userB = 'test_receiver_' + Date.now();
    const stranger = 'test_stranger_' + Date.now();

    // 1. Seed users
    await db.createUser({ id: userA, phone: '+919876543201', email: 'a@test.com', anonymousHandle: 'Alex' });
    await db.createUser({ id: userB, phone: '+919876543202', email: 'b@test.com', anonymousHandle: 'Jordan' });
    await db.createUser({ id: stranger, phone: '+919876543203', email: 'stranger@test.com', anonymousHandle: 'Stranger' });

    // 2. Test eligibility before connection (stranger should be rejected)
    const strangerCheck = await db.verifyCallEligibility(userA, stranger);
    assert(!strangerCheck.eligible, 'Stranger calling is rejected before connection');

    // 3. Create mutual connection between User A and User B
    const conn = await db.createConnection({
      userOneId: userA,
      userTwoId: userB,
      departureStation: 'Central Station',
      destinationStation: 'Tech Hub',
      meetupSpot: 'Platform 2',
    });
    assert(conn && conn.status === 'active', 'Created active mutual connection between A and B');

    // Create conversation for chat message event checks
    const conv = await db.createConversation({ connectionId: conn.id });

    // 4. Test eligibility after mutual connection
    const mutualCheck = await db.verifyCallEligibility(userA, userB, conn.id);
    assert(mutualCheck.eligible === true, 'Mutual active connection is eligible for calling');

    // 5. Test Block enforcement: If A blocks B, calling is immediately disabled
    await db.blockUser(userA, userB);
    const blockedCheck = await db.verifyCallEligibility(userA, userB, conn.id);
    assert(!blockedCheck.eligible && blockedCheck.isBlocked, 'Blocked user cannot call or be called');

    // Unblock for subsequent tests
    await db.unblockUser(userA, userB);
    const unblockedCheck = await db.verifyCallEligibility(userA, userB, conn.id);
    assert(unblockedCheck.eligible === true, 'Unblocked mutual connection restores call eligibility');

    // 6. Test Call Record Creation
    const callRecord = await db.createCallRecord({
      callerId: userA,
      receiverId: userB,
      connectionId: conn.id,
      type: 'VOICE',
    });
    assert(callRecord && callRecord.status === 'INITIATED', 'Call record created in INITIATED state');
    assert(callRecord.type === 'VOICE', 'Call type is VOICE');

    // 7. Test Active Call query & Busy enforcement
    const activeA = await db.getActiveCallForUser(userA);
    assert(activeA && activeA.id === callRecord.id, 'getActiveCallForUser finds active call for caller');

    const activeB = await db.getActiveCallForUser(userB);
    assert(activeB && activeB.id === callRecord.id, 'getActiveCallForUser finds active call for receiver');

    // 8. Test Call Status Update: Answer
    const answeredAt = new Date().toISOString();
    const answeredCall = await db.updateCallStatus(callRecord.id, {
      status: 'ANSWERED',
      answeredAt,
    });
    assert(answeredCall.status === 'ANSWERED', 'Call status transitions to ANSWERED');
    assert(answeredCall.answeredAt !== null, 'answeredAt timestamp is recorded');

    // 9. Test Call Status Update: End and Duration calculation
    await new Promise((r) => setTimeout(r, 1100)); // 1.1s delay for duration test
    const endedCall = await db.updateCallStatus(callRecord.id, {
      status: 'ENDED',
      endedAt: new Date().toISOString(),
    });
    assert(endedCall.status === 'ENDED', 'Call status transitions to ENDED');
    assert(endedCall.duration >= 1, `Call duration is accurately computed (${endedCall.duration}s >= 1s)`);

    // 10. After ending, user is no longer active in call
    const activeAfterEnd = await db.getActiveCallForUser(userA);
    assert(activeAfterEnd === null, 'Caller is no longer marked active after call ends');

    // 11. Test Video Call Record
    const videoCall = await db.createCallRecord({
      callerId: userB,
      receiverId: userA,
      connectionId: conn.id,
      type: 'VIDEO',
    });
    assert(videoCall.type === 'VIDEO', '1-to-1 Video call record created correctly');

    // 12. Test Decline Call flow
    const declinedCall = await db.updateCallStatus(videoCall.id, {
      status: 'DECLINED',
      endedAt: new Date().toISOString(),
    });
    assert(declinedCall.status === 'DECLINED', 'Call status updates to DECLINED');

    // 13. Test Call History
    const historyA = await db.findCallsForUser(userA);
    assert(historyA.length >= 2, `Call history returns calls for user (${historyA.length} calls)`);

    // ─── REST API Tests using local express server on random test port ───
    const testApp = express();
    testApp.use(express.json());
    testApp.use('/api/calls', callRoutes);

    const testServer = await new Promise((resolve) => {
      const s = testApp.listen(0, () => resolve(s));
    });
    const testPort = testServer.address().port;
    const baseUrl = `http://localhost:${testPort}/api/calls`;

    const tokenA = createTestToken(userA);
    const tokenB = createTestToken(userB);
    const tokenStranger = createTestToken(stranger);

    // REST: Check Eligibility endpoint
    const eligRes = await fetch(`${baseUrl}/eligibility/${userB}?connectionId=${conn.id}`, {
      headers: { 'x-auth-token': tokenA },
    });
    const eligData = await eligRes.json();
    assert(eligRes.status === 200 && eligData.eligible === true, 'REST GET /api/calls/eligibility returns eligible');

    // REST: Stranger rejected via API
    const strangerRes = await fetch(`${baseUrl}/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': tokenStranger },
      body: JSON.stringify({ receiverId: userA, type: 'VOICE' }),
    });
    assert(strangerRes.status === 403, 'REST POST /api/calls/initiate rejects unconnected stranger with 403');

    // REST: Valid initiate call
    const initRes = await fetch(`${baseUrl}/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': tokenA },
      body: JSON.stringify({ receiverId: userB, connectionId: conn.id, type: 'VOICE' }),
    });
    const initData = await initRes.json();
    assert(initRes.status === 201 && initData.call?.id, 'REST POST /api/calls/initiate creates call and returns 201');
    assert(Array.isArray(initData.iceServers) && initData.iceServers.length > 0, 'REST returns STUN ICE servers');

    // REST: Busy rejection (User B is now in call, third party or same caller cannot start another)
    const busyRes = await fetch(`${baseUrl}/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': tokenA },
      body: JSON.stringify({ receiverId: userB, connectionId: conn.id, type: 'VOICE' }),
    });
    assert(busyRes.status === 400 || busyRes.status === 486, 'REST rejects simultaneous call attempt with busy/active error');

    // REST: Receiver accepts call
    const acceptRes = await fetch(`${baseUrl}/${initData.call.id}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': tokenB },
    });
    const acceptData = await acceptRes.json();
    assert(acceptRes.status === 200 && acceptData.call?.status === 'ANSWERED', 'REST POST /api/calls/:id/accept updates to ANSWERED');

    // REST: End call
    const endRes = await fetch(`${baseUrl}/${initData.call.id}/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': tokenA },
      body: JSON.stringify({ reason: 'user_hung_up' }),
    });
    const endData = await endRes.json();
    assert(endRes.status === 200 && endData.call?.status === 'ENDED', 'REST POST /api/calls/:id/end updates to ENDED');

    // REST: Fetch ICE servers endpoint
    const iceRes = await fetch(`${baseUrl}/ice-servers`, {
      headers: { 'x-auth-token': tokenA },
    });
    const iceData = await iceRes.json();
    assert(iceRes.status === 200 && iceData.iceServers?.length >= 3, 'REST GET /api/calls/ice-servers returns Google STUN servers');

    testServer.close();

  } catch (err) {
    console.error('💥 Test error:', err);
    failed++;
  }

  console.log(`\n================================`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`================================\n`);
  process.exit(failed > 0 ? 1 : 0);
}

runCallingTests();
