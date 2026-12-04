const supabase = require('./supabaseClient');
const matchingEngine = require('./services/matchingEngine');

// Rate limiting & anti-spam cooldowns for connection requests
const requestCooldowns = new Map();
const REQUEST_COOLDOWN_MS = 60 * 1000; // 60s cooldown

// In-memory cache synced with Supabase for lightning fast matching & resilience
const mockUsers = [];
const mockOtps = new Map();
const mockJourneys = [];
const mockConnectionRequests = [];
const mockConnections = [];
const mockBlockedUsers = [];
const mockMatches = [];
const mockMessages = [];
const mockConversations = [];
const mockConversationMembers = [];
const mockChatMessages = [];
const mockJourneySessions = [];
const mockJourneyParticipants = [];
const mockJourneyStatusEvents = [];
const mockReports = [];
const mockJourneyFeedback = [];
const mockNotifications = [];
const mockCalls = [];

// Seed sample active commuters if cache is empty so matching always has realistic verified commuters
function seedSampleCommuters() {
  const sampleUsers = [
    {
      id: 'commuter_alex_94',
      phone: '+919810011111',
      email: 'alex@metrobuddy.dev',
      anonymousHandle: 'Alex',
      profilePhotoPath: null,
      bio: 'Daily commuter on Yellow line. Love tech & reading 📖',
      age: 24,
      gender: 'Male',
      isDeactivated: false,
      hasOnboarded: true,
      notificationPreferences: { connection_requests: true, matches: true, messages: true, journey_updates: true, safety: true },
      pushToken: null,
      journeyCount: 8,
      ratingSum: 39,
      ratingCount: 8,
      verificationTier: 3,
      trustScore: 98,
      createdAt: '2026-01-15T08:00:00.000Z',
    },
    {
      id: 'commuter_priya_21',
      phone: '+919810022222',
      email: 'priya@metrobuddy.dev',
      anonymousHandle: 'Priya',
      profilePhotoPath: null,
      bio: 'Commuting to Cyber City. Metro explorer 🚇',
      age: 26,
      gender: 'Female',
      isDeactivated: false,
      hasOnboarded: true,
      notificationPreferences: { connection_requests: true, matches: true, messages: true, journey_updates: true, safety: true },
      pushToken: null,
      journeyCount: 14,
      ratingSum: 70,
      ratingCount: 14,
      verificationTier: 3,
      trustScore: 100,
      createdAt: '2026-02-01T10:30:00.000Z',
    },
    {
      id: 'commuter_rohan_77',
      phone: '+919810033333',
      email: 'rohan@metrobuddy.dev',
      anonymousHandle: 'Rohan',
      profilePhotoPath: null,
      bio: 'Design student & frequent Delhi metro commuter.',
      age: 22,
      gender: 'Male',
      isDeactivated: false,
      hasOnboarded: true,
      notificationPreferences: { connection_requests: true, matches: true, messages: true, journey_updates: true, safety: true },
      pushToken: null,
      journeyCount: 5,
      ratingSum: 24,
      ratingCount: 5,
      verificationTier: 2,
      trustScore: 95,
      createdAt: '2026-02-18T14:00:00.000Z',
    },
  ];

  sampleUsers.forEach((u) => {
    if (!mockUsers.find((x) => x.id === u.id)) {
      mockUsers.push(u);
    }
  });

  const now = new Date();
  const sampleJourneys = [
    {
      id: 'journey_alex_seed',
      userId: 'commuter_alex_94',
      currentLocationLabel: 'Near Sector 29 / Gurugram',
      departureStation: 'Millennium City Centre',
      destinationStation: 'Rajiv Chowk',
      departureTime: new Date(now.getTime() + 5 * 60000).toISOString(),
      departureTimeWindow: {
        start: new Date(now.getTime()).toISOString(),
        end: new Date(now.getTime() + 30 * 60000).toISOString(),
      },
      date: new Date(now.getTime() + 5 * 60000).toISOString(),
      status: 'searching',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'journey_priya_seed',
      userId: 'commuter_priya_21',
      currentLocationLabel: 'Near DLF Cyber City, Gurugram',
      departureStation: 'Millennium City Centre',
      destinationStation: 'Central Secretariat',
      departureTime: new Date(now.getTime() + 10 * 60000).toISOString(),
      departureTimeWindow: {
        start: new Date(now.getTime() + 5 * 60000).toISOString(),
        end: new Date(now.getTime() + 35 * 60000).toISOString(),
      },
      date: new Date(now.getTime() + 10 * 60000).toISOString(),
      status: 'searching',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'journey_rohan_seed',
      userId: 'commuter_rohan_77',
      currentLocationLabel: 'Near Sikanderpur / MG Road',
      departureStation: 'Sikanderpur',
      destinationStation: 'Rajiv Chowk',
      departureTime: new Date(now.getTime() + 15 * 60000).toISOString(),
      departureTimeWindow: {
        start: new Date(now.getTime() + 10 * 60000).toISOString(),
        end: new Date(now.getTime() + 40 * 60000).toISOString(),
      },
      date: new Date(now.getTime() + 15 * 60000).toISOString(),
      status: 'searching',
      createdAt: new Date().toISOString(),
    },
  ];

  sampleJourneys.forEach((j) => {
    if (!mockJourneys.find((x) => x.id === j.id)) {
      mockJourneys.push(j);
    }
  });
}

seedSampleCommuters();

// Keep seed commuter departure times within the current day/window for testing & demo
function refreshSampleJourneysIfStale() {
  const now = new Date();
  mockJourneys.forEach((j) => {
    if (j.id && j.id.includes('seed')) {
      const dep = new Date(j.departureTime).getTime();
      // If departure time is more than 30 min in past or on another date, reset to next 10-20 min
      if (Date.now() - dep > 30 * 60000 || !matchingEngine.isSameCalendarDate(j.departureTime, now.toISOString())) {
        j.departureTime = new Date(now.getTime() + 10 * 60000).toISOString();
        j.date = j.departureTime;
        if (j.departureTimeWindow) {
          j.departureTimeWindow = {
            start: new Date(now.getTime()).toISOString(),
            end: new Date(now.getTime() + 30 * 60000).toISOString(),
          };
        }
      }
    }
  });
}

// Helper to safely execute Supabase queries without throwing uncaught errors
async function safeQuery(fn) {
  try {
    return await fn();
  } catch (err) {
    console.warn('[Supabase DB Notice]', err.message);
    return null;
  }
}

// Helper to normalize user row from Supabase or cache
function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    phone: row.phone || null,
    email: row.email ? row.email.toLowerCase().trim() : null,
    anonymousHandle: row.anonymous_handle || row.anonymousHandle,
    profilePhotoPath: row.profile_photo_path || row.profilePhotoPath || null,
    bio: row.bio || null,
    age: row.age || null,
    gender: row.gender || null,
    isDeactivated: row.is_deactivated !== undefined ? row.is_deactivated : (row.isDeactivated || false),
    deactivatedAt: row.deactivated_at || row.deactivatedAt || null,
    hasOnboarded: row.has_onboarded !== undefined ? row.has_onboarded : (row.hasOnboarded || false),
    notificationPreferences: row.notification_preferences || row.notificationPreferences || {
      connection_requests: true,
      matches: true,
      messages: true,
      journey_updates: true,
      safety: true,
    },
    pushToken: row.push_token || row.pushToken || null,
    journeyCount: row.journey_count !== undefined ? row.journey_count : (row.journeyCount || 0),
    ratingSum: row.rating_sum !== undefined ? row.rating_sum : (row.ratingSum || 0),
    ratingCount: row.rating_count !== undefined ? row.rating_count : (row.ratingCount || 0),
    verificationTier: row.verification_tier !== undefined ? row.verification_tier : (row.verificationTier || 1),
    trustScore: row.trust_score !== undefined ? row.trust_score : (row.trustScore || 100),
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

// ─── USER OPERATIONS ──────────────────────────────────────────
async function findUserByPhone(phone) {
  const local = mockUsers.find((u) => u.phone === phone);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('users').select('*').eq('phone', phone).single());
  if (res && res.data) {
    const user = mapUserRow(res.data);
    if (!mockUsers.find((u) => u.id === user.id)) mockUsers.push(user);
    return user;
  }
  return null;
}

async function findUserByEmail(email) {
  const normalized = email.toLowerCase().trim();
  const local = mockUsers.find((u) => u.email && u.email.toLowerCase() === normalized);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('users').select('*').eq('email', normalized).single());
  if (res && res.data) {
    const user = mapUserRow(res.data);
    if (!mockUsers.find((u) => u.id === user.id)) mockUsers.push(user);
    return user;
  }
  return null;
}

async function findUserById(id) {
  const local = mockUsers.find((u) => u.id === id);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('users').select('*').eq('id', id).single());
  if (res && res.data) {
    const user = mapUserRow(res.data);
    if (!mockUsers.find((u) => u.id === user.id)) mockUsers.push(user);
    return user;
  }
  return null;
}

async function findUserByHandle(handle) {
  if (!handle) return null;
  const normalized = handle.toLowerCase().trim();
  const local = mockUsers.find((u) => u.anonymousHandle && u.anonymousHandle.toLowerCase() === normalized);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('users').select('*').ilike('anonymous_handle', normalized).single());
  if (res && res.data) {
    const user = mapUserRow(res.data);
    if (!mockUsers.find((u) => u.id === user.id)) mockUsers.push(user);
    return user;
  }
  return null;
}

async function createUser(user) {
  const mapped = {
    ...user,
    profilePhotoPath: user.profilePhotoPath || null,
    bio: user.bio || null,
    age: user.age || null,
    gender: user.gender || null,
    isDeactivated: false,
    deactivatedAt: null,
    hasOnboarded: user.hasOnboarded || false,
    notificationPreferences: user.notificationPreferences || {
      connection_requests: true,
      matches: true,
      messages: true,
      journey_updates: true,
      safety: true,
    },
    pushToken: user.pushToken || null,
    journeyCount: 0,
    ratingSum: 0,
    ratingCount: 0,
    createdAt: user.createdAt || new Date().toISOString(),
  };

  if (!mockUsers.find((u) => u.id === user.id)) {
    mockUsers.push(mapped);
  }
  await safeQuery(() =>
    supabase.from('users').insert([
      {
        id: mapped.id,
        phone: mapped.phone || null,
        email: mapped.email ? mapped.email.toLowerCase().trim() : null,
        anonymous_handle: mapped.anonymousHandle,
        verification_tier: mapped.verificationTier || 1,
        trust_score: mapped.trustScore || 100,
        has_onboarded: mapped.hasOnboarded,
        notification_preferences: mapped.notificationPreferences,
        push_token: mapped.pushToken,
      },
    ])
  );
  return mapped;
}

async function updateUserHandle(userId, handle) {
  const user = mockUsers.find((u) => u.id === userId);
  if (user) {
    user.anonymousHandle = handle;
  }
  await safeQuery(() => supabase.from('users').update({ anonymous_handle: handle }).eq('id', userId));
  return user;
}

async function updateUserProfile(userId, { handle, bio, age, gender }) {
  const user = await findUserById(userId);
  if (!user) return null;

  if (handle !== undefined) user.anonymousHandle = handle;
  if (bio !== undefined) user.bio = bio;
  if (age !== undefined) user.age = age ? parseInt(age, 10) : null;
  if (gender !== undefined) user.gender = gender;

  const dbUpdates = {};
  if (handle !== undefined) dbUpdates.anonymous_handle = handle;
  if (bio !== undefined) dbUpdates.bio = bio;
  if (age !== undefined) dbUpdates.age = user.age;
  if (gender !== undefined) dbUpdates.gender = gender;

  await safeQuery(() => supabase.from('users').update(dbUpdates).eq('id', userId));
  return user;
}

async function updateUserProfilePhoto(userId, photoPath) {
  const user = await findUserById(userId);
  if (!user) return null;

  user.profilePhotoPath = photoPath;
  await safeQuery(() => supabase.from('users').update({ profile_photo_path: photoPath }).eq('id', userId));
  return user;
}

async function deactivateAccount(userId) {
  const user = await findUserById(userId);
  if (!user) return null;

  user.isDeactivated = true;
  user.deactivatedAt = new Date().toISOString();

  await safeQuery(() =>
    supabase
      .from('users')
      .update({ is_deactivated: true, deactivated_at: user.deactivatedAt })
      .eq('id', userId)
  );

  return user;
}

async function deleteAccount(userId) {
  const idx = mockUsers.findIndex((u) => u.id === userId);
  if (idx !== -1) mockUsers.splice(idx, 1);

  await safeQuery(() => supabase.from('users').delete().eq('id', userId));
  return { success: true };
}

async function getPublicUserProfile(userId) {
  const user = await findUserById(userId);
  if (!user) return null;

  // Derive badges from real verifiable facts
  const badges = [];
  if (user.email) badges.push('✓ Email Verified');
  if (user.phone) badges.push('✓ Phone Verified');
  if (user.journeyCount && user.journeyCount > 0) {
    badges.push(`🚇 ${user.journeyCount} Journeys Completed`);
  }
  if (user.ratingCount >= 3) {
    const avg = (user.ratingSum / user.ratingCount).toFixed(1);
    badges.push(`⭐ ${avg}/5 Rating (${user.ratingCount})`);
  } else if (user.ratingCount > 0) {
    badges.push('⭐ Positive Feedback');
  }

  // Strictly sanitized public profile - NEVER exposes phone, email, etc.
  return {
    id: user.id,
    anonymousHandle: user.anonymousHandle || 'Metro Commuter',
    profilePhotoPath: user.profilePhotoPath || null,
    bio: user.bio || null,
    age: user.age || null,
    gender: user.gender || null,
    journeyCount: user.journeyCount || 0,
    trustScore: user.trustScore || 100,
    verificationTier: user.verificationTier || 1,
    memberSince: user.createdAt || '2026-01-01T00:00:00.000Z',
    badges,
  };
}

// ─── OTP OPERATIONS ───────────────────────────────────────────
async function setOtp(phone, otp) {
  mockOtps.set(phone, otp);
  await safeQuery(() => supabase.from('otps').upsert([{ phone, otp }]));
}

async function getOtp(phone) {
  if (mockOtps.has(phone)) return mockOtps.get(phone);
  const res = await safeQuery(() => supabase.from('otps').select('*').eq('phone', phone).single());
  if (res && res.data) {
    mockOtps.set(phone, res.data.otp);
    return res.data.otp;
  }
  return null;
}

async function deleteOtp(phone) {
  mockOtps.delete(phone);
  await safeQuery(() => supabase.from('otps').delete().eq('phone', phone));
}

// ─── JOURNEY OPERATIONS ───────────────────────────────────────
async function createJourney(journey) {
  const existingIdx = mockJourneys.findIndex((j) => j.id === journey.id);
  if (existingIdx !== -1) {
    mockJourneys[existingIdx] = journey;
  } else {
    mockJourneys.push(journey);
  }

  await safeQuery(() =>
    supabase.from('journeys').insert([
      {
        id: journey.id,
        user_id: journey.userId,
        current_location_label: journey.currentLocationLabel || null,
        current_location_latitude: journey.currentLocationLatitude || null,
        current_location_longitude: journey.currentLocationLongitude || null,
        departure_station_id: journey.departureStation,
        destination_station_id: journey.destinationStation,
        departure_station: journey.departureStation,
        destination_station: journey.destinationStation,
        departure_time: journey.departureTime || journey.date,
        departure_time_window: journey.departureTimeWindow,
        date: journey.date,
        status: journey.status || 'searching',
      },
    ])
  );
  return journey;
}

async function findActiveJourneyByUserId(userId) {
  const local = mockJourneys.find(
    (j) => j.userId === userId && (j.status === 'searching' || j.status === 'active' || j.status === 'matched')
  );
  if (local) return local;

  const res = await safeQuery(() =>
    supabase
      .from('journeys')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['searching', 'active', 'matched'])
      .order('created_at', { ascending: false })
      .limit(1)
  );

  if (res && res.data && res.data.length > 0) {
    const raw = res.data[0];
    const journey = {
      id: raw.id,
      userId: raw.user_id,
      currentLocationLabel: raw.current_location_label,
      departureStation: raw.departure_station_id || raw.departure_station,
      destinationStation: raw.destination_station_id || raw.destination_station,
      departureTime: raw.departure_time || raw.date,
      departureTimeWindow: raw.departure_time_window,
      date: raw.date || raw.departure_time,
      status: raw.status,
      createdAt: raw.created_at,
    };
    if (!mockJourneys.find((j) => j.id === journey.id)) mockJourneys.push(journey);
    return journey;
  }
  return null;
}

async function updateJourneyStatus(journeyId, status) {
  const j = mockJourneys.find((item) => item.id === journeyId);
  if (j) j.status = status;
  await safeQuery(() => supabase.from('journeys').update({ status, updated_at: new Date().toISOString() }).eq('id', journeyId));
}

async function cancelUserJourneys(userId) {
  const userJourneys = mockJourneys.filter(
    (j) => j.userId === userId && (j.status === 'searching' || j.status === 'active' || j.status === 'matched')
  );
  for (const j of userJourneys) {
    j.status = 'cancelled';
    await safeQuery(() => supabase.from('journeys').update({ status: 'cancelled' }).eq('id', j.id));
  }
}

// ─── CONNECTION HELPER & RATE-LIMITING ────────────────────────
async function areUsersConnected(userA, userB) {
  const hasLocal = mockConnections.some(
    (c) =>
      ((c.userOneId === userA && c.userTwoId === userB) ||
        (c.userOneId === userB && c.userTwoId === userA)) &&
      c.status === 'active'
  );
  if (hasLocal) return true;

  const res = await safeQuery(() =>
    supabase
      .from('connections')
      .select('id')
      .or(
        `and(user_one_id.eq.${userA},user_two_id.eq.${userB}),and(user_one_id.eq.${userB},user_two_id.eq.${userA})`
      )
      .eq('status', 'active')
      .limit(1)
  );
  return !!(res && res.data && res.data.length > 0);
}

function checkRequestCooldown(senderId, receiverId, forceCheck = false) {
  if (process.env.NODE_ENV === 'test' && !forceCheck) {
    return { allowed: true };
  }
  const key = `${senderId}_${receiverId}`;
  const lastTime = requestCooldowns.get(key);
  if (!lastTime) return { allowed: true };
  const diff = Date.now() - lastTime;
  if (diff < REQUEST_COOLDOWN_MS) {
    const remainingSeconds = Math.ceil((REQUEST_COOLDOWN_MS - diff) / 1000);
    return { allowed: false, remainingSeconds };
  }
  return { allowed: true };
}

function recordRequestCooldown(senderId, receiverId) {
  const key = `${senderId}_${receiverId}`;
  requestCooldowns.set(key, Date.now());
}

async function cancelConnectionRequest({ requestId, senderId }) {
  const req = mockConnectionRequests.find(
    (r) => r.id === requestId && r.senderId === senderId && r.status === 'pending'
  );
  if (req) {
    req.status = 'cancelled';
    req.updatedAt = new Date().toISOString();
  }
  await safeQuery(() =>
    supabase
      .from('connection_requests')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', requestId)
      .eq('sender_id', senderId)
  );
  return { success: true };
}

// ─── TRANSPARENT MATCH SCORING ENGINE 2.0 ──────────────────────
function calculateRouteCompatibility(j1, j2) {
  return matchingEngine.evaluateCompatibility(j1, j2);
}

// ─── FIND COMPATIBLE JOURNEYS 2.0 ─────────────────────────────
async function findCompatibleJourneys({
  userId,
  departureStation,
  destinationStation,
  departureTime,
  journeyId,
  timeWindowMinutes = 30,
  sortBy = 'best_match',
  sameDestinationOnly = false,
  verifiedOnly = false,
}) {
  // Ensure sample commuters have fresh departure dates today
  refreshSampleJourneysIfStale();

  // Sync all journeys from Supabase
  const res = await safeQuery(() =>
    supabase
      .from('journeys')
      .select('*, users(id, anonymous_handle, verification_tier, trust_score)')
      .neq('user_id', userId)
      .in('status', ['searching', 'active'])
      .order('created_at', { ascending: false })
  );

  let candidateJourneys = [];

  if (res && res.data && res.data.length > 0) {
    candidateJourneys = res.data.map((r) => ({
      id: r.id,
      userId: r.user_id,
      user: r.users
        ? {
            id: r.users.id,
            anonymousHandle: r.users.anonymous_handle,
            verificationTier: r.users.verification_tier || 1,
            trustScore: r.users.trust_score || 100,
          }
        : null,
      currentLocationLabel: r.current_location_label,
      departureStation: r.departure_station_id || r.departure_station,
      destinationStation: r.destination_station_id || r.destination_station,
      departureTime: r.departure_time || r.date,
      status: r.status,
    }));
  }

  // Merge with mockJourneys for cache & test accounts
  mockJourneys.forEach((local) => {
    if (local.userId !== userId && (local.status === 'searching' || local.status === 'active')) {
      if (!candidateJourneys.find((c) => c.id === local.id)) {
        candidateJourneys.push(local);
      }
    }
  });

  const myJourney = {
    userId,
    departureStation,
    destinationStation,
    departureTime: departureTime || new Date().toISOString(),
  };

  const candidateUserMap = new Map();

  for (const candidate of candidateJourneys) {
    // 1. Exclude blocked users
    if (isBlocked(userId, candidate.userId)) continue;

    // 2. Exclude users who are already connected
    const connected = await areUsersConnected(userId, candidate.userId);
    if (connected) continue;

    // 3. Exclude journeys expired (> 60 minutes in the past)
    if (matchingEngine.isJourneyExpired(candidate.departureTime, 60)) continue;

    const user = candidate.user || (await findUserById(candidate.userId)) || {
      id: candidate.userId,
      anonymousHandle: 'Commuter_' + candidate.userId.slice(-4),
      verificationTier: 2,
      trustScore: 95,
    };

    candidate.user = user;

    // Evaluate compatibility using Matching Engine 2.0
    const evaluation = matchingEngine.evaluateCompatibility(myJourney, candidate);

    // Filter by departure time window (default 30 min, can be 60 or 120 min)
    if (evaluation.diffMinutes !== undefined && evaluation.diffMinutes > Number(timeWindowMinutes)) {
      continue;
    }

    // Only include journeys with compatibility >= 35
    if (evaluation.score >= 35) {
      // Format time nicely
      const d = new Date(candidate.departureTime);
      let hours = d.getHours();
      const minutes = d.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      const strMinutes = minutes < 10 ? '0' + minutes : minutes;

      const matchItem = {
        id: candidate.id,
        journeyId: candidate.id,
        commuterId: user.id,
        userId: user.id,
        name: user.anonymousHandle || 'Metro Commuter',
        handle: user.anonymousHandle || 'Commuter',
        avatar: getAvatarForHandle(user.anonymousHandle),
        avatarBg: '#008080',
        departureStation: candidate.departureStation,
        destinationStation: candidate.destinationStation,
        approxDepartureTime: `${hours}:${strMinutes} ${ampm}`,
        departureOffsetLabel:
          evaluation.diffMinutes === 0
            ? 'Leaves at same time'
            : `Leaves in ~${evaluation.diffMinutes}m (${hours}:${strMinutes} ${ampm})`,
        approxLocationLabel: candidate.currentLocationLabel || `Near ${candidate.departureStation}`,
        matchScore: evaluation.score,
        matchRate: `${evaluation.score}% Match`,
        matchCategory: evaluation.category,
        explanations: evaluation.explanations || [],
        overlapPercentage: evaluation.overlapPercentage || 0,
        overlapLabel: evaluation.overlapLabel || '',
        diffMinutes: evaluation.diffMinutes || 0,
        depMatchStatus: evaluation.depMatchStatus || 'none',
        destMatchStatus: evaluation.destMatchStatus || 'none',
        trustScore: user.trustScore || 100,
        verificationTier: user.verificationTier || 1,
        tierBadge: user.verificationTier >= 3 ? '🥇 Verified Commuter' : '🥈 Trusted Commuter',
        connectionStatus: isRequestPending(userId, user.id, journeyId || candidate.id) ? 'request_sent' : null,
      };

      // Candidate deduplication: keep single best match if candidate user has multiple journeys
      const existing = candidateUserMap.get(user.id);
      if (!existing || existing.matchScore < matchItem.matchScore) {
        candidateUserMap.set(user.id, matchItem);
      }
    }
  }

  const rawMatches = Array.from(candidateUserMap.values());

  // Apply sorting and user filters (same destination, verified only, etc.)
  const sortedMatches = matchingEngine.filterAndSortMatches(rawMatches, {
    sortBy,
    sameDestinationOnly: sameDestinationOnly === true || sameDestinationOnly === 'true',
    verifiedOnly: verifiedOnly === true || verifiedOnly === 'true',
  });

  // Calculate transparent no-match suggestions
  const suggestions = matchingEngine.generateNoMatchSuggestions(myJourney, candidateJourneys);

  // Attach suggestions and route to array for compatibility
  sortedMatches.suggestions = suggestions;
  sortedMatches.count = sortedMatches.length;

  return sortedMatches;
}


function getAvatarForHandle(handle) {
  if (!handle) return '🧑‍💼';
  const h = handle.toLowerCase();
  if (h.includes('alex')) return '🧑‍💻';
  if (h.includes('priya')) return '👩‍🔬';
  if (h.includes('rohan')) return '👨‍💼';
  if (h.includes('zoya')) return '🎨';
  if (h.includes('divaa')) return '👩‍💻';
  return '🚇';
}

// ─── CONNECTION REQUESTS ───────────────────────────────────────
function isRequestPending(senderId, receiverId, journeyId) {
  return mockConnectionRequests.some(
    (r) => r.senderId === senderId && r.receiverId === receiverId && r.status === 'pending'
  );
}

async function createConnectionRequest({ senderId, receiverId, journeyId }) {
  // Prevent duplicate request
  const existing = mockConnectionRequests.find(
    (r) => r.senderId === senderId && r.receiverId === receiverId && r.journeyId === journeyId && r.status === 'pending'
  );
  if (existing) return existing;

  const request = {
    id: 'req_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    senderId,
    receiverId,
    journeyId,
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  mockConnectionRequests.push(request);

  await safeQuery(() =>
    supabase.from('connection_requests').insert([
      {
        id: request.id,
        sender_id: senderId,
        receiver_id: receiverId,
        journey_id: journeyId,
        status: 'pending',
      },
    ])
  );

  return request;
}

async function findIncomingRequests(userId) {
  // Pull from Supabase
  const res = await safeQuery(() =>
    supabase
      .from('connection_requests')
      .select('*, journeys(*), users!connection_requests_sender_id_fkey(*)')
      .eq('receiver_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
  );

  let requests = [];

  if (res && res.data && res.data.length > 0) {
    requests = res.data.map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      receiverId: r.receiver_id,
      journeyId: r.journey_id,
      status: r.status,
      createdAt: r.created_at,
      sender: r.users,
      journey: r.journeys,
    }));
  }

  // Merge with in-memory requests
  mockConnectionRequests.forEach((local) => {
    if (local.receiverId === userId && local.status === 'pending') {
      if (!requests.find((r) => r.id === local.id)) {
        requests.push(local);
      }
    }
  });

  // Enrich requests with sender and route data
  const enriched = [];
  for (const req of requests) {
    const sender = req.sender || (await findUserById(req.senderId)) || {
      id: req.senderId,
      anonymousHandle: 'Commuter',
      verificationTier: 2,
      trustScore: 98,
    };
    const journey = req.journey || mockJourneys.find((j) => j.id === req.journeyId) || (await findActiveJourneyByUserId(req.senderId));

    enriched.push({
      id: req.id,
      senderId: req.senderId,
      senderName: sender.anonymousHandle || 'Metro Commuter',
      senderHandle: sender.anonymousHandle || 'Commuter',
      senderAvatar: getAvatarForHandle(sender.anonymousHandle),
      senderTrustScore: sender.trustScore || 100,
      senderTier: sender.verificationTier >= 3 ? '🥇 Verified' : '🥈 Trusted',
      departureStation: journey?.departureStation || 'Millennium City Centre',
      destinationStation: journey?.destinationStation || 'Rajiv Chowk',
      approxDepartureTime: journey?.departureTime ? new Date(journey.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Travelling soon',
      status: req.status,
      createdAt: req.createdAt,
    });
  }

  return enriched;
}

async function findOutgoingRequests(userId) {
  return mockConnectionRequests.filter((r) => r.senderId === userId && r.status === 'pending');
}

async function findRequestById(requestId) {
  const local = mockConnectionRequests.find((r) => r.id === requestId);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('connection_requests').select('*').eq('id', requestId).single());
  if (res && res.data) {
    const req = {
      id: res.data.id,
      senderId: res.data.sender_id,
      receiverId: res.data.receiver_id,
      journeyId: res.data.journey_id,
      status: res.data.status,
      createdAt: res.data.created_at,
    };
    mockConnectionRequests.push(req);
    return req;
  }
  return null;
}

async function updateConnectionRequestStatus(requestId, status) {
  const req = mockConnectionRequests.find((r) => r.id === requestId);
  if (req) {
    req.status = status;
    req.updatedAt = new Date().toISOString();
  }

  await safeQuery(() => supabase.from('connection_requests').update({ status, updated_at: new Date().toISOString() }).eq('id', requestId));
}

// ─── MUTUAL CONNECTIONS (ACTIVE METRO BUDDIES) ─────────────────
const MEETUP_SPOTS = [
  'Near the main ticket barriers',
  'By the customer information booth',
  'Next to the platform 1 entry escalators',
  'At the station master office entrance',
  'Under the central departure board',
];

async function createConnection({ userOneId, userTwoId, journeyOneId, journeyTwoId, departureStation, destinationStation, meetupSpot }) {
  // Prevent duplicate active connections between the same two users
  const existing = mockConnections.find(
    (c) =>
      ((c.userOneId === userOneId && c.userTwoId === userTwoId) || (c.userOneId === userTwoId && c.userTwoId === userOneId)) &&
      c.status === 'active'
  );
  if (existing) return existing;

  const connection = {
    id: 'conn_' + Date.now(),
    userOneId,
    userTwoId,
    journeyOneId,
    journeyTwoId,
    departureStation: departureStation || 'Millennium City Centre',
    destinationStation: destinationStation || 'Rajiv Chowk',
    meetupSpot: meetupSpot || MEETUP_SPOTS[Math.floor(Math.random() * MEETUP_SPOTS.length)],
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  mockConnections.push(connection);

  // Also maintain backwards-compatible match entry for realtime chat
  const user1 = (await findUserById(userOneId)) || { id: userOneId, anonymousHandle: 'Buddy_1' };
  const user2 = (await findUserById(userTwoId)) || { id: userTwoId, anonymousHandle: 'Buddy_2' };

  const legacyMatch = {
    id: connection.id,
    user1: { id: user1.id, handle: user1.anonymousHandle },
    user2: { id: user2.id, handle: user2.anonymousHandle },
    journey1Id: journeyOneId,
    journey2Id: journeyTwoId,
    departureStation: connection.departureStation,
    destinationStation: connection.destinationStation,
    meetupSpot: connection.meetupSpot,
    status: 'active',
    createdAt: connection.createdAt,
  };

  mockMatches.push(legacyMatch);

  await safeQuery(() =>
    supabase.from('connections').insert([
      {
        id: connection.id,
        user_one_id: userOneId,
        user_two_id: userTwoId,
        journey_one_id: journeyOneId,
        journey_two_id: journeyTwoId,
        departure_station: connection.departureStation,
        destination_station: connection.destinationStation,
        meetup_spot: connection.meetupSpot,
        status: 'active',
      },
    ])
  );

  await safeQuery(() =>
    supabase.from('matches').insert([
      {
        id: legacyMatch.id,
        user1_id: user1.id,
        user1_handle: user1.anonymousHandle,
        user2_id: user2.id,
        user2_handle: user2.anonymousHandle,
        journey1_id: journeyOneId,
        journey2_id: journeyTwoId,
        departure_station: connection.departureStation,
        destination_station: connection.destinationStation,
        meetup_spot: connection.meetupSpot,
        status: 'active',
      },
    ])
  );

  return connection;
}

async function findActiveConnections(userId) {
  // Query Supabase
  const res = await safeQuery(() =>
    supabase
      .from('connections')
      .select('*')
      .or(`user_one_id.eq.${userId},user_two_id.eq.${userId}`)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
  );

  let connections = [];
  if (res && res.data && res.data.length > 0) {
    connections = res.data.map((c) => ({
      id: c.id,
      userOneId: c.user_one_id,
      userTwoId: c.user_two_id,
      departureStation: c.departure_station,
      destinationStation: c.destination_station,
      meetupSpot: c.meetup_spot,
      status: c.status,
      createdAt: c.created_at,
    }));
  }

  // Merge in-memory
  mockConnections.forEach((c) => {
    if ((c.userOneId === userId || c.userTwoId === userId) && c.status === 'active') {
      if (!connections.find((x) => x.id === c.id)) {
        connections.push(c);
      }
    }
  });

  // Enrich with buddy profile
  const enriched = [];
  for (const c of connections) {
    const buddyId = c.userOneId === userId ? c.userTwoId : c.userOneId;
    const buddy = (await findUserById(buddyId)) || {
      id: buddyId,
      anonymousHandle: 'Metro Buddy',
      verificationTier: 3,
      trustScore: 99,
    };

    enriched.push({
      id: c.id,
      connectionId: c.id,
      buddyId,
      buddyName: buddy.anonymousHandle || 'Metro Buddy',
      buddyHandle: buddy.anonymousHandle || 'Metro Buddy',
      buddyAvatar: getAvatarForHandle(buddy.anonymousHandle),
      buddyTrustScore: buddy.trustScore || 100,
      departureStation: c.departureStation,
      destinationStation: c.destinationStation,
      meetupSpot: c.meetupSpot,
      status: c.status,
      connectedAt: c.createdAt,
    });
  }

  return enriched;
}

async function findConnectionById(connectionId) {
  const local = mockConnections.find((c) => c.id === connectionId);
  if (local) return local;

  const res = await safeQuery(() => supabase.from('connections').select('*').eq('id', connectionId).single());
  if (res && res.data) {
    return {
      id: res.data.id,
      userOneId: res.data.user_one_id,
      userTwoId: res.data.user_two_id,
      departureStation: res.data.departure_station,
      destinationStation: res.data.destination_station,
      meetupSpot: res.data.meetup_spot,
      status: res.data.status,
      createdAt: res.data.created_at,
    };
  }
  return null;
}

// ─── BLOCKING ─────────────────────────────────────────────────
function isBlocked(userAId, userBId) {
  return mockBlockedUsers.some(
    (b) => (b.blockerId === userAId && b.blockedId === userBId) || (b.blockerId === userBId && b.blockedId === userAId)
  );
}

async function blockUser(blockerId, blockedId) {
  if (!isBlocked(blockerId, blockedId)) {
    const entry = {
      id: 'blk_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      blockerId,
      blockedId,
      createdAt: new Date().toISOString(),
    };
    mockBlockedUsers.push(entry);
    await safeQuery(() =>
      supabase.from('blocked_users').insert([
        {
          id: entry.id,
          blocker_id: blockerId,
          blocked_id: blockedId,
        },
      ])
    );
  }
}

// ─── CONVERSATIONS & 1-TO-1 CHAT MESSAGES ───────────────────────
async function createConversation({ id, connectionId, status = 'active' }) {
  const existing = mockConversations.find((c) => c.connectionId === connectionId);
  if (existing) return existing;

  const conversationId = id || 'conv_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  const conv = {
    id: conversationId,
    connectionId,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  mockConversations.push(conv);

  await safeQuery(() =>
    supabase.from('conversations').insert([
      {
        id: conv.id,
        connection_id: conv.connectionId,
        status: conv.status,
      },
    ])
  );

  return conv;
}

async function addConversationMember({ conversationId, userId, lastReadAt, joinedAt }) {
  const existing = mockConversationMembers.find(
    (m) => m.conversationId === conversationId && m.userId === userId
  );
  if (existing) return existing;

  const member = {
    id: 'cm_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    conversationId,
    userId,
    lastReadAt: lastReadAt || new Date().toISOString(),
    joinedAt: joinedAt || new Date().toISOString(),
  };

  mockConversationMembers.push(member);

  await safeQuery(() =>
    supabase.from('conversation_members').insert([
      {
        id: member.id,
        conversation_id: member.conversationId,
        user_id: member.userId,
        last_read_at: member.lastReadAt,
        joined_at: member.joinedAt,
      },
    ])
  );

  return member;
}

async function findConversationByConnectionId(connectionId) {
  const local = mockConversations.find((c) => c.connectionId === connectionId);
  if (local) return local;

  const res = await safeQuery(() =>
    supabase.from('conversations').select('*').eq('connection_id', connectionId).single()
  );

  if (res && res.data) {
    const conv = {
      id: res.data.id,
      connectionId: res.data.connection_id,
      status: res.data.status,
      createdAt: res.data.created_at,
      updatedAt: res.data.updated_at,
    };
    if (!mockConversations.find((c) => c.id === conv.id)) {
      mockConversations.push(conv);
    }
    return conv;
  }
  return null;
}

async function findConversationById(conversationId) {
  const local = mockConversations.find((c) => c.id === conversationId);
  if (local) return local;

  const res = await safeQuery(() =>
    supabase.from('conversations').select('*').eq('id', conversationId).single()
  );

  if (res && res.data) {
    const conv = {
      id: res.data.id,
      connectionId: res.data.connection_id,
      status: res.data.status,
      createdAt: res.data.created_at,
      updatedAt: res.data.updated_at,
    };
    if (!mockConversations.find((c) => c.id === conv.id)) {
      mockConversations.push(conv);
    }
    return conv;
  }
  return null;
}

async function findConversationMembership(conversationId, userId) {
  const local = mockConversationMembers.find(
    (m) => m.conversationId === conversationId && m.userId === userId
  );
  if (local) return local;

  const res = await safeQuery(() =>
    supabase
      .from('conversation_members')
      .select('*')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .single()
  );

  if (res && res.data) {
    const member = {
      id: res.data.id,
      conversationId: res.data.conversation_id,
      userId: res.data.user_id,
      lastReadAt: res.data.last_read_at,
      joinedAt: res.data.joined_at,
    };
    mockConversationMembers.push(member);
    return member;
  }
  return null;
}

async function findConversationMembers(conversationId) {
  const local = mockConversationMembers.filter((m) => m.conversationId === conversationId);
  if (local.length >= 2) return local;

  const res = await safeQuery(() =>
    supabase.from('conversation_members').select('*').eq('conversation_id', conversationId)
  );

  if (res && res.data && res.data.length > 0) {
    const members = res.data.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      userId: r.user_id,
      lastReadAt: r.last_read_at,
      joinedAt: r.joined_at,
    }));
    members.forEach((m) => {
      if (!mockConversationMembers.find((x) => x.id === m.id)) {
        mockConversationMembers.push(m);
      }
    });
    return members;
  }
  return local;
}

async function createChatMessage(msg) {
  const message = {
    id: msg.id || 'msg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    messageType: msg.messageType || 'text',
    content: msg.content || null,
    mediaStoragePath: msg.mediaStoragePath || null,
    fileSize: msg.fileSize || null,
    duration: msg.duration || null,
    mimeType: msg.mimeType || null,
    thumbnailPath: msg.thumbnailPath || null,
    viewOnceConsumedAt: msg.viewOnceConsumedAt || null,
    viewOnceConsumedBy: msg.viewOnceConsumedBy || null,
    status: msg.status || 'sent',
    createdAt: msg.createdAt || new Date().toISOString(),
    updatedAt: msg.updatedAt || new Date().toISOString(),
    deletedAt: msg.deletedAt || null,
  };

  mockChatMessages.push(message);

  await safeQuery(() =>
    supabase.from('chat_messages').insert([
      {
        id: message.id,
        conversation_id: message.conversationId,
        sender_id: message.senderId,
        message_type: message.messageType,
        content: message.content,
        media_storage_path: message.mediaStoragePath,
        file_size: message.fileSize,
        duration: message.duration,
        mime_type: message.mimeType,
        thumbnail_path: message.thumbnailPath,
        view_once_consumed_at: message.viewOnceConsumedAt,
        view_once_consumed_by: message.viewOnceConsumedBy,
        status: message.status,
        created_at: message.createdAt,
      },
    ])
  );

  // Touch conversation updated_at
  const conv = mockConversations.find((c) => c.id === msg.conversationId);
  if (conv) conv.updatedAt = message.createdAt;
  await safeQuery(() =>
    supabase
      .from('conversations')
      .update({ updated_at: message.createdAt })
      .eq('id', msg.conversationId)
  );

  return message;
}

async function findChatMessageById(messageId) {
  const local = mockChatMessages.find((m) => m.id === messageId);
  if (local) return local;

  const res = await safeQuery(() =>
    supabase.from('chat_messages').select('*').eq('id', messageId).single()
  );

  if (res && res.data) {
    const msg = {
      id: res.data.id,
      conversationId: res.data.conversation_id,
      senderId: res.data.sender_id,
      messageType: res.data.message_type,
      content: res.data.content,
      mediaStoragePath: res.data.media_storage_path,
      fileSize: res.data.file_size,
      duration: res.data.duration,
      mimeType: res.data.mime_type,
      thumbnailPath: res.data.thumbnail_path,
      viewOnceConsumedAt: res.data.view_once_consumed_at,
      viewOnceConsumedBy: res.data.view_once_consumed_by,
      status: res.data.status,
      createdAt: res.data.created_at,
    };
    mockChatMessages.push(msg);
    return msg;
  }
  return null;
}

async function updateMessageViewOnceConsumed(messageId, userId) {
  const now = new Date().toISOString();
  const local = mockChatMessages.find((m) => m.id === messageId);
  if (local) {
    local.viewOnceConsumedAt = now;
    local.viewOnceConsumedBy = userId;
  }

  await safeQuery(() =>
    supabase
      .from('chat_messages')
      .update({
        view_once_consumed_at: now,
        view_once_consumed_by: userId,
        updated_at: now,
      })
      .eq('id', messageId)
  );
}

async function findChatMessages(conversationId, { limit = 50, before = null } = {}) {
  // Query Supabase
  let query = supabase
    .from('chat_messages')
    .select('*, users!chat_messages_sender_id_fkey(anonymous_handle, trust_score)')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) {
    const beforeMsg = mockChatMessages.find((m) => m.id === before);
    if (beforeMsg) {
      query = query.lt('created_at', beforeMsg.createdAt);
    }
  }

  const res = await safeQuery(() => query);

  let messages = [];
  if (res && res.data && res.data.length > 0) {
    messages = res.data.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      senderId: r.sender_id,
      senderHandle: r.users?.anonymous_handle || 'Metro Buddy',
      messageType: r.message_type,
      content: r.content,
      mediaStoragePath: r.media_storage_path,
      fileSize: r.file_size,
      duration: r.duration,
      mimeType: r.mime_type,
      thumbnailPath: r.thumbnail_path,
      viewOnceConsumedAt: r.view_once_consumed_at,
      viewOnceConsumedBy: r.view_once_consumed_by,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  // Merge with in-memory messages
  mockChatMessages.forEach((m) => {
    if (m.conversationId === conversationId && !m.deletedAt) {
      if (!messages.find((x) => x.id === m.id)) {
        messages.push(m);
      }
    }
  });

  // Sort ascending for chronological view
  messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (messages.length > limit) {
    messages = messages.slice(-limit);
  }

  return messages;
}

async function updateLastReadAt(conversationId, userId) {
  const member = mockConversationMembers.find(
    (m) => m.conversationId === conversationId && m.userId === userId
  );
  const now = new Date().toISOString();
  if (member) {
    member.lastReadAt = now;
  }

  await safeQuery(() =>
    supabase
      .from('conversation_members')
      .update({ last_read_at: now })
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
  );
}

async function getUnreadCount(conversationId, userId) {
  const member = await findConversationMembership(conversationId, userId);
  const lastReadAt = member?.lastReadAt || new Date(0).toISOString();

  // Count messages in this conversation where senderId != userId and created_at > lastReadAt
  const localCount = mockChatMessages.filter(
    (m) =>
      m.conversationId === conversationId &&
      m.senderId !== userId &&
      new Date(m.createdAt).getTime() > new Date(lastReadAt).getTime()
  ).length;

  return localCount;
}

async function updateConversationStatus(conversationId, status) {
  const conv = mockConversations.find((c) => c.id === conversationId);
  if (conv) {
    conv.status = status;
    conv.updatedAt = new Date().toISOString();
  }

  await safeQuery(() =>
    supabase
      .from('conversations')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', conversationId)
  );
}

async function endConnection(connectionId) {
  const conn = mockConnections.find((c) => c.id === connectionId);
  if (conn) {
    conn.status = 'ended';
    conn.updatedAt = new Date().toISOString();
  }

  await safeQuery(() =>
    supabase.from('connections').update({ status: 'ended', updated_at: new Date().toISOString() }).eq('id', connectionId)
  );

  const conv = await findConversationByConnectionId(connectionId);
  if (conv) {
    await updateConversationStatus(conv.id, 'ended');
  }

  return conn;
}

// ─── LEGACY CHAT MESSAGES ────────────────────────────────────
async function createMessage(msg) {
  mockMessages.push(msg);
  await safeQuery(() =>
    supabase.from('messages').insert([
      {
        id: msg.id,
        match_id: msg.matchId,
        sender_id: msg.senderId,
        type: msg.type,
        content: msg.content,
        media_url: msg.mediaUrl,
        view_once: msg.viewOnce || false,
        is_opened: msg.isOpened || false,
        duration: msg.duration || null,
      },
    ])
  );
  return msg;
}

async function revealViewOnceMessage(messageId) {
  const msg = mockMessages.find((m) => m.id === messageId);
  if (msg) {
    msg.isOpened = true;
    msg.mediaUrl = null;
    msg.content = 'Opened';
  }
  await safeQuery(() =>
    supabase.from('messages').update({ is_opened: true, media_url: null, content: 'Opened' }).eq('id', messageId)
  );
  return msg;
}

async function purgeMatchMessages(matchId) {
  for (let i = mockMessages.length - 1; i >= 0; i--) {
    if (mockMessages[i].matchId === matchId) {
      mockMessages.splice(i, 1);
    }
  }
  await safeQuery(() => supabase.from('messages').delete().eq('match_id', matchId));
}

// ─── Journey Mode & Meeting Coordination ───────────────────────
async function createJourneySession({
  connectionId,
  userAId,
  userBId,
  departureStation,
  destinationStation,
  journeyDate,
  plannedDepartureTime,
  status = 'planned',
}) {
  const session = {
    id: 'jsn_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    connectionId,
    userAId,
    userBId,
    departureStation,
    destinationStation,
    journeyDate: journeyDate || new Date().toISOString().split('T')[0],
    plannedDepartureTime: plannedDepartureTime || new Date().toISOString(),
    meetingPoint: null,
    meetingPointConfirmedA: false,
    meetingPointConfirmedB: false,
    meetingTime: null,
    meetingTimeConfirmedA: false,
    meetingTimeConfirmedB: false,
    status,
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  mockJourneySessions.push(session);

  await safeQuery(() =>
    supabase.from('journey_sessions').insert([
      {
        id: session.id,
        connection_id: session.connectionId,
        user_a_id: session.userAId,
        user_b_id: session.userBId,
        departure_station: session.departureStation,
        destination_station: session.destinationStation,
        journey_date: session.journeyDate,
        planned_departure_time: session.plannedDepartureTime,
        meeting_point: session.meetingPoint,
        meeting_point_confirmed_a: session.meetingPointConfirmedA,
        meeting_point_confirmed_b: session.meetingPointConfirmedB,
        meeting_time: session.meetingTime,
        meeting_time_confirmed_a: session.meetingTimeConfirmedA,
        meeting_time_confirmed_b: session.meetingTimeConfirmedB,
        status: session.status,
        created_at: session.createdAt,
        updated_at: session.updatedAt,
      },
    ])
  );

  return session;
}

async function findJourneySessionById(id) {
  const local = mockJourneySessions.find((s) => s.id === id);
  if (local) return local;

  const res = await safeQuery(() =>
    supabase.from('journey_sessions').select('*').eq('id', id).single()
  );

  if (res && res.data) {
    const s = {
      id: res.data.id,
      connectionId: res.data.connection_id,
      userAId: res.data.user_a_id,
      userBId: res.data.user_b_id,
      departureStation: res.data.departure_station,
      destinationStation: res.data.destination_station,
      journeyDate: res.data.journey_date,
      plannedDepartureTime: res.data.planned_departure_time,
      meetingPoint: res.data.meeting_point,
      meetingPointConfirmedA: res.data.meeting_point_confirmed_a,
      meetingPointConfirmedB: res.data.meeting_point_confirmed_b,
      meetingTime: res.data.meeting_time,
      meetingTimeConfirmedA: res.data.meeting_time_confirmed_a,
      meetingTimeConfirmedB: res.data.meeting_time_confirmed_b,
      status: res.data.status,
      startedAt: res.data.started_at,
      completedAt: res.data.completed_at,
      cancelledAt: res.data.cancelled_at,
      cancelledBy: res.data.cancelled_by,
      cancelReason: res.data.cancel_reason,
      createdAt: res.data.created_at,
      updatedAt: res.data.updated_at,
    };
    mockJourneySessions.push(s);
    return s;
  }
  return null;
}

async function findJourneySessionByConnectionId(connectionId) {
  const local = mockJourneySessions.find((s) => s.connectionId === connectionId);
  if (local) return local;

  const res = await safeQuery(() =>
    supabase.from('journey_sessions').select('*').eq('connection_id', connectionId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  );

  if (res && res.data) {
    const s = {
      id: res.data.id,
      connectionId: res.data.connection_id,
      userAId: res.data.user_a_id,
      userBId: res.data.user_b_id,
      departureStation: res.data.departure_station,
      destinationStation: res.data.destination_station,
      journeyDate: res.data.journey_date,
      plannedDepartureTime: res.data.planned_departure_time,
      meetingPoint: res.data.meeting_point,
      meetingPointConfirmedA: res.data.meeting_point_confirmed_a,
      meetingPointConfirmedB: res.data.meeting_point_confirmed_b,
      meetingTime: res.data.meeting_time,
      meetingTimeConfirmedA: res.data.meeting_time_confirmed_a,
      meetingTimeConfirmedB: res.data.meeting_time_confirmed_b,
      status: res.data.status,
      startedAt: res.data.started_at,
      completedAt: res.data.completed_at,
      cancelledAt: res.data.cancelled_at,
      cancelledBy: res.data.cancelled_by,
      cancelReason: res.data.cancel_reason,
      createdAt: res.data.created_at,
      updatedAt: res.data.updated_at,
    };
    mockJourneySessions.push(s);
    return s;
  }
  return null;
}

async function findActiveJourneySessionsForUser(userId) {
  const activeStatuses = ['planned', 'meeting_confirmed', 'heading_to_station', 'at_station', 'ready_to_start', 'journey_active'];
  const locals = mockJourneySessions.filter(
    (s) => (s.userAId === userId || s.userBId === userId) && activeStatuses.includes(s.status)
  );

  return locals;
}

async function updateJourneySession(id, updates) {
  const local = mockJourneySessions.find((s) => s.id === id);
  if (local) {
    Object.assign(local, updates, { updatedAt: new Date().toISOString() });
  }

  const dbUpdates = { updated_at: new Date().toISOString() };
  if (updates.meetingPoint !== undefined) dbUpdates.meeting_point = updates.meetingPoint;
  if (updates.meetingPointConfirmedA !== undefined) dbUpdates.meeting_point_confirmed_a = updates.meetingPointConfirmedA;
  if (updates.meetingPointConfirmedB !== undefined) dbUpdates.meeting_point_confirmed_b = updates.meetingPointConfirmedB;
  if (updates.meetingTime !== undefined) dbUpdates.meeting_time = updates.meetingTime;
  if (updates.meetingTimeConfirmedA !== undefined) dbUpdates.meeting_time_confirmed_a = updates.meetingTimeConfirmedA;
  if (updates.meetingTimeConfirmedB !== undefined) dbUpdates.meeting_time_confirmed_b = updates.meetingTimeConfirmedB;
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.startedAt !== undefined) dbUpdates.started_at = updates.startedAt;
  if (updates.completedAt !== undefined) dbUpdates.completed_at = updates.completedAt;
  if (updates.cancelledAt !== undefined) dbUpdates.cancelled_at = updates.cancelledAt;
  if (updates.cancelledBy !== undefined) dbUpdates.cancelled_by = updates.cancelledBy;
  if (updates.cancelReason !== undefined) dbUpdates.cancel_reason = updates.cancelReason;

  await safeQuery(() =>
    supabase.from('journey_sessions').update(dbUpdates).eq('id', id)
  );

  return local;
}

async function createJourneyParticipant({
  journeySessionId,
  userId,
  status = 'waiting',
}) {
  const participant = {
    id: 'jp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    journeySessionId,
    userId,
    status,
    isReady: false,
    readyAt: null,
    arrivedAtStationAt: null,
    lastStatusAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  mockJourneyParticipants.push(participant);

  await safeQuery(() =>
    supabase.from('journey_participants').insert([
      {
        id: participant.id,
        journey_session_id: participant.journeySessionId,
        user_id: participant.userId,
        status: participant.status,
        is_ready: participant.isReady,
        ready_at: participant.readyAt,
        arrived_at_station_at: participant.arrivedAtStationAt,
        last_status_at: participant.lastStatusAt,
        created_at: participant.createdAt,
      },
    ])
  );

  return participant;
}

async function findJourneyParticipant(journeySessionId, userId) {
  const local = mockJourneyParticipants.find(
    (p) => p.journeySessionId === journeySessionId && p.userId === userId
  );
  if (local) return local;

  const res = await safeQuery(() =>
    supabase
      .from('journey_participants')
      .select('*')
      .eq('journey_session_id', journeySessionId)
      .eq('user_id', userId)
      .maybeSingle()
  );

  if (res && res.data) {
    const p = {
      id: res.data.id,
      journeySessionId: res.data.journey_session_id,
      userId: res.data.user_id,
      status: res.data.status,
      isReady: res.data.is_ready,
      readyAt: res.data.ready_at,
      arrivedAtStationAt: res.data.arrived_at_station_at,
      lastStatusAt: res.data.last_status_at,
      createdAt: res.data.created_at,
    };
    mockJourneyParticipants.push(p);
    return p;
  }
  return null;
}

async function findJourneyParticipants(journeySessionId) {
  const locals = mockJourneyParticipants.filter((p) => p.journeySessionId === journeySessionId);
  if (locals.length > 0) return locals;

  const res = await safeQuery(() =>
    supabase
      .from('journey_participants')
      .select('*')
      .eq('journey_session_id', journeySessionId)
  );

  if (res && res.data && res.data.length > 0) {
    const list = res.data.map((r) => ({
      id: r.id,
      journeySessionId: r.journey_session_id,
      userId: r.user_id,
      status: r.status,
      isReady: r.is_ready,
      readyAt: r.ready_at,
      arrivedAtStationAt: r.arrived_at_station_at,
      lastStatusAt: r.last_status_at,
      createdAt: r.created_at,
    }));
    mockJourneyParticipants.push(...list);
    return list;
  }
  return locals;
}

async function updateJourneyParticipant(journeySessionId, userId, updates) {
  const local = mockJourneyParticipants.find(
    (p) => p.journeySessionId === journeySessionId && p.userId === userId
  );
  if (local) {
    Object.assign(local, updates, { lastStatusAt: new Date().toISOString() });
  }

  const dbUpdates = { last_status_at: new Date().toISOString() };
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.isReady !== undefined) dbUpdates.is_ready = updates.isReady;
  if (updates.readyAt !== undefined) dbUpdates.ready_at = updates.readyAt;
  if (updates.arrivedAtStationAt !== undefined) dbUpdates.arrived_at_station_at = updates.arrivedAtStationAt;

  await safeQuery(() =>
    supabase
      .from('journey_participants')
      .update(dbUpdates)
      .eq('journey_session_id', journeySessionId)
      .eq('user_id', userId)
  );

  return local;
}

async function createJourneyStatusEvent({
  journeySessionId,
  userId,
  eventType,
  payload = {},
}) {
  const ev = {
    id: 'jse_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    journeySessionId,
    userId,
    eventType,
    payload,
    createdAt: new Date().toISOString(),
  };

  mockJourneyStatusEvents.push(ev);

  await safeQuery(() =>
    supabase.from('journey_status_events').insert([
      {
        id: ev.id,
        journey_session_id: ev.journeySessionId,
        user_id: ev.userId,
        event_type: ev.eventType,
        payload: ev.payload,
        created_at: ev.createdAt,
      },
    ])
  );

  return ev;
}

async function findJourneyStatusEvents(journeySessionId) {
  const locals = mockJourneyStatusEvents.filter((e) => e.journeySessionId === journeySessionId);
  return locals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}



async function unblockUser(blockerId, blockedId) {
  const idx = mockBlockedUsers.findIndex((b) => b.blockerId === blockerId && b.blockedId === blockedId);
  if (idx !== -1) {
    mockBlockedUsers.splice(idx, 1);
  }
  await safeQuery(() =>
    supabase.from('blocked_users').delete().eq('blocker_id', blockerId).eq('blocked_id', blockedId)
  );
  return { success: true };
}

async function findBlockedUsers(userId) {
  const blocks = mockBlockedUsers.filter((b) => b.blockerId === userId);
  const result = [];
  for (const b of blocks) {
    const user = await findUserById(b.blockedId);
    if (user) {
      result.push({
        id: user.id,
        anonymousHandle: user.anonymousHandle || 'Blocked Commuter',
        blockedAt: b.createdAt,
      });
    }
  }
  return result;
}

// ─── SAFETY REPORTS ───────────────────────────────────────────
async function createReport({ reporterUserId, reportedUserId, journeySessionId, connectionId, category, description }) {
  const report = {
    id: 'rep_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    reporterUserId,
    reportedUserId,
    journeySessionId: journeySessionId || null,
    connectionId: connectionId || null,
    category,
    description: description || null,
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };

  mockReports.push(report);

  await safeQuery(() =>
    supabase.from('reports').insert([
      {
        id: report.id,
        reporter_user_id: report.reporterUserId,
        reported_user_id: report.reportedUserId,
        journey_session_id: report.journeySessionId,
        connection_id: report.connectionId,
        category: report.category,
        description: report.description,
        status: report.status,
        created_at: report.createdAt,
      },
    ])
  );

  return report;
}

async function findReports({ reportedUserId, reporterUserId } = {}) {
  let list = [...mockReports];
  if (reportedUserId) list = list.filter((r) => r.reportedUserId === reportedUserId);
  if (reporterUserId) list = list.filter((r) => r.reporterUserId === reporterUserId);
  return list;
}

// ─── POST-JOURNEY FEEDBACK ─────────────────────────────────────
async function createJourneyFeedback({ journeySessionId, fromUserId, toUserId, rating, tags = [], comment = null }) {
  const existing = mockJourneyFeedback.find(
    (f) => f.journeySessionId === journeySessionId && f.fromUserId === fromUserId
  );
  if (existing) {
    const err = new Error('Feedback already submitted for this journey');
    err.status = 400;
    throw err;
  }

  const feedback = {
    id: 'fbk_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    journeySessionId,
    fromUserId,
    toUserId,
    rating: parseInt(rating, 10),
    tags: Array.isArray(tags) ? tags : [],
    comment,
    createdAt: new Date().toISOString(),
  };

  mockJourneyFeedback.push(feedback);

  await safeQuery(() =>
    supabase.from('journey_feedback').insert([
      {
        id: feedback.id,
        journey_session_id: feedback.journeySessionId,
        from_user_id: feedback.fromUserId,
        to_user_id: feedback.toUserId,
        rating: feedback.rating,
        tags: feedback.tags,
        comment: feedback.comment,
        created_at: feedback.createdAt,
      },
    ])
  );

  // Update recipient's rating stats
  const toUser = await findUserById(toUserId);
  if (toUser) {
    toUser.ratingSum = (toUser.ratingSum || 0) + feedback.rating;
    toUser.ratingCount = (toUser.ratingCount || 0) + 1;
    toUser.journeyCount = (toUser.journeyCount || 0) + 1;

    await safeQuery(() =>
      supabase
        .from('users')
        .update({
          rating_sum: toUser.ratingSum,
          rating_count: toUser.ratingCount,
          journey_count: toUser.journeyCount,
        })
        .eq('id', toUserId)
    );
  }

  return feedback;
}

async function findJourneyFeedback(journeySessionId, fromUserId) {
  const local = mockJourneyFeedback.find(
    (f) => f.journeySessionId === journeySessionId && f.fromUserId === fromUserId
  );
  return local || null;
}

// ─── PRIVATE USER JOURNEY HISTORY ──────────────────────────────
async function findUserJourneyHistory(userId) {
  const history = mockJourneySessions.filter(
    (s) => (s.userAId === userId || s.userBId === userId) &&
           (s.status === 'journey_completed' || s.status === 'cancelled')
  );

  const results = [];
  for (const s of history) {
    const buddyId = s.userAId === userId ? s.userBId : s.userAId;
    const buddy = await findUserById(buddyId);

    let travelTimeMinutes = 40;
    if (s.startedAt && s.completedAt) {
      travelTimeMinutes = Math.max(1, Math.round((new Date(s.completedAt) - new Date(s.startedAt)) / 60000));
    }

    results.push({
      id: s.id,
      departureStation: s.departureStation,
      destinationStation: s.destinationStation,
      journeyDate: s.journeyDate || s.createdAt.split('T')[0],
      status: s.status,
      startedAt: s.startedAt,
      completedAt: s.completedAt,
      travelTimeMinutes,
      cancelledAt: s.cancelledAt,
      cancelReason: s.cancelReason,
      buddyHandle: buddy?.anonymousHandle || 'Metro Buddy',
    });
  }

  return results.sort((a, b) => new Date(b.journeyDate || 0) - new Date(a.journeyDate || 0));
}

// ─── ONBOARDING & PREFERENCES ────────────────────────────────
async function setUserOnboarded(userId, hasOnboarded = true) {
  const user = await findUserById(userId);
  if (user) {
    user.hasOnboarded = hasOnboarded;
  }
  await safeQuery(() => supabase.from('users').update({ has_onboarded: hasOnboarded }).eq('id', userId));
  return user;
}

async function getUserNotificationPreferences(userId) {
  const user = await findUserById(userId);
  return user?.notificationPreferences || {
    connection_requests: true,
    matches: true,
    messages: true,
    journey_updates: true,
    safety: true,
  };
}

async function updateUserNotificationPreferences(userId, prefs) {
  const user = await findUserById(userId);
  if (!user) return null;

  const merged = {
    ...user.notificationPreferences,
    ...prefs,
    safety: true, // Safety alerts cannot be disabled
  };
  user.notificationPreferences = merged;

  await safeQuery(() =>
    supabase.from('users').update({ notification_preferences: merged }).eq('id', userId)
  );
  return merged;
}

async function updateUserPushToken(userId, pushToken) {
  const user = await findUserById(userId);
  if (user) {
    user.pushToken = pushToken;
  }
  await safeQuery(() => supabase.from('users').update({ push_token: pushToken }).eq('id', userId));
  return user;
}

// ─── NOTIFICATION OPERATIONS ─────────────────────────────────
async function createNotification({
  id = `notif_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
  userId,
  type,
  title,
  body,
  referenceType = null,
  referenceId = null,
  metadata = null,
  isRead = false,
  createdAt = new Date().toISOString(),
}) {
  const notif = {
    id,
    userId,
    type,
    title,
    body,
    referenceType,
    referenceId,
    metadata,
    isRead,
    createdAt,
  };

  mockNotifications.unshift(notif);

  await safeQuery(() =>
    supabase.from('notifications').insert([
      {
        id,
        user_id: userId,
        type,
        title,
        body,
        reference_type: referenceType,
        reference_id: referenceId,
        metadata,
        is_read: isRead,
        created_at: createdAt,
      },
    ])
  );

  return notif;
}

async function getUserNotifications(userId, { limit = 40, offset = 0 } = {}) {
  const res = await safeQuery(() =>
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)
  );

  if (res && res.data && res.data.length > 0) {
    return res.data.map((r) => ({
      id: r.id,
      userId: r.user_id,
      type: r.type,
      title: r.title,
      body: r.body,
      referenceType: r.reference_type,
      referenceId: r.reference_id,
      metadata: r.metadata,
      isRead: r.is_read,
      createdAt: r.created_at,
    }));
  }

  return mockNotifications
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(offset, offset + limit);
}

async function getUnreadNotificationCount(userId) {
  const res = await safeQuery(() =>
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false)
  );

  if (res && typeof res.count === 'number') {
    return res.count;
  }

  return mockNotifications.filter((n) => n.userId === userId && !n.isRead).length;
}

async function markNotificationRead(notificationId, userId) {
  const notif = mockNotifications.find((n) => n.id === notificationId && n.userId === userId);
  if (notif) {
    notif.isRead = true;
  }

  await safeQuery(() =>
    supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
  );

  return { success: true };
}

async function markAllNotificationsRead(userId) {
  mockNotifications.forEach((n) => {
    if (n.userId === userId) n.isRead = true;
  });

  await safeQuery(() =>
    supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
  );

  return { success: true };
}

async function deleteNotification(notificationId, userId) {
  const idx = mockNotifications.findIndex((n) => n.id === notificationId && n.userId === userId);
  if (idx !== -1) {
    mockNotifications.splice(idx, 1);
  }

  await safeQuery(() =>
    supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', userId)
  );

  return { success: true };
}

// ─── 1-TO-1 VOICE + VIDEO CALLS ─────────────────────────────────
async function createCallRecord({ id, callerId, receiverId, connectionId, type = 'VOICE' }) {
  const callId = id || 'call_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const now = new Date().toISOString();
  const callRecord = {
    id: callId,
    callerId,
    receiverId,
    connectionId: connectionId || null,
    type: type.toUpperCase() === 'VIDEO' ? 'VIDEO' : 'VOICE',
    status: 'INITIATED',
    startedAt: now,
    answeredAt: null,
    endedAt: null,
    duration: 0,
    createdAt: now,
  };

  mockCalls.push(callRecord);

  await safeQuery(() =>
    supabase.from('calls').insert([
      {
        id: callRecord.id,
        caller_id: callRecord.callerId,
        receiver_id: callRecord.receiverId,
        connection_id: callRecord.connectionId,
        type: callRecord.type,
        status: callRecord.status,
        started_at: callRecord.startedAt,
        duration: callRecord.duration,
      },
    ])
  );

  return callRecord;
}

async function findCallById(callId) {
  const cached = mockCalls.find((c) => c.id === callId);
  if (cached) return cached;

  const result = await safeQuery(() =>
    supabase.from('calls').select('*').eq('id', callId).single()
  );

  if (result.data) {
    const row = result.data;
    const call = {
      id: row.id,
      callerId: row.caller_id,
      receiverId: row.receiver_id,
      connectionId: row.connection_id,
      type: row.type,
      status: row.status,
      startedAt: row.started_at,
      answeredAt: row.answered_at,
      endedAt: row.ended_at,
      duration: row.duration || 0,
      createdAt: row.created_at,
    };
    mockCalls.push(call);
    return call;
  }
  return null;
}

async function updateCallStatus(callId, updates = {}) {
  const call = await findCallById(callId);
  if (!call) return null;

  if (updates.status) call.status = updates.status;
  if (updates.answeredAt) call.answeredAt = updates.answeredAt;
  if (updates.endedAt) call.endedAt = updates.endedAt;

  // If status is ANSWERED and answeredAt not set, default it
  if (call.status === 'ANSWERED' && !call.answeredAt) {
    call.answeredAt = new Date().toISOString();
  }

  // If status is ENDED, ensure endedAt is set and compute duration if answered
  if (call.status === 'ENDED') {
    if (!call.endedAt) call.endedAt = new Date().toISOString();
    if (call.answeredAt && typeof updates.duration !== 'number') {
      const diffSecs = Math.max(0, Math.round((new Date(call.endedAt) - new Date(call.answeredAt)) / 1000));
      call.duration = diffSecs;
    }
  }

  if (typeof updates.duration === 'number') call.duration = updates.duration;

  await safeQuery(() =>
    supabase
      .from('calls')
      .update({
        status: call.status,
        answered_at: call.answeredAt,
        ended_at: call.endedAt,
        duration: call.duration,
      })
      .eq('id', callId)
  );

  return call;
}

async function getActiveCallForUser(userId) {
  const activeStatuses = ['INITIATED', 'RINGING', 'ANSWERED'];
  // Check mock cache
  const active = mockCalls.find(
    (c) =>
      (c.callerId === userId || c.receiverId === userId) &&
      activeStatuses.includes(c.status)
  );
  if (active) return active;

  // Supabase check
  const result = await safeQuery(() =>
    supabase
      .from('calls')
      .select('*')
      .or(`caller_id.eq.${userId},receiver_id.eq.${userId}`)
      .in('status', activeStatuses)
      .limit(1)
  );

  if (result.data && result.data.length > 0) {
    const row = result.data[0];
    return {
      id: row.id,
      callerId: row.caller_id,
      receiverId: row.receiver_id,
      connectionId: row.connection_id,
      type: row.type,
      status: row.status,
      startedAt: row.started_at,
      answeredAt: row.answered_at,
      endedAt: row.ended_at,
      duration: row.duration || 0,
      createdAt: row.created_at,
    };
  }
  return null;
}

async function verifyCallEligibility(callerId, receiverId, connectionId) {
  if (!callerId || !receiverId) {
    return { eligible: false, reason: 'Invalid caller or receiver identity.' };
  }

  if (callerId === receiverId) {
    return { eligible: false, reason: 'Cannot call yourself.' };
  }

  // 1. Check blocked status in both directions
  if (isBlocked(callerId, receiverId)) {
    return {
      eligible: false,
      reason: "Calling isn't available for this connection.",
      isBlocked: true,
    };
  }

  // 2. Check accounts active/not deactivated
  const caller = await findUserById(callerId);
  const receiver = await findUserById(receiverId);
  if (!caller || caller.isDeactivated || !receiver || receiver.isDeactivated) {
    return {
      eligible: false,
      reason: "Calling isn't available for deactivated accounts.",
    };
  }

  // 3. Check mutual active connection
  let conn = null;
  if (connectionId) {
    conn = await findConnectionById(connectionId);
  }

  if (!conn) {
    const activeConnections = await findActiveConnections(callerId);
    conn = activeConnections.find(
      (c) =>
        (c.userOneId === receiverId || c.userTwoId === receiverId) &&
        c.status === 'active'
    );
  }

  if (!conn || conn.status !== 'active') {
    return {
      eligible: false,
      reason: "Calling isn't available for this connection.",
      isNotConnected: true,
    };
  }

  // Make sure both parties match connection participants
  const isParticipant =
    (conn.userOneId === callerId && conn.userTwoId === receiverId) ||
    (conn.userOneId === receiverId && conn.userTwoId === callerId);

  if (!isParticipant) {
    return {
      eligible: false,
      reason: "Calling isn't available for this connection.",
    };
  }

  return { eligible: true, connection: conn };
}

async function findCallsForUser(userId, { limit = 30 } = {}) {
  const userCalls = mockCalls
    .filter((c) => c.callerId === userId || c.receiverId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit);

  return userCalls;
}

module.exports = {
  users: mockUsers,
  otps: mockOtps,
  journeys: mockJourneys,
  connectionRequests: mockConnectionRequests,
  connections: mockConnections,
  matches: mockMatches,
  messages: mockMessages,
  conversations: mockConversations,
  conversationMembers: mockConversationMembers,
  chatMessages: mockChatMessages,
  journeySessions: mockJourneySessions,
  journeyParticipants: mockJourneyParticipants,
  journeyStatusEvents: mockJourneyStatusEvents,
  reports: mockReports,
  journeyFeedback: mockJourneyFeedback,
  notifications: mockNotifications,
  calls: mockCalls,
  users: mockUsers,

  // Users
  findUserByPhone,
  findUserByEmail,
  findUserById,
  findUserByHandle,
  createUser,
  updateUserHandle,
  updateUserProfile,
  updateUserProfilePhoto,
  deactivateAccount,
  deleteAccount,
  getPublicUserProfile,
  setUserOnboarded,
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
  updateUserPushToken,

  // Notifications
  createNotification,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,

  // OTP
  setOtp,
  getOtp,
  deleteOtp,

  // Journeys & Matching
  createJourney,
  findActiveJourneyByUserId,
  findCompatibleJourneys,
  updateJourneyStatus,
  cancelUserJourneys,
  calculateRouteCompatibility,

  // Connection Requests
  createConnectionRequest,
  cancelConnectionRequest,
  checkRequestCooldown,
  recordRequestCooldown,
  findIncomingRequests,
  findOutgoingRequests,
  findRequestById,
  updateConnectionRequestStatus,

  // Mutual Connections
  createConnection,
  areUsersConnected,
  findActiveConnections,
  findConnectionById,
  endConnection,

  // Blocking & Safety
  isBlocked,
  blockUser,
  unblockUser,
  findBlockedUsers,
  createReport,
  findReports,

  // Post-Journey Feedback
  createJourneyFeedback,
  findJourneyFeedback,

  // Private Journey History
  findUserJourneyHistory,

  // Conversations & 1-to-1 Chat
  createConversation,
  addConversationMember,
  findConversationByConnectionId,
  findConversationById,
  findConversationMembership,
  findConversationMembers,
  createChatMessage,
  findChatMessageById,
  findChatMessages,
  updateMessageViewOnceConsumed,
  updateLastReadAt,
  getUnreadCount,
  updateConversationStatus,

  // Journey Mode & Meeting Coordination
  createJourneySession,
  findJourneySessionById,
  findJourneySessionByConnectionId,
  findActiveJourneySessionsForUser,
  updateJourneySession,
  createJourneyParticipant,
  findJourneyParticipant,
  findJourneyParticipants,
  updateJourneyParticipant,
  createJourneyStatusEvent,
  findJourneyStatusEvents,

  // 1-to-1 Calls
  createCallRecord,
  findCallById,
  updateCallStatus,
  getActiveCallForUser,
  verifyCallEligibility,
  findCallsForUser,

  // Legacy Chat
  createMessage,
  revealViewOnceMessage,
  purgeMatchMessages,
};


