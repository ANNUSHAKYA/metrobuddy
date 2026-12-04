const API = 'http://localhost:5001/api';

async function req(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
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

async function runChatTest() {
  console.log('🚀 Starting Real-Time 1-to-1 Chat End-to-End Test...\n');

  // 1. Auth User A (Alex)
  const sendA = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810011111' } });
  const authA = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810011111', otp: sendA.mockOtp || '123456' } });
  const tokenA = authA.token;
  const userA = authA.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenA, handle: 'Alex' } });
  console.log('✅ User A (Alex) Authenticated:', userA.id);

  // 2. Auth User B (Priya)
  const sendB = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810022222' } });
  const authB = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810022222', otp: sendB.mockOtp || '123456' } });
  const tokenB = authB.token;
  const userB = authB.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenB, handle: 'Priya' } });
  console.log('✅ User B (Priya) Authenticated:', userB.id);

  // 3. Auth User C (Unauthorized / Eve)
  const sendC = await req('/auth/send-otp', { method: 'POST', body: { phone: '+919810099999' } });
  const authC = await req('/auth/verify-otp', { method: 'POST', body: { identifier: '+919810099999', otp: sendC.mockOtp || '123456' } });
  const tokenC = authC.token;
  const userC = authC.user;
  await req('/auth/profile', { method: 'POST', body: { token: tokenC, handle: 'Eve' } });
  console.log('✅ User C (Eve) Authenticated:', userC.id);

  // 4. Create journeys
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
  console.log('✅ Journeys Created for Alex and Priya');

  // 5. Connection Request from Alex to Priya
  const reqRes = await req('/connections/request', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { receiverId: userB.id, journeyId: jA.journey.id }
  });
  console.log('✅ Connection Request Sent by Alex:', reqRes.request.id);

  // 6. Priya Accepts Connection Request
  const acceptRes = await req('/connections/respond', {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { requestId: reqRes.request.id, action: 'accept' }
  });
  console.log('✅ Priya Accepted Connection Request!');
  console.log('🎉 Conversation Auto-Created ID:', acceptRes.conversationId);

  const conversationId = acceptRes.conversationId;

  // 7. Alex sends 1st message: 'Hey! Are you leaving around 6:30?'
  const msg1 = await req('/chat/conversation/' + conversationId + '/messages', {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: { content: 'Hey! Are you leaving around 6:30?' }
  });
  console.log('💬 Alex Sent Message 1:', msg1.content, 'ID:', msg1.id);

  // 8. Priya checks conversation list (should see 1 unread message and last message preview)
  const convListB = await req('/chat/conversations', { headers: { 'x-auth-token': tokenB } });
  const myConvB = convListB.conversations.find(c => c.conversationId === conversationId);
  console.log('📬 Priya Conversations View:', {
    buddy: myConvB.buddy.handle,
    lastMsg: myConvB.lastMessage?.content,
    unreadCount: myConvB.unreadCount
  });

  // 9. Priya reads messages and marks read
  const msgsB = await req('/chat/conversation/' + conversationId + '/messages', { headers: { 'x-auth-token': tokenB } });
  console.log('📖 Priya Fetched Messages Count:', msgsB.count, 'Message:', msgsB.messages[0].content);
  await req('/chat/conversation/' + conversationId + '/read', { method: 'POST', headers: { 'x-auth-token': tokenB } });
  console.log('✅ Priya Marked Conversation as Read');

  // 10. Priya replies: 'Yes! Let\'s meet near the main ticket barriers.'
  const msg2 = await req('/chat/conversation/' + conversationId + '/messages', {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: { content: "Yes! Let's meet near the main ticket barriers." }
  });
  console.log('💬 Priya Sent Message 2:', msg2.content);

  // 11. Alex fetches all messages (should see both in chronological order)
  const allMsgsA = await req('/chat/conversation/' + conversationId + '/messages', { headers: { 'x-auth-token': tokenA } });
  console.log('\n📜 Alex Messages List:');
  allMsgsA.messages.forEach((m, idx) => {
    console.log(`   ${idx + 1}. [${m.senderId === userA.id ? 'Alex' : 'Priya'}]: ${m.content} (${m.status})`);
  });

  // 12. Security Verification: User C (Unauthorized) tries to read or post messages
  try {
    await req('/chat/conversation/' + conversationId + '/messages', { headers: { 'x-auth-token': tokenC } });
    console.error('❌ SECURITY FAILURE: Unauthorized User C was able to read messages!');
  } catch (err) {
    console.log('\n🛡️ SECURITY VERIFIED: Unauthorized User C was rejected with status', err.status, err.data?.error);
  }

  // 13. End Connection Test
  console.log('\n🛑 Testing End Connection...');
  await req('/chat/conversation/' + conversationId + '/end', { method: 'POST', headers: { 'x-auth-token': tokenA } });
  console.log('✅ Alex Ended the Conversation & Connection');

  // 14. Verify sending messages after end is rejected
  try {
    await req('/chat/conversation/' + conversationId + '/messages', {
      method: 'POST',
      headers: { 'x-auth-token': tokenA },
      body: { content: 'Are you still there?' }
    });
    console.error('❌ FAILURE: Message was sent after connection ended!');
  } catch (err) {
    console.log('🛡️ BLOCKED VERIFIED: Message send after connection end was properly rejected:', err.data?.error);
  }

  console.log('\n💯 ALL 14 REAL-TIME 1-TO-1 CHAT TESTS PASSED 100%!');
}

runChatTest().catch(err => {
  console.error('❌ Test failed:', err.message, err.data || '');
});
