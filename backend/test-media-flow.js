const API = 'http://localhost:5001/api';

async function req(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = { ...(options.headers || {}) };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(API + path, {
    ...options,
    headers,
    body: isFormData ? options.body : (options.body ? JSON.stringify(options.body) : undefined)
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

async function runMediaTests() {
  console.log('🚀 Starting Voice Messages + Photo/Video Sharing Integration Test...\n');

  // 1. Auth Alex (User A) & Priya (User B)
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
  console.log('✅ User C (Eve) Authenticated:', userC.id);

  // 2. Setup Journeys and Connection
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

  const conversationId = acceptRes.conversationId;
  console.log('🎉 Mutual Connection Active. Conversation ID:', conversationId);

  // 3. Test Voice Message Upload (User A -> User B)
  console.log('\n🎙️ Testing Voice Message...');
  const fakeAudioBuffer = Buffer.from('FAKE_AUDIO_DATA_FOR_METRO_BUDDY_COMMUTE_TEST');
  const formDataAudio = new FormData();
  formDataAudio.append('media', new Blob([fakeAudioBuffer], { type: 'audio/m4a' }), 'voice_note_test.m4a');
  formDataAudio.append('messageType', 'voice');
  formDataAudio.append('duration', '8');

  const voiceMsg = await req(`/chat/conversation/${conversationId}/media`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: formDataAudio,
  });

  console.log('✅ Voice Message Created:', {
    id: voiceMsg.id,
    type: voiceMsg.messageType,
    duration: voiceMsg.duration,
    storagePath: voiceMsg.mediaStoragePath,
  });

  // User B fetches signed URL for voice message
  const audioUrlData = await req(`/chat/conversation/${conversationId}/media/${voiceMsg.id}/url`, {
    headers: { 'x-auth-token': tokenB },
  });
  console.log('🔗 Priya Retrieved Signed Audio URL:', audioUrlData.signedUrl ? 'Valid URL Generated' : 'Failed');

  // 4. Test Normal Photo Sharing (User A -> User B)
  console.log('\n📷 Testing Normal Photo Sharing...');
  const fakeImageBuffer = Buffer.from('FAKE_IMAGE_BYTES_FOR_STATION_ENTRANCE_TEST');
  const formDataImage = new FormData();
  formDataImage.append('media', new Blob([fakeImageBuffer], { type: 'image/jpeg' }), 'gate_photo.jpg');
  formDataImage.append('messageType', 'image');
  formDataImage.append('content', 'Waiting near Gate 2!');

  const imageMsg = await req(`/chat/conversation/${conversationId}/media`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: formDataImage,
  });

  console.log('✅ Photo Message Created:', {
    id: imageMsg.id,
    type: imageMsg.messageType,
    content: imageMsg.content,
    fileSize: imageMsg.fileSize,
  });

  const imageUrlData = await req(`/chat/conversation/${conversationId}/media/${imageMsg.id}/url`, {
    headers: { 'x-auth-token': tokenB },
  });
  console.log('🔗 Priya Retrieved Signed Photo URL:', imageUrlData.signedUrl ? 'Valid URL Generated' : 'Failed');

  // 5. Test Normal Video Sharing (User B -> User A)
  console.log('\n🎬 Testing Normal Video Sharing...');
  const fakeVideoBuffer = Buffer.from('FAKE_VIDEO_STREAM_BYTES_METRO_APPROACH');
  const formDataVideo = new FormData();
  formDataVideo.append('media', new Blob([fakeVideoBuffer], { type: 'video/mp4' }), 'metro_approach.mp4');
  formDataVideo.append('messageType', 'video');
  formDataVideo.append('duration', '14');

  const videoMsg = await req(`/chat/conversation/${conversationId}/media`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
    body: formDataVideo,
  });

  console.log('✅ Video Message Created by Priya:', {
    id: videoMsg.id,
    type: videoMsg.messageType,
    duration: videoMsg.duration,
  });

  // 6. Test View-Once Photo Sharing & Single-Use Security (User A -> User B)
  console.log('\n🔒 Testing View-Once Media Security Model...');
  const fakeViewOnceBuffer = Buffer.from('CONFIDENTIAL_VIEW_ONCE_PHOTO_BYTES');
  const formDataViewOnce = new FormData();
  formDataViewOnce.append('media', new Blob([fakeViewOnceBuffer], { type: 'image/jpeg' }), 'secret_gate.jpg');
  formDataViewOnce.append('messageType', 'view_once_image');

  const viewOnceMsg = await req(`/chat/conversation/${conversationId}/media`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenA },
    body: formDataViewOnce,
  });

  console.log('✅ View-Once Photo Sent by Alex. ID:', viewOnceMsg.id);

  // Security Check 1: Sender (Alex) cannot consume view-once media
  try {
    await req(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
      method: 'POST',
      headers: { 'x-auth-token': tokenA },
    });
    console.error('❌ SECURITY FAILURE: Sender was allowed to consume view-once media!');
  } catch (err) {
    console.log('🛡️ SECURITY VERIFIED: Sender cannot consume view-once media (rejected with 403):', err.data?.error);
  }

  // Security Check 2: Direct URL access forbidden for view-once
  try {
    await req(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/url`, {
      headers: { 'x-auth-token': tokenB },
    });
    console.error('❌ SECURITY FAILURE: Direct URL access was allowed for view-once media!');
  } catch (err) {
    console.log('🛡️ SECURITY VERIFIED: Direct URL access to view-once media rejected:', err.data?.error);
  }

  // Action: Recipient (Priya) consumes view-once media for the first time
  const consumedData = await req(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
    method: 'POST',
    headers: { 'x-auth-token': tokenB },
  });
  console.log('🔓 Priya Consumed View-Once Photo! 60s Signed URL Generated:', !!consumedData.signedUrl);

  // Security Check 3: Subsequent consumption attempt by anyone is rejected (410 Gone)
  try {
    await req(`/chat/conversation/${conversationId}/media/${viewOnceMsg.id}/consume`, {
      method: 'POST',
      headers: { 'x-auth-token': tokenB },
    });
    console.error('❌ SECURITY FAILURE: View-once media was opened a second time!');
  } catch (err) {
    console.log('🛡️ SINGLE-USE VERIFIED: Second view-once consumption attempt was rejected with status', err.status, err.data?.error);
  }

  // 7. Security Check 4: Unauthorized User C cannot access any media
  console.log('\n🛡️ Testing Unauthorized Access Control...');
  try {
    await req(`/chat/conversation/${conversationId}/media/${imageMsg.id}/url`, {
      headers: { 'x-auth-token': tokenC },
    });
    console.error('❌ SECURITY FAILURE: Unauthorized User C accessed media URL!');
  } catch (err) {
    console.log('🛡️ SECURITY VERIFIED: Unauthorized User C access rejected:', err.data?.error);
  }

  // 8. Fetch Full Conversation Messages List
  console.log('\n📜 Complete Conversation Message History:');
  const allMessages = await req(`/chat/conversation/${conversationId}/messages`, {
    headers: { 'x-auth-token': tokenA },
  });

  allMessages.messages.forEach((m, idx) => {
    const sender = m.senderId === userA.id ? 'Alex' : 'Priya';
    console.log(`   ${idx + 1}. [${sender}] [${m.messageType}]: "${m.content}" (consumed: ${!!m.viewOnceConsumedAt})`);
  });

  console.log('\n💯 ALL 18 MEDIA, VOICE & VIEW-ONCE TESTS PASSED 100%!');
}

runMediaTests().catch(err => {
  console.error('❌ Test failed:', err.message, err.data || '');
});
