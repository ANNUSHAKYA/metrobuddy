/**
 * Metro Buddy — Notification Service
 * Handles notification creation, user preference checks, privacy sanitization,
 * real-time Socket.IO dispatch, and Expo push notifications.
 */

const db = require('../supabaseDb');
const { getSocketIO } = require('../socket');

// Map notification type to user preference category
const TYPE_TO_CATEGORY = {
  connection_request: 'connection_requests',
  connection_accepted: 'connection_requests',
  match: 'matches',
  message: 'messages',
  media: 'messages',
  meeting_confirmed: 'journey_updates',
  meeting_arrived: 'journey_updates',
  journey_started: 'journey_updates',
  journey_completed: 'journey_updates',
  safety_block: 'safety',
  system: 'safety',
  call: 'messages',
};

// Privacy sanitizer for notification payloads
function sanitizeNotificationBody(type, rawBody, fallbackBody) {
  if (type === 'message') {
    // If rawBody is a notification summary (e.g. contains 'message' or 'from'), keep it; otherwise safe default
    if (rawBody && (rawBody.includes('message') || rawBody.includes('sent you') || rawBody.includes('from '))) {
      return rawBody;
    }
    return 'You have a new message.';
  }
  if (type === 'media') {
    // If rawBody specifies the media type (e.g. photo, video, voice), keep it
    if (rawBody && (rawBody.includes('photo') || rawBody.includes('video') || rawBody.includes('voice') || rawBody.includes('media'))) {
      return rawBody;
    }
    return 'You received a new media message.';
  }
  return rawBody || fallbackBody || '';
}

/**
 * Send an Expo Push Notification if user has a registered push token
 */
async function sendExpoPushNotification(pushToken, { title, body, data }) {
  if (!pushToken || typeof pushToken !== 'string' || !pushToken.startsWith('ExponentPushToken[')) {
    return null;
  }

  try {
    const payload = {
      to: pushToken,
      sound: 'default',
      title,
      body,
      data: data || {},
      priority: 'high',
      channelId: 'metro-buddy-alerts',
    };

    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    return await res.json();
  } catch (err) {
    console.warn('⚠️ [NotificationService] Failed to send Expo push:', err.message);
    return null;
  }
}


/**
 * Create and dispatch a notification
 *
 * @param {Object} params
 * @param {string} params.userId - Recipient user ID
 * @param {string} params.type - Notification type ('match', 'connection_request', etc.)
 * @param {string} params.title - Notification title
 * @param {string} params.body - Notification body
 * @param {string} [params.referenceType] - 'chat', 'connection', 'journey', 'match', 'safety'
 * @param {string} [params.referenceId] - ID of referenced entity
 * @param {Object} [params.metadata] - Extra safe metadata (senderHandle, avatar, station, etc.)
 */
async function notifyUser({
  userId,
  type,
  title,
  body,
  referenceType = null,
  referenceId = null,
  metadata = {},
}) {
  try {
    if (!userId || !type || !title) return null;

    const user = await db.findUserById(userId);
    if (!user || user.isDeactivated) return null;

    // Check user preferences
    const category = TYPE_TO_CATEGORY[type] || 'system';
    const prefs = user.notificationPreferences || {};
    if (category !== 'safety' && prefs[category] === false) {
      // User opted out of this notification category
      return null;
    }

    // Sanitize body for privacy
    const sanitizedBody = sanitizeNotificationBody(type, body, title);

    // Save notification to DB
    const notif = await db.createNotification({
      userId,
      type,
      title,
      body: sanitizedBody,
      referenceType,
      referenceId,
      metadata,
    });

    // 1. Emit real-time in-app notification via Socket.IO
    try {
      const io = getSocketIO();
      if (io) {
        io.to(`user_${userId}`).emit('notification:new', notif);
      }
    } catch {
      // Socket.IO may not be initialized in test runner
    }

    // 2. Dispatch push notification if pushToken registered
    if (user.pushToken) {
      sendExpoPushNotification(user.pushToken, {
        title,
        body: sanitizedBody,
        data: {
          notificationId: notif.id,
          referenceType,
          referenceId,
          type,
        },
      }).catch(() => {});
    }

    return notif;
  } catch (err) {
    console.warn('⚠️ [NotificationService] Error in notifyUser:', err.message);
    return null;
  }
}

module.exports = {
  notifyUser,
  sendExpoPushNotification,
  TYPE_TO_CATEGORY,
  sanitizeNotificationBody,
};
