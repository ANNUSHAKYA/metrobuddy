/**
 * Metro Buddy — Notifications API Routes
 * Mounted at /api/notifications
 */

const express = require('express');
const router = express.Router();
const db = require('../supabaseDb');

// Unified JWT authentication middleware
const requireAuth = require('../middleware/auth');

// Simple in-memory rate limiting
const rateLimits = new Map();
function rateLimit(key, maxRequests, windowMs) {
  return (req, res, next) => {
    const userId = req.userId || req.headers['x-user-id'] || req.ip;
    const mapKey = `${key}:${userId}`;
    const now = Date.now();
    const entry = rateLimits.get(mapKey) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count++;
    rateLimits.set(mapKey, entry);
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
  };
}

/**
 * GET /api/notifications
 * Fetch user's notifications with pagination + unread count
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 40, 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [notifications, unreadCount] = await Promise.all([
      db.getUserNotifications(req.userId, { limit, offset }),
      db.getUnreadNotificationCount(req.userId),
    ]);

    return res.json({
      notifications,
      unreadCount,
    });
  } catch (err) {
    console.error('Error fetching notifications:', err);
    return res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

/**
 * GET /api/notifications/unread-count
 * Quick query for navigation badge counts
 */
router.get('/unread-count', requireAuth, async (req, res) => {
  try {
    const unreadCount = await db.getUnreadNotificationCount(req.userId);
    return res.json({ unreadCount });
  } catch (err) {
    console.error('Error fetching unread count:', err);
    return res.status(500).json({ error: 'Failed to fetch unread count' });
  }
});

/**
 * PUT /api/notifications/:id/read
 * Mark a single notification as read
 */
router.put('/:id/read', requireAuth, async (req, res) => {
  try {
    const notifId = req.params.id;
    await db.markNotificationRead(notifId, req.userId);
    const unreadCount = await db.getUnreadNotificationCount(req.userId);
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('Error marking notification read:', err);
    return res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

/**
 * PUT /api/notifications/mark-all-read
 * Mark all user notifications as read
 */
router.put('/mark-all-read', requireAuth, async (req, res) => {
  try {
    await db.markAllNotificationsRead(req.userId);
    return res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('Error marking all notifications read:', err);
    return res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

/**
 * DELETE /api/notifications/:id
 * Delete a notification
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const notifId = req.params.id;
    await db.deleteNotification(notifId, req.userId);
    const unreadCount = await db.getUnreadNotificationCount(req.userId);
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('Error deleting notification:', err);
    return res.status(500).json({ error: 'Failed to delete notification' });
  }
});

/**
 * GET /api/notifications/preferences
 * Get user notification preference settings
 */
router.get('/preferences', requireAuth, async (req, res) => {
  try {
    const preferences = await db.getUserNotificationPreferences(req.userId);
    return res.json({ preferences });
  } catch (err) {
    console.error('Error fetching preferences:', err);
    return res.status(500).json({ error: 'Failed to fetch notification preferences' });
  }
});

/**
 * PUT /api/notifications/preferences
 * Update user notification preferences
 */
router.put('/preferences', requireAuth, rateLimit('notif_prefs', 15, 60000), async (req, res) => {
  try {
    const { preferences } = req.body;
    if (!preferences || typeof preferences !== 'object') {
      return res.status(400).json({ error: 'Preferences object is required' });
    }

    const updated = await db.updateUserNotificationPreferences(req.userId, preferences);
    return res.json({ success: true, preferences: updated });
  } catch (err) {
    console.error('Error updating preferences:', err);
    return res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

/**
 * POST /api/notifications/push-token
 * Register Expo push token for user device
 */
router.post('/push-token', requireAuth, rateLimit('push_token', 10, 60000), async (req, res) => {
  try {
    const { pushToken } = req.body;
    if (!pushToken || typeof pushToken !== 'string') {
      return res.status(400).json({ error: 'Valid pushToken string is required' });
    }

    await db.updateUserPushToken(req.userId, pushToken.trim());
    return res.json({ success: true });
  } catch (err) {
    console.error('Error updating push token:', err);
    return res.status(500).json({ error: 'Failed to save push token' });
  }
});

module.exports = router;
