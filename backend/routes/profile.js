/**
 * Metro Buddy — Profile, Trust & Safety API Routes
 * Mounted at /api/profile
 */
const express = require('express');
const multer = require('multer');
const router = express.Router();
const db = require('../supabaseDb');
const storageService = require('../services/storageService');

// Multer: in-memory for profile photo (max 5MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed for profile photos'));
    }
    cb(null, true);
  },
});

// ─── Authentication middleware ──────────────────────────────────────────────
const requireAuth = require('../middleware/auth');

// ─── Simple rate limit map (in-memory, per user) ─────────────────────────────
const rateLimits = new Map();
function rateLimit(key, maxRequests, windowMs) {
  return (req, res, next) => {
    const userId = req.userId || req.headers['x-user-id'] || req.ip;
    const mapKey = `${key}:${userId}`;
    const now = Date.now();
    const entry = rateLimits.get(mapKey) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + windowMs; }
    entry.count++;
    rateLimits.set(mapKey, entry);
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
  };
}

// ─── GET /api/profile/me ─────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await db.findUserById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const badges = [];
    if (user.email) badges.push('✓ Email Verified');
    if (user.phone) badges.push('✓ Phone Verified');
    if (user.journeyCount > 0) badges.push(`🚇 ${user.journeyCount} Journeys Completed`);
    if (user.ratingCount >= 3) {
      const avg = (user.ratingSum / user.ratingCount).toFixed(1);
      badges.push(`⭐ ${avg}/5 Rating (${user.ratingCount})`);
    } else if (user.ratingCount > 0) {
      badges.push('⭐ Positive Feedback');
    }

    let profilePhotoUrl = null;
    if (user.profilePhotoPath) {
      try { profilePhotoUrl = await storageService.createSignedUrl(user.profilePhotoPath, 3600); } catch (_) {}
    }

    res.json({
      id: user.id,
      anonymousHandle: user.anonymousHandle || 'Metro Commuter',
      bio: user.bio || null,
      age: user.age || null,
      gender: user.gender || null,
      profilePhotoUrl,
      journeyCount: user.journeyCount || 0,
      trustScore: user.trustScore || 100,
      verificationTier: user.verificationTier || 1,
      isDeactivated: user.isDeactivated || false,
      memberSince: user.createdAt,
      badges,
    });
  } catch (err) {
    console.error('[profile] GET /me error:', err.message);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// ─── PUT /api/profile/me ─────────────────────────────────────────────────────
router.put('/me', requireAuth, rateLimit('profile_update', 10, 3600000), async (req, res) => {
  try {
    const { handle, bio, age, gender } = req.body;
    if (handle !== undefined && (typeof handle !== 'string' || handle.trim().length < 2 || handle.trim().length > 30)) {
      return res.status(400).json({ error: 'Handle must be 2-30 characters' });
    }
    if (bio !== undefined && bio !== null && (typeof bio !== 'string' || bio.length > 200)) {
      return res.status(400).json({ error: 'Bio must be at most 200 characters' });
    }
    if (age !== undefined && age !== null) {
      const ageNum = parseInt(age, 10);
      if (isNaN(ageNum) || ageNum < 18 || ageNum > 99) return res.status(400).json({ error: 'Age must be between 18 and 99' });
    }
    const validGenders = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
    if (gender !== undefined && gender !== null && !validGenders.includes(gender)) {
      return res.status(400).json({ error: `Gender must be one of: ${validGenders.join(', ')}` });
    }

    const user = await db.updateUserProfile(req.userId, {
      handle: handle?.trim(),
      bio: bio?.trim() || null,
      age: age ?? null,
      gender: gender ?? null,
    });

    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, user: { anonymousHandle: user.anonymousHandle, bio: user.bio, age: user.age, gender: user.gender } });
  } catch (err) {
    console.error('[profile] PUT /me error:', err.message);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// ─── POST /api/profile/photo ─────────────────────────────────────────────────
router.post('/photo', requireAuth, rateLimit('profile_photo', 5, 3600000), upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No photo uploaded' });
    const ext = req.file.mimetype.split('/')[1] || 'jpg';
    const path = `profiles/${req.userId}/avatar.${ext}`;
    const uploadedPath = await storageService.uploadFile(path, req.file.buffer, req.file.mimetype);
    await db.updateUserProfilePhoto(req.userId, uploadedPath);
    const signedUrl = await storageService.createSignedUrl(uploadedPath, 3600);
    res.json({ success: true, profilePhotoUrl: signedUrl });
  } catch (err) {
    console.error('[profile] POST /photo error:', err.message);
    res.status(500).json({ error: 'Failed to upload profile photo' });
  }
});

// ─── DELETE /api/profile/photo ───────────────────────────────────────────────
router.delete('/photo', requireAuth, async (req, res) => {
  try {
    const user = await db.findUserById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.profilePhotoPath) { try { await storageService.deleteFile(user.profilePhotoPath); } catch (_) {} }
    await db.updateUserProfilePhoto(req.userId, null);
    res.json({ success: true });
  } catch (err) {
    console.error('[profile] DELETE /photo error:', err.message);
    res.status(500).json({ error: 'Failed to remove photo' });
  }
});

// ─── GET /api/profile/feedback/check ─────────────────────────────────────────
router.get('/feedback/check', requireAuth, async (req, res) => {
  try {
    const { journeySessionId } = req.query;
    if (!journeySessionId) return res.status(400).json({ error: 'journeySessionId is required' });
    const existing = await db.findJourneyFeedback(journeySessionId, req.userId);
    res.json({ alreadySubmitted: !!existing });
  } catch (err) {
    console.error('[profile] GET /feedback/check error:', err.message);
    res.status(500).json({ error: 'Failed to check feedback status' });
  }
});

// ─── GET /api/profile/history/my-journeys ────────────────────────────────────
router.get('/history/my-journeys', requireAuth, async (req, res) => {
  try {
    const history = await db.findUserJourneyHistory(req.userId);
    res.json({ journeys: history });
  } catch (err) {
    console.error('[profile] GET /history/my-journeys error:', err.message);
    res.status(500).json({ error: 'Failed to load journey history' });
  }
});

// ─── GET /api/profile/safety/blocked ─────────────────────────────────────────
router.get('/safety/blocked', requireAuth, async (req, res) => {
  try {
    const blocked = await db.findBlockedUsers(req.userId);
    res.json({ blocked });
  } catch (err) {
    console.error('[profile] GET /safety/blocked error:', err.message);
    res.status(500).json({ error: 'Failed to load blocked users' });
  }
});

// ─── POST /api/profile/safety/block ──────────────────────────────────────────
router.post('/safety/block', requireAuth, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    if (userId === req.userId) return res.status(400).json({ error: 'Cannot block yourself' });
    await db.blockUser(req.userId, userId);
    res.json({ success: true, message: 'User blocked' });
  } catch (err) {
    console.error('[profile] POST /safety/block error:', err.message);
    res.status(500).json({ error: 'Failed to block user' });
  }
});

// ─── POST /api/profile/safety/unblock ────────────────────────────────────────
router.post('/safety/unblock', requireAuth, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    await db.unblockUser(req.userId, userId);
    res.json({ success: true });
  } catch (err) {
    console.error('[profile] POST /safety/unblock error:', err.message);
    res.status(500).json({ error: 'Failed to unblock user' });
  }
});

// ─── POST /api/profile/feedback ──────────────────────────────────────────────
router.post('/feedback', requireAuth, rateLimit('feedback_submit', 20, 3600000), async (req, res) => {
  try {
    const { journeySessionId, toUserId, rating, tags, comment } = req.body;
    if (!journeySessionId) return res.status(400).json({ error: 'journeySessionId is required' });
    if (!toUserId) return res.status(400).json({ error: 'toUserId is required' });
    if (!rating || isNaN(parseInt(rating, 10)) || parseInt(rating, 10) < 1 || parseInt(rating, 10) > 5) {
      return res.status(400).json({ error: 'Rating must be 1-5' });
    }
    if (req.userId === toUserId) return res.status(400).json({ error: 'Cannot submit feedback for yourself' });

    const feedback = await db.createJourneyFeedback({
      journeySessionId,
      fromUserId: req.userId,
      toUserId,
      rating: parseInt(rating, 10),
      tags: Array.isArray(tags) ? tags.slice(0, 5) : [],
      comment: comment ? comment.substring(0, 300) : null,
    });

    res.json({ success: true, feedback });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    console.error('[profile] POST /feedback error:', err.message);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
});

// ─── POST /api/profile/report ─────────────────────────────────────────────────
router.post('/report', requireAuth, rateLimit('report', 5, 3600000), async (req, res) => {
  try {
    const { reportedUserId, category, description, journeySessionId, connectionId } = req.body;
    if (!reportedUserId) return res.status(400).json({ error: 'reportedUserId is required' });
    if (!category) return res.status(400).json({ error: 'category is required' });
    if (req.userId === reportedUserId) return res.status(400).json({ error: 'Cannot report yourself' });

    const VALID_CATEGORIES = ['Harassment', 'Fake profile', 'Unsafe behavior', 'Inappropriate content', 'Spam', 'Other'];
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: `Category must be one of: ${VALID_CATEGORIES.join(', ')}` });
    }

    const report = await db.createReport({
      reporterUserId: req.userId,
      reportedUserId,
      journeySessionId: journeySessionId || null,
      connectionId: connectionId || null,
      category,
      description: description ? description.substring(0, 500) : null,
    });

    if (!db.isBlocked(req.userId, reportedUserId)) {
      await db.blockUser(req.userId, reportedUserId);
    }

    res.json({ success: true, reportId: report.id });
  } catch (err) {
    console.error('[profile] POST /report error:', err.message);
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

// ─── POST /api/profile/deactivate ────────────────────────────────────────────
router.post('/deactivate', requireAuth, async (req, res) => {
  try {
    const user = await db.deactivateAccount(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, message: 'Account deactivated. Log in anytime to reactivate.' });
  } catch (err) {
    console.error('[profile] POST /deactivate error:', err.message);
    res.status(500).json({ error: 'Failed to deactivate account' });
  }
});

// ─── DELETE /api/profile/account ─────────────────────────────────────────────
router.delete('/account', requireAuth, async (req, res) => {
  try {
    const { confirm } = req.body;
    if (confirm !== 'DELETE_MY_ACCOUNT') {
      return res.status(400).json({ error: 'Please confirm account deletion by passing { "confirm": "DELETE_MY_ACCOUNT" }' });
    }
    const user = await db.findUserById(req.userId);
    if (user?.profilePhotoPath) { try { await storageService.deleteFile(user.profilePhotoPath); } catch (_) {} }
    await db.deleteAccount(req.userId);
    res.json({ success: true, message: 'Account permanently deleted.' });
  } catch (err) {
    console.error('[profile] DELETE /account error:', err.message);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

// ─── GET /api/profile/:userId ─────────────────────────────────────────────────
router.get('/:userId', requireAuth, async (req, res) => {
  try {
    const targetId = req.params.userId;
    if (db.isBlocked(req.userId, targetId)) return res.status(403).json({ error: 'Profile unavailable' });

    const publicProfile = await db.getPublicUserProfile(targetId);
    if (!publicProfile) return res.status(404).json({ error: 'User not found' });

    let profilePhotoUrl = null;
    if (publicProfile.profilePhotoPath) {
      try { profilePhotoUrl = await storageService.createSignedUrl(publicProfile.profilePhotoPath, 3600); } catch (_) {}
    }

    res.json({ ...publicProfile, profilePhotoUrl, profilePhotoPath: undefined });
  } catch (err) {
    console.error('[profile] GET /:userId error:', err.message);
    res.status(500).json({ error: 'Failed to load commuter profile' });
  }
});

module.exports = router;
