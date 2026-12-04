/**
 * Metro Buddy — Notifications & Onboarding Integration Test Suite
 */

require('dotenv').config();
const db = require('./supabaseDb');
const { notifyUser, TYPE_TO_CATEGORY } = require('./services/notificationService');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n🧪 Starting Notifications + Onboarding Test Suite...\n');

  const testUserId = 'test_user_' + Date.now();
  const buddyUserId = 'test_buddy_' + Date.now();

  // 1. Create test users
  await db.createUser({
    id: testUserId,
    phone: '+919810099901',
    anonymousHandle: 'TestRider',
    hasOnboarded: false,
    verificationTier: 1,
    trustScore: 100,
  });

  await db.createUser({
    id: buddyUserId,
    phone: '+919810099902',
    anonymousHandle: 'BuddyRider',
    hasOnboarded: true,
    verificationTier: 2,
    trustScore: 98,
  });

  const createdUser = await db.findUserById(testUserId);
  assert(createdUser !== null, 'Test user created in database');
  assert(createdUser.hasOnboarded === false, 'Initial onboarding state is false for new user');

  // 2. Test Onboarding State Persistence
  await db.setUserOnboarded(testUserId, true);
  const onboardedUser = await db.findUserById(testUserId);
  assert(onboardedUser.hasOnboarded === true, 'setUserOnboarded successfully marks user as onboarded');

  // 3. Test Notification Preferences
  const initialPrefs = await db.getUserNotificationPreferences(testUserId);
  assert(initialPrefs.connection_requests === true, 'Default connection_requests preference is true');
  assert(initialPrefs.safety === true, 'Default safety preference is true');

  // Update preferences: disable messages
  const updatedPrefs = await db.updateUserNotificationPreferences(testUserId, {
    messages: false,
    safety: false, // Should NOT be allowed to disable safety
  });
  assert(updatedPrefs.messages === false, 'Successfully disabled messages preference');
  assert(updatedPrefs.safety === true, 'Safety preference remains true (cannot be disabled)');

  // 4. Test Notification Creation & Filtering by Preferences
  // Try sending a message notification to testUserId (should be suppressed because messages is false)
  const suppressedNotif = await notifyUser({
    userId: testUserId,
    type: 'message',
    title: 'New Message',
    body: 'Secret raw text that should not leak',
    referenceType: 'chat',
    referenceId: 'conv_123',
  });
  assert(suppressedNotif === null, 'Message notification suppressed when messages preference is disabled');

  // Re-enable messages
  await db.updateUserNotificationPreferences(testUserId, { messages: true });

  // Now send a message notification (should succeed & be privacy-sanitized)
  const msgNotif = await notifyUser({
    userId: testUserId,
    type: 'message',
    title: 'New Message',
    body: 'You have a new message from BuddyRider.',
    referenceType: 'chat',
    referenceId: 'conv_123',
  });
  assert(msgNotif !== null, 'Message notification created when preference is enabled');
  assert(msgNotif.body === 'You have a new message from BuddyRider.', 'Notification body properly sanitized');
  assert(msgNotif.referenceType === 'chat', 'Reference type correctly set to chat');
  assert(msgNotif.referenceId === 'conv_123', 'Reference ID correctly set to conversation ID');

  // 5. Test Media Message Notification
  const mediaNotif = await notifyUser({
    userId: testUserId,
    type: 'media',
    title: 'New Message',
    body: 'BuddyRider sent you a voice message.',
    referenceType: 'chat',
    referenceId: 'conv_123',
  });
  assert(mediaNotif !== null, 'Media notification created successfully');
  assert(mediaNotif.body.includes('voice message'), 'Media type reflected in notification body');

  // 6. Test Connection Request & Acceptance Notifications
  const reqNotif = await notifyUser({
    userId: testUserId,
    type: 'connection_request',
    title: 'New Connection Request',
    body: 'BuddyRider sent you a connection request for your metro commute.',
    referenceType: 'connection',
    referenceId: 'req_456',
  });
  assert(reqNotif !== null, 'Connection request notification created');

  const acceptedNotif = await notifyUser({
    userId: testUserId,
    type: 'connection_accepted',
    title: 'Connection Accepted',
    body: 'BuddyRider accepted your connection request. Say hello!',
    referenceType: 'chat',
    referenceId: 'conv_123',
  });
  assert(acceptedNotif !== null, 'Connection accepted notification created');

  // 7. Test Journey Notifications
  const meetingNotif = await notifyUser({
    userId: testUserId,
    type: 'meeting_confirmed',
    title: 'Meeting Confirmed',
    body: 'BuddyRider confirmed the meeting point at Platform 2, Gate 4.',
    referenceType: 'journey',
    referenceId: 'session_789',
  });
  assert(meetingNotif !== null, 'Meeting confirmed notification created');

  const arrivalNotif = await notifyUser({
    userId: testUserId,
    type: 'meeting_arrived',
    title: 'Buddy at Station',
    body: 'BuddyRider is at the station.',
    referenceType: 'journey',
    referenceId: 'session_789',
  });
  assert(arrivalNotif !== null, 'Arrival notification created');

  const journeyStartNotif = await notifyUser({
    userId: testUserId,
    type: 'journey_started',
    title: 'Journey Started',
    body: 'BuddyRider started the journey. Safe travels!',
    referenceType: 'journey',
    referenceId: 'session_789',
  });
  assert(journeyStartNotif !== null, 'Journey started notification created');

  const journeyCompletedNotif = await notifyUser({
    userId: testUserId,
    type: 'journey_completed',
    title: 'Journey Completed',
    body: 'Your journey has been completed. Leave feedback for your buddy!',
    referenceType: 'journey',
    referenceId: 'session_789',
  });
  assert(journeyCompletedNotif !== null, 'Journey completed notification created');

  // 8. Test Unread Count & Query
  const initialUnread = await db.getUnreadNotificationCount(testUserId);
  assert(initialUnread >= 8, `Unread notification count correctly calculated (${initialUnread})`);

  const list = await db.getUserNotifications(testUserId, { limit: 20 });
  assert(list.length >= 8, `Retrieved ${list.length} notifications for user`);
  assert(list[0].isRead === false, 'Latest notification is initially unread');

  // 9. Test Mark Single As Read
  await db.markNotificationRead(msgNotif.id, testUserId);
  const updatedCount = await db.getUnreadNotificationCount(testUserId);
  assert(updatedCount === initialUnread - 1, 'Marking single notification read decrements unread count');

  // 10. Test Mark All As Read
  await db.markAllNotificationsRead(testUserId);
  const finalUnread = await db.getUnreadNotificationCount(testUserId);
  assert(finalUnread === 0, 'Marking all read sets unread count to 0');

  // 11. Test Delete Notification
  await db.deleteNotification(msgNotif.id, testUserId);
  const afterDeleteList = await db.getUserNotifications(testUserId);
  const deletedFound = afterDeleteList.some((n) => n.id === msgNotif.id);
  assert(!deletedFound, 'Deleted notification is removed from user notification list');

  // 12. Test Push Token Storage
  await db.updateUserPushToken(testUserId, 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]');
  const userWithToken = await db.findUserById(testUserId);
  assert(userWithToken.pushToken === 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]', 'Push token successfully stored');

  console.log(`\n========================================`);
  console.log(`Tests Complete: ${passed} passed, ${failed} failed.`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
