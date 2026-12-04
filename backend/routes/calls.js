const express = require('express');
const router = express.Router();
const db = require('../supabaseDb');
const { getIo } = require('../socket');
const notificationService = require('../services/notificationService');

const auth = require('../middleware/auth');
const { callRateLimiter } = require('../middleware/rateLimiter');

/**
 * Format duration in seconds to M:SS or H:MM:SS
 */
function formatCallDuration(seconds) {
  if (!seconds || seconds <= 0) return '0s';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}:${remM.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Helper to get ICE servers configuration
 */
function getIceServers() {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ];

  if (process.env.TURN_SERVER_URL) {
    servers.push({
      urls: process.env.TURN_SERVER_URL,
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_PASSWORD || '',
    });
  }

  return servers;
}

/**
 * Helper to record a call event message into the conversation
 */
async function recordCallChatMessage(call, eventType, durationSecs = 0) {
  try {
    let conversation = null;
    if (call.connectionId) {
      conversation = await db.findConversationByConnectionId(call.connectionId);
    }
    if (!conversation) return;

    const isVideo = call.type === 'VIDEO';
    const icon = isVideo ? '📹' : '📞';
    const label = isVideo ? 'video call' : 'voice call';

    let content = '';
    if (eventType === 'completed') {
      content = `${icon} ${isVideo ? 'Video' : 'Voice'} call — ${formatCallDuration(durationSecs)}`;
    } else if (eventType === 'missed') {
      content = `${icon} Missed ${label}`;
    } else if (eventType === 'declined') {
      content = `${icon} Declined ${label}`;
    } else if (eventType === 'busy') {
      content = `${icon} Unavailable ${label}`;
    } else {
      content = `${icon} ${isVideo ? 'Video' : 'Voice'} call ended`;
    }

    const message = await db.createChatMessage({
      conversationId: conversation.id,
      senderId: call.callerId,
      messageType: 'call_event',
      content,
      duration: durationSecs,
      status: 'sent',
    });

    try {
      const io = getIo();
      io.to(`conversation_${conversation.id}`).emit('chat:message', message);
      io.to(`match_${conversation.id}`).emit('chat:message', message);
    } catch (e) {
      // Socket may not be initialized in isolated test
    }
  } catch (err) {
    console.warn('⚠️ [Calls] Error recording call chat event:', err.message);
  }
}

// ─── ROUTES ───────────────────────────────────────────────────

/**
 * @route   GET /api/calls/ice-servers
 * @desc    Get STUN/TURN ICE server configuration
 * @access  Private
 */
router.get('/ice-servers', auth, (req, res) => {
  res.json({ iceServers: getIceServers() });
});

/**
 * @route   GET /api/calls/eligibility/:receiverId
 * @desc    Check if authenticated user is eligible to call receiver
 * @access  Private
 */
router.get('/eligibility/:receiverId', auth, async (req, res) => {
  try {
    const callerId = req.user.id;
    const receiverId = req.params.receiverId;
    const connectionId = req.query.connectionId;

    const eligibility = await db.verifyCallEligibility(callerId, receiverId, connectionId);
    res.json(eligibility);
  } catch (err) {
    console.error('❌ [Calls] Eligibility check error:', err.message);
    res.status(500).json({ error: 'Server error checking call eligibility' });
  }
});

/**
 * @route   POST /api/calls/initiate
 * @desc    Initiate a 1-to-1 voice or video call
 * @access  Private
 */
router.post('/initiate', auth, callRateLimiter, async (req, res) => {
  try {
    const callerId = req.user.id;
    const { receiverId, connectionId, type = 'VOICE' } = req.body;

    if (!receiverId) {
      return res.status(400).json({ error: 'receiverId is required' });
    }

    // 1. Verify eligibility (mutual connection + neither party blocked + neither deactivated)
    const eligibility = await db.verifyCallEligibility(callerId, receiverId, connectionId);
    if (!eligibility.eligible) {
      return res.status(403).json({
        error: eligibility.reason || "Calling isn't available for this connection.",
        isBlocked: eligibility.isBlocked || false,
      });
    }

    const resolvedConnection = eligibility.connection;

    // 2. Enforce one active call per user: Check if caller is already in an active call
    const callerActive = await db.getActiveCallForUser(callerId);
    if (callerActive) {
      return res.status(400).json({
        error: 'You already have an active call in progress.',
        activeCallId: callerActive.id,
      });
    }

    // 3. Check if receiver is already in an active call (BUSY state)
    const receiverActive = await db.getActiveCallForUser(receiverId);
    if (receiverActive) {
      const busyCall = await db.createCallRecord({
        callerId,
        receiverId,
        connectionId: resolvedConnection?.id || connectionId,
        type,
      });
      await db.updateCallStatus(busyCall.id, { status: 'BUSY' });
      await recordCallChatMessage(busyCall, 'busy', 0);

      return res.status(486).json({
        error: 'User is currently unavailable.',
        busy: true,
        callId: busyCall.id,
      });
    }

    // 4. Create call record
    const call = await db.createCallRecord({
      callerId,
      receiverId,
      connectionId: resolvedConnection?.id || connectionId,
      type,
    });

    // 5. Fetch caller profile for incoming notification
    const callerUser = await db.findUserById(callerId);
    const callerHandle = callerUser?.anonymousHandle || 'Metro Buddy';
    const callerAvatar = callerUser?.profilePhotoPath ? null : '🧑‍🤝‍🧑';

    // 6. Broadcast incoming call via Socket.IO to receiver's personal room
    try {
      const io = getIo();
      io.to(`user_${receiverId}`).emit('call:incoming', {
        callId: call.id,
        callerId,
        callerHandle,
        callerAvatar,
        callerPhoto: callerUser?.profilePhotoPath || null,
        type: call.type,
        connectionId: call.connectionId,
        startedAt: call.startedAt,
      });
    } catch (e) {
      console.warn('⚠️ [Calls] Socket broadcast skipped:', e.message);
    }

    // 7. Dispatch notification if receiver has preferences enabled
    notificationService.notifyUser({
      userId: receiverId,
      type: 'call',
      title: 'Incoming Metro Buddy Call',
      body: `${callerHandle} is calling you...`,
      referenceType: 'call',
      referenceId: call.id,
      metadata: {
        callId: call.id,
        callerId,
        type: call.type,
        connectionId: call.connectionId,
      },
    }).catch((err) => console.warn('⚠️ [Calls] Push dispatch error:', err.message));

    return res.status(201).json({
      call,
      iceServers: getIceServers(),
    });
  } catch (err) {
    console.error('❌ [Calls] Initiate call error:', err.message);
    res.status(500).json({ error: 'Server error initiating call' });
  }
});

/**
 * @route   POST /api/calls/:id/accept
 * @desc    Accept an incoming call
 * @access  Private
 */
router.post('/:id/accept', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const callId = req.params.id;

    const call = await db.findCallById(callId);
    if (!call) {
      return res.status(404).json({ error: 'Call not found' });
    }

    if (call.receiverId !== userId) {
      return res.status(403).json({ error: 'Only the receiver can accept this call' });
    }

    if (call.status !== 'INITIATED' && call.status !== 'RINGING') {
      return res.status(400).json({ error: `Call cannot be accepted in status ${call.status}` });
    }

    const updated = await db.updateCallStatus(callId, {
      status: 'ANSWERED',
      answeredAt: new Date().toISOString(),
    });

    try {
      const io = getIo();
      io.to(`user_${call.callerId}`).emit('call:accepted', {
        callId,
        answeredAt: updated.answeredAt,
      });
      io.to(`call_${callId}`).emit('call:accepted', {
        callId,
        answeredAt: updated.answeredAt,
      });
    } catch (e) {}

    res.json({ call: updated, iceServers: getIceServers() });
  } catch (err) {
    console.error('❌ [Calls] Accept call error:', err.message);
    res.status(500).json({ error: 'Server error accepting call' });
  }
});

/**
 * @route   POST /api/calls/:id/decline
 * @desc    Decline an incoming call
 * @access  Private
 */
router.post('/:id/decline', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const callId = req.params.id;
    const { reason = 'declined' } = req.body;

    const call = await db.findCallById(callId);
    if (!call) {
      return res.status(404).json({ error: 'Call not found' });
    }

    if (call.receiverId !== userId && call.callerId !== userId) {
      return res.status(403).json({ error: 'Not authorized for this call' });
    }

    const updated = await db.updateCallStatus(callId, {
      status: 'DECLINED',
      endedAt: new Date().toISOString(),
    });

    try {
      const io = getIo();
      io.to(`user_${call.callerId}`).emit('call:declined', { callId, reason });
      io.to(`user_${call.receiverId}`).emit('call:declined', { callId, reason });
      io.to(`call_${callId}`).emit('call:declined', { callId, reason });
    } catch (e) {}

    await recordCallChatMessage(call, 'declined', 0);

    res.json({ call: updated });
  } catch (err) {
    console.error('❌ [Calls] Decline call error:', err.message);
    res.status(500).json({ error: 'Server error declining call' });
  }
});

/**
 * @route   POST /api/calls/:id/end
 * @desc    End an active call or cancel an outgoing call
 * @access  Private
 */
router.post('/:id/end', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const callId = req.params.id;
    const { reason = 'ended' } = req.body;

    const call = await db.findCallById(callId);
    if (!call) {
      return res.status(404).json({ error: 'Call not found' });
    }

    if (call.callerId !== userId && call.receiverId !== userId) {
      return res.status(403).json({ error: 'Not authorized for this call' });
    }

    const wasAnswered = call.status === 'ANSWERED';
    const finalStatus = wasAnswered ? 'ENDED' : 'MISSED';

    const updated = await db.updateCallStatus(callId, {
      status: finalStatus,
      endedAt: new Date().toISOString(),
    });

    try {
      const io = getIo();
      io.to(`user_${call.callerId}`).emit('call:ended', {
        callId,
        status: finalStatus,
        duration: updated.duration,
        reason,
      });
      io.to(`user_${call.receiverId}`).emit('call:ended', {
        callId,
        status: finalStatus,
        duration: updated.duration,
        reason,
      });
      io.to(`call_${callId}`).emit('call:ended', {
        callId,
        status: finalStatus,
        duration: updated.duration,
        reason,
      });
    } catch (e) {}

    const eventType = wasAnswered ? 'completed' : 'missed';
    await recordCallChatMessage(call, eventType, updated.duration);

    res.json({ call: updated });
  } catch (err) {
    console.error('❌ [Calls] End call error:', err.message);
    res.status(500).json({ error: 'Server error ending call' });
  }
});

/**
 * @route   GET /api/calls/history
 * @desc    Get user's call history
 * @access  Private
 */
router.get('/history', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit, 10) || 30;
    const calls = await db.findCallsForUser(userId, { limit });
    res.json({ calls });
  } catch (err) {
    console.error('❌ [Calls] History error:', err.message);
    res.status(500).json({ error: 'Server error fetching call history' });
  }
});

module.exports = router;
