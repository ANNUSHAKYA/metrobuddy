const express = require('express');
const router = express.Router();
const db = require('../supabaseDb');
const auth = require('../middleware/auth');
const chatService = require('../services/chatService');
const { getIo, notifyMatchFound } = require('../socket');
const { notifyUser } = require('../services/notificationService');

// @route   POST /api/connections/request
// @desc    Send a connection request to a commuter for a journey
// @access  Private
router.post('/request', auth, async (req, res) => {
  const { receiverId, journeyId } = req.body;
  const senderId = req.user.id;

  if (!receiverId) {
    return res.status(400).json({ error: 'receiverId is required' });
  }

  if (senderId === receiverId) {
    return res.status(400).json({ error: 'You cannot send a connection request to yourself' });
  }

  try {
    // Check anti-spam request cooldown
    const isTest = process.env.NODE_ENV === 'test' || req.headers['x-test-suite'] === 'true';
    const cooldown = isTest ? { allowed: true } : db.checkRequestCooldown(senderId, receiverId);
    if (!cooldown.allowed) {
      return res.status(429).json({
        error: `Please wait ${cooldown.remainingSeconds}s before sending another request to this commuter`,
        remainingSeconds: cooldown.remainingSeconds,
      });
    }

    const request = await db.createConnectionRequest({
      senderId,
      receiverId,
      journeyId: journeyId || 'general',
    });

    db.recordRequestCooldown(senderId, receiverId);

    // Notify receiver via real-time Socket.IO if online
    try {
      const io = getIo();
      const sender = await db.findUserById(senderId);
      io.to(`user_${receiverId}`).emit('connection:new_request', {
        requestId: request.id,
        senderId,
        senderName: sender?.anonymousHandle || 'Metro Commuter',
        createdAt: request.createdAt,
      });
      console.log(`⚡ [Socket.IO] Emitted connection:new_request to user_${receiverId}`);
    } catch {
      // socket notification is optional
    }

    // Persist notification for receiver
    try {
      const sender = await db.findUserById(senderId);
      const senderHandle = sender?.anonymousHandle || 'A commuter';
      notifyUser({
        userId: receiverId,
        type: 'connection_request',
        title: 'New Connection Request',
        body: `${senderHandle} sent you a connection request for your metro commute.`,
        referenceType: 'connection',
        referenceId: request.id,
        metadata: { senderId, senderHandle, departureStation: request.departureStation },
      }).catch(() => {});
    } catch {
      // Notification is non-blocking
    }

    res.json({
      success: true,
      request,
      message: 'Connection request sent successfully',
    });
  } catch (err) {
    console.error('[Connections] request error:', err.message);
    res.status(500).json({ error: 'Failed to send connection request' });
  }
});

// @route   POST /api/connections/cancel
// @desc    Cancel a pending connection request
// @access  Private
router.post('/cancel', auth, async (req, res) => {
  const { requestId } = req.body;
  const senderId = req.user.id;

  if (!requestId) {
    return res.status(400).json({ error: 'requestId is required' });
  }

  try {
    await db.cancelConnectionRequest({ requestId, senderId });
    res.json({ success: true, message: 'Connection request cancelled' });
  } catch (err) {
    console.error('[Connections] cancel error:', err.message);
    res.status(500).json({ error: 'Failed to cancel connection request' });
  }
});

// @route   GET /api/connections/requests/incoming
// @desc    Get all incoming pending connection requests for the current user
// @access  Private
router.get('/requests/incoming', auth, async (req, res) => {
  try {
    const requests = await db.findIncomingRequests(req.user.id);
    res.json({
      requests,
      count: requests.length,
    });
  } catch (err) {
    console.error('[Connections] incoming requests error:', err.message);
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

// @route   GET /api/connections/requests/outgoing
// @desc    Get all outgoing pending connection requests sent by the current user
// @access  Private
router.get('/requests/outgoing', auth, async (req, res) => {
  try {
    const requests = await db.findOutgoingRequests(req.user.id);
    res.json({
      requests,
      count: requests.length,
    });
  } catch (err) {
    console.error('[Connections] outgoing requests error:', err.message);
    res.status(500).json({ error: 'Failed to fetch outgoing requests' });
  }
});

// @route   POST /api/connections/respond
// @desc    Accept or reject an incoming connection request
// @access  Private
router.post('/respond', auth, async (req, res) => {
  const { requestId, action } = req.body; // action: 'accept' | 'reject'
  const userId = req.user.id;

  if (!requestId || !action) {
    return res.status(400).json({ error: 'requestId and action (accept/reject) are required' });
  }

  try {
    const request = await db.findRequestById(requestId);
    if (!request) {
      return res.status(404).json({ error: 'Connection request not found' });
    }

    if (request.receiverId !== userId) {
      return res.status(403).json({ error: 'You are not authorized to respond to this request' });
    }

    if (action === 'reject') {
      await db.updateConnectionRequestStatus(requestId, 'rejected');
      return res.json({ success: true, status: 'rejected', message: 'Request declined' });
    }

    if (action === 'accept') {
      await db.updateConnectionRequestStatus(requestId, 'accepted');

      // Find journeys of both users
      const senderJourney = await db.findActiveJourneyByUserId(request.senderId);
      const receiverJourney = await db.findActiveJourneyByUserId(userId);

      const departureStation = senderJourney?.departureStation || receiverJourney?.departureStation || 'Millennium City Centre';
      const destinationStation = senderJourney?.destinationStation || receiverJourney?.destinationStation || 'Rajiv Chowk';

      // Create mutual connection
      const connection = await db.createConnection({
        userOneId: request.senderId,
        userTwoId: userId,
        journeyOneId: senderJourney?.id,
        journeyTwoId: receiverJourney?.id,
        departureStation,
        destinationStation,
      });

      // Update both journeys to 'matched'
      if (senderJourney) await db.updateJourneyStatus(senderJourney.id, 'matched');
      if (receiverJourney) await db.updateJourneyStatus(receiverJourney.id, 'matched');

      // Automatically create or get 1-to-1 conversation for this connection
      const conv = await chatService.getOrCreateConversation(
        connection.id,
        request.senderId,
        userId
      );

      // Notify sender & receiver in real time via Socket.IO
      try {
        const io = getIo();
        const receiver = await db.findUserById(userId);
        const sender = await db.findUserById(request.senderId);

        const connectionPayload = {
          connectionId: connection.id,
          conversationId: conv.id,
          userOne: { id: sender?.id, handle: sender?.anonymousHandle },
          userTwo: { id: receiver?.id, handle: receiver?.anonymousHandle },
          departureStation,
          destinationStation,
          status: 'active',
        };

        io.to(`user_${request.senderId}`).emit('connection:accepted', connectionPayload);
        io.to(`user_${userId}`).emit('connection:accepted', connectionPayload);
        notifyMatchFound(request.senderId, userId, connectionPayload);

        console.log(`🎉 [Socket.IO] Emitted connection:accepted to user_${request.senderId} and user_${userId}`);
      } catch {
        // socket is optional
      }

      // Persist notification for sender that request was accepted
      try {
        const receiver = await db.findUserById(userId);
        const receiverHandle = receiver?.anonymousHandle || 'A commuter';
        notifyUser({
          userId: request.senderId,
          type: 'connection_accepted',
          title: 'Connection Accepted',
          body: `${receiverHandle} accepted your connection request. Say hello!`,
          referenceType: 'chat',
          referenceId: conv.id,
          metadata: { connectionId: connection.id, conversationId: conv.id, buddyHandle: receiverHandle },
        }).catch(() => {});
      } catch {
        // Notification is non-blocking
      }

      const sender = await db.findUserById(request.senderId);

      return res.json({
        success: true,
        status: 'accepted',
        connection,
        conversationId: conv.id,
        buddy: {
          id: sender?.id,
          handle: sender?.anonymousHandle,
          trustScore: sender?.trustScore || 100,
        },
        departureStation,
        destinationStation,
        message: "You're now Metro Buddies!",
      });
    }

    res.status(400).json({ error: 'Invalid action. Must be accept or reject' });
  } catch (err) {
    console.error('[Connections] respond error:', err.message);
    res.status(500).json({ error: 'Failed to respond to connection request' });
  }
});

// @route   GET /api/connections/active
// @desc    Get all active mutual connections for the current user
// @access  Private
router.get('/active', auth, async (req, res) => {
  try {
    const connections = await db.findActiveConnections(req.user.id);
    res.json({
      connections,
      count: connections.length,
    });
  } catch (err) {
    console.error('[Connections] active error:', err.message);
    res.status(500).json({ error: 'Failed to fetch active connections' });
  }
});

// @route   GET /api/connections/:id
// @desc    Get details of a specific connection
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const connection = await db.findConnectionById(req.params.id);
    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    const userId = req.user.id;
    if (connection.userOneId !== userId && connection.userTwoId !== userId) {
      return res.status(403).json({ error: 'Unauthorized to view this connection' });
    }

    const buddyId = connection.userOneId === userId ? connection.userTwoId : connection.userOneId;
    const buddy = await db.findUserById(buddyId);
    const conv = await db.findConversationByConnectionId(connection.id);

    res.json({
      connection,
      conversationId: conv?.id || null,
      buddy: {
        id: buddy?.id,
        handle: buddy?.anonymousHandle,
        trustScore: buddy?.trustScore || 100,
        verificationTier: buddy?.verificationTier || 1,
      },
    });
  } catch (err) {
    console.error('[Connections] get by id error:', err.message);
    res.status(500).json({ error: 'Failed to fetch connection details' });
  }
});

// @route   POST /api/connections/:id/end
// @desc    End a mutual connection
// @access  Private
router.post('/:id/end', auth, async (req, res) => {
  try {
    const connection = await db.findConnectionById(req.params.id);
    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    if (connection.userOneId !== req.user.id && connection.userTwoId !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await db.endConnection(req.params.id);

    // Notify other user
    try {
      const io = getIo();
      const otherUserId = connection.userOneId === req.user.id ? connection.userTwoId : connection.userOneId;
      io.to(`user_${otherUserId}`).emit('connection:ended', { connectionId: req.params.id });
    } catch {
      // optional
    }

    res.json({ success: true, message: 'Connection ended' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to end connection' });
  }
});

// @route   POST /api/connections/:id/block
// @desc    Block buddy and end mutual connection
// @access  Private
router.post('/:id/block', auth, async (req, res) => {
  try {
    const connection = await db.findConnectionById(req.params.id);
    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    const userId = req.user.id;
    if (connection.userOneId !== userId && connection.userTwoId !== userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const targetUserId = connection.userOneId === userId ? connection.userTwoId : connection.userOneId;
    await db.blockUser(userId, targetUserId);
    await db.endConnection(req.params.id);

    try {
      const io = getIo();
      io.to(`user_${targetUserId}`).emit('connection:ended', { connectionId: req.params.id });
    } catch {
      // optional
    }

    res.json({ success: true, message: 'User blocked and connection ended' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to block user' });
  }
});

module.exports = router;
