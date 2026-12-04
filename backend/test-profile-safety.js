/**
 * Metro Buddy — Profile + Trust + Safety Integration Tests
 */
require('dotenv').config();
const db = require('./supabaseDb');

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

async function run() {
  console.log('\n🧪 Metro Buddy — Profile + Trust + Safety Tests\n');

  // Seed users
  const userA = { id: 'test_profile_A', phone: '+919999990001', email: 'profileA@test.dev', anonymousHandle: 'ProfileA', verificationTier: 2, trustScore: 90 };
  const userB = { id: 'test_profile_B', phone: '+919999990002', email: 'profileB@test.dev', anonymousHandle: 'ProfileB', verificationTier: 2, trustScore: 85 };
  await db.createUser(userA);
  await db.createUser(userB);
  console.log('👥 Test users created\n');

  // 1. Update profile
  console.log('1️⃣  Profile update');
  const updated = await db.updateUserProfile(userA.id, { handle: 'ProfileA_Updated', bio: 'Love metro commuting!', age: 25, gender: 'Male' });
  assert(updated?.anonymousHandle === 'ProfileA_Updated', 'Handle updated');
  assert(updated?.bio === 'Love metro commuting!', 'Bio updated');
  assert(updated?.age === 25, 'Age updated');
  assert(updated?.gender === 'Male', 'Gender updated');

  // 2. Profile photo path update
  console.log('\n2️⃣  Profile photo');
  const withPhoto = await db.updateUserProfilePhoto(userA.id, 'profiles/test_profile_A/avatar.jpg');
  assert(withPhoto?.profilePhotoPath === 'profiles/test_profile_A/avatar.jpg', 'Photo path saved');

  // 3. Public profile — private data hidden
  console.log('\n3️⃣  Public profile data sanitation');
  const pub = await db.getPublicUserProfile(userA.id);
  assert(pub !== null, 'Public profile returned');
  assert(pub.id === userA.id, 'Correct user ID');
  assert(pub.phone === undefined, 'Phone NOT in public profile');
  assert(pub.email === undefined, 'Email NOT in public profile');
  assert(typeof pub.badges === 'object', 'Badges array present');
  assert(pub.badges.includes('✓ Email Verified'), 'Email verified badge set');

  // 4. Block user
  console.log('\n4️⃣  Block/unblock');
  await db.blockUser(userA.id, userB.id);
  assert(db.isBlocked(userA.id, userB.id) === true, 'User B is blocked by A');

  // 5. Find blocked users
  const blockedList = await db.findBlockedUsers(userA.id);
  assert(Array.isArray(blockedList), 'findBlockedUsers returns array');
  assert(blockedList.some((u) => u.id === userB.id), 'User B appears in blocked list');

  // 6. Unblock user
  await db.unblockUser(userA.id, userB.id);
  assert(db.isBlocked(userA.id, userB.id) === false, 'User B is unblocked');

  // 7. Submit report
  console.log('\n5️⃣  Report system');
  const report = await db.createReport({
    reporterUserId: userA.id,
    reportedUserId: userB.id,
    category: 'Harassment',
    description: 'Test report from integration test',
  });
  assert(report?.id?.startsWith('rep_'), 'Report created with ID');
  assert(report?.status === 'OPEN', 'Report status is OPEN');

  // 8. Reported user cannot see reports (just verify reporter query works and is isolated)
  const myReports = await db.findReports({ reporterUserId: userA.id });
  const theirReports = await db.findReports({ reporterUserId: userB.id });
  assert(myReports.some((r) => r.id === report.id), 'Reporter can find own report');
  assert(!theirReports.some((r) => r.id === report.id), 'Reported user cannot see report via reporterUserId query');

  // 9. Journey feedback
  console.log('\n6️⃣  Journey feedback');
  const fakeSessionId = 'test_session_fbk_001';
  const feedback = await db.createJourneyFeedback({
    journeySessionId: fakeSessionId,
    fromUserId: userA.id,
    toUserId: userB.id,
    rating: 5,
    tags: ['Friendly', 'On time'],
    comment: 'Great commute partner!',
  });
  assert(feedback?.id?.startsWith('fbk_'), 'Feedback created with ID');
  assert(feedback?.rating === 5, 'Rating stored correctly');
  assert(Array.isArray(feedback?.tags) && feedback.tags.includes('Friendly'), 'Tags stored');

  // 10. Duplicate feedback rejected
  let dupBlocked = false;
  try {
    await db.createJourneyFeedback({ journeySessionId: fakeSessionId, fromUserId: userA.id, toUserId: userB.id, rating: 3 });
  } catch (err) {
    dupBlocked = err.status === 400 || err.message.includes('already submitted');
  }
  assert(dupBlocked, 'Duplicate feedback correctly rejected');

  // 11. Check feedback stored
  const found = await db.findJourneyFeedback(fakeSessionId, userA.id);
  assert(found?.id === feedback.id, 'findJourneyFeedback returns correct record');

  // 12. Deactivate account
  console.log('\n7️⃣  Account management');
  const deactivated = await db.deactivateAccount(userB.id);
  assert(deactivated?.isDeactivated === true, 'Account marked as deactivated');
  assert(deactivated?.deactivatedAt !== null, 'Deactivated timestamp set');

  // 13. Cleanup (delete test accounts)
  await db.deleteAccount(userA.id);
  await db.deleteAccount(userB.id);
  const deletedA = await db.findUserById(userA.id);
  assert(deletedA === null, 'User A deleted from mock cache');

  // Summary
  console.log(`\n${'─'.repeat(50)}`);
  console.log(`📊 Results: ${passed} passed, ${failed} failed`);
  if (failed === 0) {
    console.log('🎉 All profile + safety tests passed!\n');
  } else {
    console.log('⚠️  Some tests failed. Review above.\n');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('💥 Test runner error:', err);
  process.exit(1);
});
