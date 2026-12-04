const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('./supabaseDb');
const { getJwtSecret, getAllowedOrigins } = require('./config/env');

let io = null;

/**
 * Initialize Socket.IO server attached to Express HTTP server.
 */
function initSocket(server) {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Blocked by Socket.IO CORS policy'));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // Middleware: Authenticate socket connection with JWT
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token ||
      socket.handshake.headers['x-auth-token'];

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    try {
      const decoded = jwt.verify(token, getJwtSecret());
      if (!decoded || !decoded.user || !decoded.user.id) {
        return next(new Error('Authentication failed: invalid token payload'));
      }
      socket.userId = decoded.user.id;
      next();
    } catch (err) {
      next(new Error('Authentication failed: invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    console.log(`🔌 [Socket.IO] User connected: ${userId} (Socket ID: ${socket.id})`);

    // Auto-join personal room: user_<userId>
    socket.join(`user_${userId}`);

    // Join conversation room with membership validation
    socket.on('chat:join_conversation', async ({ conversationId }) => {
      if (!conversationId) return;
      try {
        const member = await db.findConversationMembership(conversationId, userId);
        if (!member) {
          console.warn(`🚨 [Socket.IO] Unauthorized conversation join attempt by user ${userId} to room ${conversationId}`);
          return socket.emit('error', { error: 'Unauthorized: Not a conversation member' });
        }
        socket.join(`conversation_${conversationId}`);
        console.log(`💬 [Socket.IO] User ${userId} joined room: conversation_${conversationId}`);
      } catch (err) {
        console.warn(`[Socket.IO] Error verifying conversation membership:`, err.message);
      }
    });

    // Leave conversation room
    socket.on('chat:leave_conversation', ({ conversationId }) => {
      if (conversationId) {
        socket.leave(`conversation_${conversationId}`);
        console.log(`💬 [Socket.IO] User ${userId} left room: conversation_${conversationId}`);
      }
    });

    // Join journey session room with membership validation
    socket.on('journey:join_session', async ({ sessionId }) => {
      if (!sessionId) return;
      try {
        const session = await db.findJourneySessionById(sessionId);
        if (!session || (session.userAId !== userId && session.userBId !== userId)) {
          console.warn(`🚨 [Socket.IO] Unauthorized journey session join attempt by user ${userId} to room ${sessionId}`);
          return socket.emit('error', { error: 'Unauthorized: Not a journey session participant' });
        }
        socket.join(`journey_session_${sessionId}`);
        console.log(`🚇 [Socket.IO] User ${userId} joined room: journey_session_${sessionId}`);
      } catch (err) {
        console.warn(`[Socket.IO] Error verifying journey session:`, err.message);
      }
    });

    // Leave journey session room
    socket.on('journey:leave_session', ({ sessionId }) => {
      if (sessionId) {
        socket.leave(`journey_session_${sessionId}`);
        console.log(`🚇 [Socket.IO] User ${userId} left room: journey_session_${sessionId}`);
      }
    });

    // Ephemeral typing indicator broadcast
    socket.on('chat:typing', ({ conversationId, isTyping, handle }) => {
      if (conversationId) {
        socket.to(`conversation_${conversationId}`).emit('chat:typing', {
          conversationId,
          userId,
          handle: handle || 'Metro Buddy',
          isTyping: !!isTyping,
        });
      }
    });

    // Stop typing broadcast
    socket.on('chat:stop_typing', ({ conversationId }) => {
      if (conversationId) {
        socket.to(`conversation_${conversationId}`).emit('chat:stop_typing', {
          conversationId,
          userId,
        });
      }
    });

    // Legacy match room support (backwards-compatibility)
    socket.on('chat:join', ({ matchId }) => {
      if (matchId) {
        socket.join(`match_${matchId}`);
        socket.join(`conversation_${matchId}`);
        console.log(`💬 [Socket.IO] User ${userId} joined room: match_${matchId}`);
      }
    });

    socket.on('chat:leave', ({ matchId }) => {
      if (matchId) {
        socket.leave(`match_${matchId}`);
        socket.leave(`conversation_${matchId}`);
        console.log(`💬 [Socket.IO] User ${userId} left room: match_${matchId}`);
      }
    });

    // ─── WEBRTC 1-TO-1 CALL SIGNALING ────────────────────────────
    socket.on('call:join_room', async ({ callId }) => {
      if (!callId) return;
      try {
        const call = await db.findCallById(callId);
        if (!call || (call.callerId !== userId && call.receiverId !== userId)) {
          console.warn(`🚨 [Socket.IO] Unauthorized call room join attempt by user ${userId} to room ${callId}`);
          return socket.emit('error', { error: 'Unauthorized: Not a call participant' });
        }
        socket.join(`call_${callId}`);
        console.log(`📞 [Socket.IO] User ${userId} joined room: call_${callId}`);
      } catch (err) {
        console.warn(`[Socket.IO] Error verifying call room membership:`, err.message);
      }
    });

    socket.on('call:leave_room', ({ callId }) => {
      if (callId) {
        socket.leave(`call_${callId}`);
        console.log(`📞 [Socket.IO] User ${userId} left room: call_${callId}`);
      }
    });

    socket.on('call:offer', ({ callId, sdp, targetUserId }) => {
      if (callId && sdp) {
        console.log(`📞 [Socket.IO] Relaying SDP offer for call ${callId} from ${userId}`);
        if (targetUserId) {
          socket.to(`user_${targetUserId}`).emit('call:offer', { callId, sdp, senderId: userId });
        } else {
          socket.to(`call_${callId}`).emit('call:offer', { callId, sdp, senderId: userId });
        }
      }
    });

    socket.on('call:answer', ({ callId, sdp, targetUserId }) => {
      if (callId && sdp) {
        console.log(`📞 [Socket.IO] Relaying SDP answer for call ${callId} from ${userId}`);
        if (targetUserId) {
          socket.to(`user_${targetUserId}`).emit('call:answer', { callId, sdp, senderId: userId });
        } else {
          socket.to(`call_${callId}`).emit('call:answer', { callId, sdp, senderId: userId });
        }
      }
    });

    socket.on('call:ice_candidate', ({ callId, candidate, targetUserId }) => {
      if (callId && candidate) {
        if (targetUserId) {
          socket.to(`user_${targetUserId}`).emit('call:ice_candidate', { callId, candidate, senderId: userId });
        } else {
          socket.to(`call_${callId}`).emit('call:ice_candidate', { callId, candidate, senderId: userId });
        }
      }
    });

    socket.on('call:decline', ({ callId, reason }) => {
      if (callId) {
        console.log(`📞 [Socket.IO] Call declined for ${callId} by ${userId}`);
        socket.to(`call_${callId}`).emit('call:declined', { callId, reason: reason || 'declined' });
        socket.leave(`call_${callId}`);
      }
    });

    socket.on('call:end', ({ callId, reason }) => {
      if (callId) {
        console.log(`📞 [Socket.IO] Call ended for ${callId} by ${userId}`);
        socket.to(`call_${callId}`).emit('call:ended', { callId, reason: reason || 'ended' });
        socket.leave(`call_${callId}`);
      }
    });

    socket.on('disconnect', async (reason) => {
      console.log(`🔌 [Socket.IO] User disconnected: ${userId} (${reason})`);
      try {
        const db = require('./supabaseDb');
        const activeCall = await db.getActiveCallForUser(userId);
        if (activeCall) {
          console.log(`⚠️ [Socket.IO] Ending active call ${activeCall.id} due to user ${userId} disconnect`);
          await db.updateCallStatus(activeCall.id, { status: 'ENDED', endedAt: new Date().toISOString() });
          const otherUserId = activeCall.callerId === userId ? activeCall.receiverId : activeCall.callerId;
          io.to(`user_${otherUserId}`).emit('call:ended', {
            callId: activeCall.id,
            reason: 'Peer disconnected',
          });
          io.to(`call_${activeCall.id}`).emit('call:ended', {
            callId: activeCall.id,
            reason: 'Peer disconnected',
          });
        }
      } catch (err) {
        console.warn('⚠️ [Socket.IO] Error handling disconnect for calls:', err.message);
      }
    });
  });

  return io;
}

/**
 * Get Socket.IO instance
 */
function getIo() {
  if (!io) {
    throw new Error('Socket.IO is not initialized!');
  }
  return io;
}

/**
 * Helper: Emit match:found to both matched users in real time
 */
function notifyMatchFound(user1Id, user2Id, matchData) {
  if (!io) return;
  console.log(`⚡ [Socket.IO] Emitting match:found to user_${user1Id} and user_${user2Id}`);
  io.to(`user_${user1Id}`).emit('match:found', { match: matchData });
  io.to(`user_${user2Id}`).emit('match:found', { match: matchData });
}

/**
 * Helper: Broadcast real-time message to match chat room & personal user rooms
 */
function notifyChatMessage(matchId, message) {
  if (!io) return;
  console.log(`💬 [Socket.IO] Emitting chat:message for match ${matchId}`);
  io.to(`match_${matchId}`).emit('chat:message', message);
}

/**
 * Helper: Broadcast view-once opened event to match chat room
 */
function notifyViewOnceOpened(matchId, messageId) {
  if (!io) return;
  io.to(`match_${matchId}`).emit('chat:view_once_opened', { messageId });
}

/**
 * Helper: Broadcast journey ended / dissolved event
 */
function notifyJourneyEnded(matchId, user1Id, user2Id) {
  if (!io) return;
  console.log(`🚫 [Socket.IO] Emitting journey:ended for match ${matchId}`);
  io.to(`match_${matchId}`).emit('journey:ended', { matchId });
  if (user1Id) io.to(`user_${user1Id}`).emit('journey:ended', { matchId });
  if (user2Id) io.to(`user_${user2Id}`).emit('journey:ended', { matchId });
}

module.exports = {
  initSocket,
  getIo,
  getSocketIO: getIo,
  notifyMatchFound,
  notifyChatMessage,
  notifyViewOnceOpened,
  notifyJourneyEnded,
};
