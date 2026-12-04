/**
 * Metro Buddy — Comprehensive Security & Negative QA Test Suite
 * Validates authentication, authorization, RLS, rate limiting, and state transitions via HTTP.
 */

const jwt = require('jsonwebtoken');
require('dotenv').config();

const API_BASE = 'http://localhost:5001/api';
const JWT_SECRET = process.env.JWT_SECRET || 'metrobuddy_secret_dev';

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

async function api(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return {
    status: res.status,
    headers: Object.fromEntries(res.headers.entries()),
    data,
  };
}

async function runSecurityQA() {
  console.log('\n🛡️ ═══════════════════════════════════════════════════════');
  console.log('🛡️  METRO BUDDY — PRODUCTION READINESS & SECURITY QA SUITE');
  console.log('🛡️ ═══════════════════════════════════════════════════════\n');

  // ─── 1. UNAUTHENTICATED ACCESS AUDIT (Must Reject with 401) ───────────────
  console.log('1️⃣  Unauthenticated Request Rejection');
  let res = await api('/profile/me');
  assert(res.status === 401, 'GET /profile/me without token returns 401');

  res = await api('/notifications');
  assert(res.status === 401, 'GET /notifications without token returns 401');

  res = await api('/journeys', { method: 'POST', body: { departureStation: 'Rajiv Chowk' } });
  assert(res.status === 401, 'POST /journeys without token returns 401');

  res = await api('/calls/initiate', { method: 'POST', body: { receiverId: 'fake_receiver' } });
  assert(res.status === 401, 'POST /calls/initiate without token returns 401');

  // ─── 2. CRYPTOGRAPHIC TOKEN TAMPERING AUDIT (Must Reject with 401) ────────
  console.log('\n2️⃣  Tampered / Forged JWT Rejection');
  const badToken = jwt.sign({ user: { id: 'spoofed_user' } }, 'wrong_tampered_secret');
  res = await api('/profile/me', { headers: { 'x-auth-token': badToken } });
  assert(res.status === 401, 'Forged JWT with invalid signature returns 401');

  // ─── 3. HEADER IMPERSONATION AUDIT (x-user-id alone must NOT authorize) ───
  console.log('\n3️⃣  Header Impersonation Prevention');
  res = await api('/profile/me', { headers: { 'x-user-id': 'victim_user' } });
  assert(res.status === 401, 'Arbitrary x-user-id spoofing without token returns 401');

  // ─── 4. AUTHENTICATED USER CREATION & PROFILE PRIVACY AUDIT ───────────────
  console.log('\n4️⃣  User Authentication & Profile Privacy');
  const phoneA = '+919999000111';
  const phoneB = '+919999000222';
  const phoneC = '+919999000333';

  // User A
  const sendA = await api('/auth/send-otp', { method: 'POST', body: { phone: phoneA } });
  const authA = await api('/auth/verify-otp', { method: 'POST', body: { identifier: phoneA, otp: sendA.data.mockOtp || '123456' } });
  const tokenA = authA.data.token;
  const userA_Id = authA.data.user.id;
  await api('/auth/profile', { method: 'POST', body: { token: tokenA, handle: 'AliceSec' } });

  // User B
  const sendB = await api('/auth/send-otp', { method: 'POST', body: { phone: phoneB } });
  const authB = await api('/auth/verify-otp', { method: 'POST', body: { identifier: phoneB, otp: sendB.data.mockOtp || '123456' } });
  const tokenB = authB.data.token;
  const userB_Id = authB.data.user.id;
  await api('/auth/profile', { method: 'POST', body: { token: tokenB, handle: 'BobSec' } });

  // User C
  const sendC = await api('/auth/send-otp', { method: 'POST', body: { phone: phoneC } });
  const authC = await api('/auth/verify-otp', { method: 'POST', body: { identifier: phoneC, otp: sendC.data.mockOtp || '123456' } });
  const tokenC = authC.data.token;
  const userC_Id = authC.data.user.id;
  await api('/auth/profile', { method: 'POST', body: { token: tokenC, handle: 'CharlieSec' } });

  const meRes = await api('/profile/me', { headers: { 'x-auth-token': tokenA } });
  assert(meRes.status === 200 && meRes.data.id === userA_Id, 'User A fetches private profile with valid token');

  const pubRes = await api(`/profile/${userA_Id}`, { headers: { 'x-auth-token': tokenB } });
  assert(pubRes.data.phone === undefined, 'Public profile NEVER leaks phone number');
  assert(pubRes.data.email === undefined, 'Public profile NEVER leaks email address');
  assert(pubRes.data.anonymousHandle === 'AliceSec', 'Public profile provides sanitized handle');

  // ─── 5. ABUSE PREVENTION: SELF-ACTIONS (Must Reject with 400) ──────────────
  console.log('\n5️⃣  Abuse Prevention: Self-Targeting Actions');
  res = await api('/connections/request', {
    method: 'POST',
    body: { receiverId: userA_Id },
    headers: { 'x-auth-token': tokenA },
  });
  assert(res.status === 400, 'Self-connection request returns 400 Bad Request');

  res = await api('/profile/report', {
    method: 'POST',
    body: { reportedUserId: userA_Id, category: 'Harassment' },
    headers: { 'x-auth-token': tokenA },
  });
  assert(res.status === 400, 'Self-report returns 400 Bad Request');

  // ─── 6. AUTHORIZATION AUDIT: CROSS-USER DATA ACCESS ───────────────────────
  console.log('\n6️⃣  Cross-User Data Protection');
  // Create journeys for A & B
  await api('/journeys', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { departureStation: 'Millennium City Centre', destinationStation: 'Rajiv Chowk', departureTime: new Date(Date.now() + 10 * 60000).toISOString() },
  });
  await api('/journeys', {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { departureStation: 'Millennium City Centre', destinationStation: 'Rajiv Chowk', departureTime: new Date(Date.now() + 10 * 60000).toISOString() },
  });

  // Create connection request from A to B
  const reqRes = await api('/connections/request', {
    method: 'POST',
    body: { receiverId: userB_Id },
    headers: { 'x-auth-token': tokenA },
  });
  assert(reqRes.status === 200, 'User A sends connection request to User B');
  const requestId = reqRes.data.request.id;

  // User C attempts to accept/reject request between A and B -> MUST FAIL 403
  res = await api('/connections/respond', {
    method: 'POST',
    body: { requestId, action: 'accept' },
    headers: { 'x-auth-token': tokenC },
  });
  assert(res.status === 403, 'Unauthorized user responding to connection request returns 403 Forbidden');

  // Authorized user B accepts
  const acceptRes = await api('/connections/respond', {
    method: 'POST',
    body: { requestId, action: 'accept' },
    headers: { 'x-auth-token': tokenB },
  });
  assert(acceptRes.status === 200 && acceptRes.data.success, 'Authorized User B successfully accepts request');

  const connectionId = acceptRes.data.connection.id;
  const conversationId = acceptRes.data.conversationId;

  // User C attempts to read messages in A & B conversation -> MUST FAIL 403
  res = await api(`/chat/conversation/${conversationId}/messages`, {
    headers: { 'x-auth-token': tokenC },
  });
  assert(res.status === 403, 'Unauthorized conversation reading returns 403 Forbidden');

  // ─── 7. CHAT MESSAGE CONTENT & VALIDATION AUDIT ───────────────────────────
  console.log('\n7️⃣  Chat Message Input Validation');
  res = await api(`/chat/conversation/${conversationId}/messages`, {
    method: 'POST',
    body: { content: '' },
    headers: { 'x-auth-token': tokenA },
  });
  assert(res.status === 400, 'Empty chat message returns 400 Bad Request');

  const hugeMessage = 'a'.repeat(2500);
  res = await api(`/chat/conversation/${conversationId}/messages`, {
    method: 'POST',
    body: { content: hugeMessage },
    headers: { 'x-auth-token': tokenA },
  });
  assert(res.status === 400, 'Chat message exceeding 2000 chars returns 400 Bad Request');

  // Valid message from A
  const msgRes = await api(`/chat/conversation/${conversationId}/messages`, {
    method: 'POST',
    body: { content: 'Hello Bob!' },
    headers: { 'x-auth-token': tokenA },
  });
  assert(msgRes.status === 200 && msgRes.data.content === 'Hello Bob!', 'Valid text message delivered');

  // ─── 8. VIEW-ONCE MEDIA SINGLE-USE SECURITY (Must Return 410 on Re-use) ───
  console.log('\n8️⃣  View-Once Media Single-Use Security');
  const form = new FormData();
  form.append('messageType', 'view_once_image');
  form.append('media', new Blob(['test image data binary'], { type: 'image/jpeg' }), 'secret.jpg');
  const uploadRes = await fetch(`${API_BASE}/chat/conversation/${conversationId}/media`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: form,
  });
  const viewOnceMsg = await uploadRes.json();
  assert(uploadRes.status === 200 && viewOnceMsg.messageType === 'view_once_image', 'View-once media uploaded');

  // Sender A cannot consume their own view-once media
  const senderConsumeRes = await api(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  assert(senderConsumeRes.status === 403, 'Sender consuming view-once returns 403');

  // Recipient B consumes view-once media for the 1st time
  const consumedFirstTime = await api(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  assert(consumedFirstTime.status === 200 && consumedFirstTime.data.signedUrl !== undefined, 'Recipient consumes view-once 1st time -> signedUrl returned');

  // Recipient B attempts to consume for the 2nd time -> MUST FAIL 410 (Gone)
  const consumedSecondTime = await api(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  assert(consumedSecondTime.status === 410, 'Re-consuming view-once media returns 410 Gone');

  // ─── 9. JOURNEY MODE STATE MACHINE ENFORCEMENT ────────────────────────────
  console.log('\n9️⃣  Journey Mode State Machine Guards');
  // Create journey session via HTTP
  const sessionRes = await api('/journey-mode/session', {
    method: 'POST',
    body: { connectionId },
    headers: { 'x-auth-token': tokenA },
  });
  const sessionId = sessionRes.data.id;
  assert(sessionRes.status === 200 && sessionId !== undefined, 'Journey session created');

  // Set & confirm meeting point
  await api(`/journey-mode/session/${sessionId}/meeting-point`, {
    method: 'POST',
    body: { meetingPoint: 'Ticket Counter Gate 1' },
    headers: { 'x-auth-token': tokenA },
  });
  await api(`/journey-mode/session/${sessionId}/meeting-point/confirm`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });

  // Cancel the journey session
  const cancelRes = await api(`/journey-mode/session/${sessionId}/cancel`, {
    method: 'POST',
    body: { reason: 'Personal emergency' },
    headers: { 'x-auth-token': tokenA },
  });
  assert(cancelRes.status === 200, 'Journey session cancelled');

  // Attempt to start a cancelled journey -> MUST FAIL 400
  const restartRes = await api(`/journey-mode/session/${sessionId}/start`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  assert(restartRes.status === 400, 'Starting cancelled journey returns 400 Bad Request');

  // Attempt to update participant status on cancelled journey -> MUST FAIL 400
  const statusUpdateRes = await api(`/journey-mode/session/${sessionId}/status`, {
    method: 'POST',
    body: { status: 'at_station' },
    headers: { 'x-auth-token': tokenA },
  });
  assert(statusUpdateRes.status === 400, 'Updating status on cancelled journey returns 400 Bad Request');

  // Attempt to complete a cancelled journey -> MUST FAIL 400
  const completeRes = await api(`/journey-mode/session/${sessionId}/complete`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  assert(completeRes.status === 400, 'Completing cancelled journey returns 400 Bad Request');

  // ─── 10. CALLING ELIGIBILITY AUDIT ────────────────────────────────────────
  console.log('\n🔟 Calling Eligibility & Block Enforcement');
  // Block user B via chat endpoint
  await api(`/chat/conversation/${conversationId}/block`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });

  // Attempt to call blocked user -> MUST FAIL 403
  res = await api('/calls/initiate', {
    method: 'POST',
    body: { receiverId: userB_Id, connectionId },
    headers: { 'x-auth-token': tokenA },
  });
  assert(res.status === 403, 'Initiating call to blocked user returns 403 Forbidden');

  // Unblock user B
  await api('/profile/safety/unblock', {
    method: 'POST',
    body: { userId: userB_Id },
    headers: { 'x-auth-token': tokenA },
  });

  // Non-connected user C attempting to call A -> MUST FAIL 403
  res = await api('/calls/initiate', {
    method: 'POST',
    body: { receiverId: userA_Id },
    headers: { 'x-auth-token': tokenC },
  });
  assert(res.status === 403, 'Non-connected user attempting to call returns 403 Forbidden');

  // ─── 11. RATE LIMITING ENFORCEMENT ────────────────────────────────────────
  console.log('\n1️⃣1️⃣ Rate Limiter Verification');
  let hitRateLimit = false;
  const spamPhone = '+919999000888';
  const sendSpam = await api('/auth/send-otp', { method: 'POST', body: { phone: spamPhone } });
  const authSpam = await api('/auth/verify-otp', { method: 'POST', body: { identifier: spamPhone, otp: sendSpam.data.mockOtp || '123456' } });
  const spamToken = authSpam.data.token;

  for (let i = 0; i < 65; i++) {
    const spamRes = await api(`/chat/conversation/${conversationId}/messages`, {
      method: 'POST',
      body: { content: `Spam test ${i}` },
      headers: { 'x-auth-token': spamToken },
    });
    if (spamRes.status === 429) {
      hitRateLimit = true;
      break;
    }
  }
  assert(hitRateLimit === true, 'Flooding messages triggers 429 Too Many Requests rate limiter');

  // ─── 12. SECURITY HEADERS VERIFICATION ────────────────────────────────────
  console.log('\n1️⃣2️⃣ Security Headers Audit');
  const healthRes = await api('http://localhost:5001/health');
  assert(healthRes.headers['x-content-type-options'] === 'nosniff', 'X-Content-Type-Options: nosniff present');
  assert(healthRes.headers['x-frame-options'] === 'DENY', 'X-Frame-Options: DENY present');
  assert(healthRes.headers['x-xss-protection'] === '1; mode=block', 'X-XSS-Protection present');

  console.log('\n═══════════════════════════════════════════════════════');
  console.log(`🎯 Test Run Completed: ${passed} PASSED, ${failed} FAILED`);
  console.log('═══════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runSecurityQA().catch((err) => {
  console.error('❌ Uncaught test suite error:', err.message);
  process.exit(1);
});
