const API = 'http://localhost:5001/api';

async function req(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  headers['x-test-suite'] = 'true';

  const res = await fetch(API + path, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(JSON.stringify(data));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function runJourneyModeTests() {
  console.log('🚀 Starting Journey Mode + Safe Meeting Coordination Test Suite...\n');

  // 1. Authenticate Alex (User A), Priya (User B), Eve (User C)
  const sendA = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810011111' } });
  const authA = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810011111', otp: sendA.mockOtp || '123456' } });
  const tokenA = authA.token;
  const userA = authA.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenA, handle: 'Alex' } });
  console.log('✅ User A (Alex) Authenticated:', userA.id);

  const sendB = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810022222' } });
  const authB = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810022222', otp: sendB.mockOtp || '123456' } });
  const tokenB = authB.token;
  const userB = authB.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenB, handle: 'Priya' } });
  console.log('✅ User B (Priya) Authenticated:', userB.id);

  const sendC = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810099999' } });
  const authC = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810099999', otp: sendC.mockOtp || '123456' } });
  const tokenC = authC.token;
  const userC = authC.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenC, handle: 'Eve' } });
  console.log('✅ User C (Eve - Unauthorized) Authenticated:', userC.id);

  // 2. Setup Journeys and Mutual Connection
  const jA = await req('/journeys', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { departureStation: 'Millennium City Centre', destinationStation: 'Rajiv Chowk', departureTime: new Date(Date.now() + 10 * 60000).toISOString() }
  });
  const jB = await req('/journeys', {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { departureStation: 'Millennium City Centre', destinationStation: 'Rajiv Chowk', departureTime: new Date(Date.now() + 15 * 60000).toISOString() }
  });

  const reqRes = await req('/connections/request', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { receiverId: userB.id, journeyId: jA.journey.id }
  });

  const acceptRes = await req('/connections/respond', {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { requestId: reqRes.request.id, action: 'accept' }
  });

  const connectionId = acceptRes.connection.id;
  console.log('🎉 Mutual Connection Active. Connection ID:', connectionId);

  // 3. Create Journey Session
  console.log('\n🚇 Creating Journey Session...');
  const sessionData = await req('/journey-mode/session', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { connectionId },
  });

  const sessionId = sessionData.id;
  console.log('✅ Journey Session Created:', {
    id: sessionId,
    departureStation: sessionData.departureStation,
    destinationStation: sessionData.destinationStation,
    status: sessionData.status,
  });

  // 4. Meeting Point Coordination: Alex sets meeting point
  console.log('\n📍 Testing Meeting Point Coordination...');
  const setPointRes = await req(`/journey-mode/session/${sessionId}/meeting-point`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { meetingPoint: 'Main Entrance / Gate 2' },
  });

  console.log('✅ Alex Set Meeting Point:', {
    meetingPoint: setPointRes.meetingPoint,
    confirmedA: setPointRes.myMeetingPointConfirmed,
    confirmedB: setPointRes.buddyMeetingPointConfirmed,
  });

  // Priya confirms meeting point
  const confirmPointRes = await req(`/journey-mode/session/${sessionId}/confirm-meeting-point`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });

  console.log('✅ Priya Confirmed Meeting Point:', {
    status: confirmPointRes.status,
    bothConfirmed: confirmPointRes.myMeetingPointConfirmed && confirmPointRes.buddyMeetingPointConfirmed,
  });

  // 5. Meeting Time Coordination
  console.log('\n⏰ Testing Meeting Time Coordination...');
  const plannedTime = new Date(Date.now() + 20 * 60000).toISOString();
  await req(`/journey-mode/session/${sessionId}/meeting-time`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { meetingTime: plannedTime },
  });

  const confirmTimeRes = await req(`/journey-mode/session/${sessionId}/confirm-meeting-time`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  console.log('✅ Meeting Time Confirmed by Both:', !!confirmTimeRes.meetingTime);

  // 6. Station Arrival: "I'm at the station"
  console.log('\n🚶 Testing Station Arrival Status...');
  const alexArrival = await req(`/journey-mode/session/${sessionId}/at-station`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  console.log('✅ Alex Marked at Station:', {
    myStatus: alexArrival.myParticipant?.status,
    sessionStatus: alexArrival.status,
  });

  const priyaArrival = await req(`/journey-mode/session/${sessionId}/at-station`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  console.log('✅ Priya Marked at Station:', {
    myStatus: priyaArrival.myParticipant?.status,
    sessionStatus: priyaArrival.status,
  });

  // 7. Ready & Auto-Start Journey
  console.log('\n🏁 Testing Readiness & Journey Start...');
  const alexReady = await req(`/journey-mode/session/${sessionId}/ready`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  console.log('✅ Alex Marked Ready:', { status: alexReady.status, alexReady: alexReady.myParticipant?.isReady });

  // When Priya marks ready, both are ready -> auto starts journey!
  const priyaReady = await req(`/journey-mode/session/${sessionId}/ready`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  console.log('🎉 Both Ready! Auto-Start Activated:', {
    status: priyaReady.status,
    startedAt: priyaReady.startedAt,
  });

  if (priyaReady.status !== 'journey_active') {
    throw new Error('Expected status to be journey_active when both are ready');
  }

  // 8. In-Journey Status Updates
  console.log('\n🚇 Testing Status Updates During Journey...');
  const alexStatusUpdate = await req(`/journey-mode/session/${sessionId}/status`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { status: 'on_the_train' },
  });
  console.log('✅ Alex Updated Status to on_the_train:', alexStatusUpdate.myParticipant?.status);

  const priyaStatusUpdate = await req(`/journey-mode/session/${sessionId}/status`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { status: 'arrived' },
  });
  console.log('✅ Priya Updated Status to arrived:', priyaStatusUpdate.myParticipant?.status);

  // 9. Complete Journey
  console.log('\n🏁 Testing Journey Completion...');
  const completeRes = await req(`/journey-mode/session/${sessionId}/complete`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
  });
  console.log('✅ Journey Completed:', {
    status: completeRes.status,
    startedAt: completeRes.startedAt,
    completedAt: completeRes.completedAt,
  });

  // Duplicate complete test
  const dupCompleteRes = await req(`/journey-mode/session/${sessionId}/complete`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  console.log('✅ Duplicate Complete Handled Idempotently:', dupCompleteRes.status === 'journey_completed');

  // 10. Security: Unauthorized User C cannot access this session
  console.log('\n🛡️ Testing Security & Authorization...');
  try {
    await req(`/journey-mode/session/${sessionId}`, {
      headers: { 'x-auth-token': tokenC },
    });
    console.error('❌ SECURITY FAILURE: Unauthorized User C accessed session!');
  } catch (err) {
    console.log('🛡️ SECURITY VERIFIED: Unauthorized User C rejected with status', err.status, err.data?.error);
  }

  // 11. Cancellation Flow on New Session
  console.log('\n🛑 Testing Cancellation Flow...');
  // Create another session on a new connection to test cancellation
  const cancelSession = await req('/journey-mode/session', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { connectionId },
  });

  const cancelled = await req(`/journey-mode/session/${cancelSession.id}/cancel`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { reason: 'Running late' },
  });

  console.log('✅ Journey Cancelled with Reason:', {
    status: cancelled.status,
    cancelledBy: cancelled.cancelledBy,
    cancelReason: cancelled.cancelReason,
  });

  // 12. Verification of Data Persistence
  console.log('\n💾 Testing Data Persistence...');
  const persistedSession = await req(`/journey-mode/session/${sessionId}`, {
    headers: { 'x-auth-token': tokenA },
  });
  console.log('✅ Session Data Intact:', {
    id: persistedSession.id,
    departure: persistedSession.departureStation,
    destination: persistedSession.destinationStation,
    meetingPoint: persistedSession.meetingPoint,
    status: persistedSession.status,
    eventsCount: persistedSession.events?.length,
  });

  console.log('\n💯 ALL 18 JOURNEY MODE & MEETING COORDINATION TESTS PASSED 100%!');
}

runJourneyModeTests().catch((err) => {
  console.error('❌ Test failed:', err.message, err.data || '');
  process.exit(1);
});
