const db = require('../supabaseDb');
const { getIo } = require('../socket');
const { notifyUser } = require('./notificationService');

class ChatService {
  /**
   * Get or create a conversation for a mutual connection.
   * Ensures idempotency: exactly 1 conversation and 2 conversation_members.
   */
  async getOrCreateConversation(connectionId, userOneId, userTwoId) {
    if (!connectionId) {
      throw new Error('connectionId is required');
    }

    // Check if connection exists
    const connection = await db.findConnectionById(connectionId);
    if (!connection) {
      throw new Error('Connection not found');
    }

    const u1 = userOneId || connection.userOneId;
    const u2 = userTwoId || connection.userTwoId;

    let conv = await db.findConversationByConnectionId(connectionId);
    if (!conv) {
      conv = await db.createConversation({
        connectionId,
        status: connection.status === 'active' ? 'active' : 'ended',
      });

      // Add both members
      await db.addConversationMember({
        conversationId: conv.id,
        userId: u1,
      });
      await db.addConversationMember({
        conversationId: conv.id,
        userId: u2,
      });
    }

    return conv;
  }

  /**
   * Verify that a user is a member of the conversation.
   * Throws 403 error if not.
   */
  async verifyMembership(conversationId, userId) {
    const membership = await db.findConversationMembership(conversationId, userId);
    if (!membership) {
      const error = new Error('Access denied. You are not a member of this conversation.');
      error.status = 403;
      throw error;
    }
    return membership;
  }

  /**
   * Get details of a single conversation for a user.
   */
  async getConversation(conversationId, userId) {
    await this.verifyMembership(conversationId, userId);
    const conv = await db.findConversationById(conversationId);
    if (!conv) {
      const error = new Error('Conversation not found');
      error.status = 404;
      throw error;
    }

    const members = await db.findConversationMembers(conversationId);
    const buddyMember = members.find((m) => m.userId !== userId);
    const buddy = buddyMember ? await db.findUserById(buddyMember.userId) : null;
    const connection = await db.findConnectionById(conv.connectionId);

    return {
      ...conv,
      buddy: buddy
        ? {
            id: buddy.id,
            handle: buddy.anonymousHandle || 'Metro Buddy',
            trustScore: buddy.trustScore || 100,
            verificationTier: buddy.verificationTier || 1,
          }
        : null,
      connection: connection
        ? {
            id: connection.id,
            departureStation: connection.departureStation,
            destinationStation: connection.destinationStation,
            meetupSpot: connection.meetupSpot,
            status: connection.status,
          }
        : null,
    };
  }

  /**
   * List all conversations for a user with buddy info, last message, and unread count.
   */
  async getUserConversations(userId) {
    // Get all active connections for this user
    const connections = await db.findActiveConnections(userId);
    const results = [];

    for (const conn of connections) {
      let conv = await db.findConversationByConnectionId(conn.id);
      if (!conv) {
        conv = await this.getOrCreateConversation(conn.id, conn.userOneId, conn.userTwoId);
      }

      const buddyId = conn.buddyId || (conn.userOneId === userId ? conn.userTwoId : conn.userOneId);
      const buddy = await db.findUserById(buddyId);

      // Get latest messages to extract the last message
      const messages = await db.findChatMessages(conv.id, { limit: 1 });
      const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
      const unreadCount = await db.getUnreadCount(conv.id, userId);

      results.push({
        id: conv.id,
        conversationId: conv.id,
        connectionId: conn.id,
        status: conv.status,
        buddy: {
          id: buddy?.id || buddyId,
          handle: buddy?.anonymousHandle || 'Metro Buddy',
          avatar: conn.buddyAvatar || '🧑‍🤝‍🧑',
          trustScore: buddy?.trustScore || 100,
        },
        departureStation: conn.departureStation,
        destinationStation: conn.destinationStation,
        meetupSpot: conn.meetupSpot,
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              content: lastMsg.content,
              messageType: lastMsg.messageType,
              senderId: lastMsg.senderId,
              createdAt: lastMsg.createdAt,
            }
          : null,
        unreadCount,
        updatedAt: conv.updatedAt,
      });
    }

    // Sort by most recently active
    results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return results;
  }

  /**
   * Get paginated messages for a conversation.
   */
  async getMessages(conversationId, userId, { limit = 50, before = null } = {}) {
    await this.verifyMembership(conversationId, userId);
    return await db.findChatMessages(conversationId, { limit, before });
  }

  /**
   * Send a text message in a conversation.
   * Validates:
   * 1. Membership
   * 2. Conversation status (not ended/blocked)
   * 3. Blocking status
   */
  async sendMessage({ conversationId, senderId, content, messageType = 'text' }) {
    if (!content || !content.trim()) {
      const error = new Error('Message content is required');
      error.status = 400;
      throw error;
    }

    await this.verifyMembership(conversationId, senderId);

    const conv = await db.findConversationById(conversationId);
    if (!conv || conv.status !== 'active') {
      const error = new Error('Conversation is no longer active. Connection has ended.');
      error.status = 400;
      throw error;
    }

    // Find recipient
    const members = await db.findConversationMembers(conversationId);
    const recipient = members.find((m) => m.userId !== senderId);
    if (recipient && db.isBlocked(senderId, recipient.userId)) {
      const error = new Error('Cannot send message. Communication is blocked.');
      error.status = 403;
      throw error;
    }

    const sender = await db.findUserById(senderId);

    const message = await db.createChatMessage({
      conversationId,
      senderId,
      content: content.trim(),
      messageType,
      status: 'sent',
      createdAt: new Date().toISOString(),
    });

    message.senderHandle = sender?.anonymousHandle || 'Metro Buddy';

    // Broadcast real-time message via Socket.IO
    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('chat:new_message', message);
      if (recipient) {
        io.to(`user_${recipient.userId}`).emit('chat:new_message_notification', {
          conversationId,
          message,
          senderName: sender?.anonymousHandle || 'Metro Buddy',
        });
      }
      console.log(`💬 [ChatService] Emitted chat:new_message for conv ${conversationId}`);
    } catch {
      // Socket is optional
    }

    // Persist notification for recipient
    if (recipient) {
      try {
        const senderName = sender?.anonymousHandle || 'Metro Buddy';
        notifyUser({
          userId: recipient.userId,
          type: 'message',
          title: 'New Message',
          body: `${senderName} sent you a message.`,
          referenceType: 'chat',
          referenceId: conversationId,
          metadata: { conversationId, senderId, senderName },
        }).catch(() => {});
      } catch {
        // non-blocking
      }
    }

    return message;
  }

  /**
   * Send a media message (voice, image, video, view_once_image, view_once_video).
   */
  async sendMediaMessage({
    conversationId,
    senderId,
    messageType,
    fileBuffer,
    fileName,
    mimeType,
    fileSize,
    duration = null,
    content = null,
  }) {
    await this.verifyMembership(conversationId, senderId);

    const conv = await db.findConversationById(conversationId);
    if (!conv || conv.status !== 'active') {
      const error = new Error('Conversation is no longer active. Connection has ended.');
      error.status = 400;
      throw error;
    }

    const members = await db.findConversationMembers(conversationId);
    const recipient = members.find((m) => m.userId !== senderId);
    if (recipient && db.isBlocked(senderId, recipient.userId)) {
      const error = new Error('Cannot send message. Communication is blocked.');
      error.status = 403;
      throw error;
    }

    const messageId = 'msg_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const ext = fileName?.split('.').pop() || (messageType.includes('video') ? 'mp4' : messageType.includes('image') ? 'jpg' : 'm4a');
    const storagePath = `conversations/${conversationId}/${messageId}.${ext}`;

    const storageService = require('./storageService');
    await storageService.uploadFile(storagePath, fileBuffer, mimeType);

    const sender = await db.findUserById(senderId);

    // Default friendly label for message text preview
    let defaultContent = content;
    if (!defaultContent) {
      if (messageType === 'voice') defaultContent = `🎤 Voice Note (${duration || 0}s)`;
      else if (messageType === 'image') defaultContent = '📷 Photo';
      else if (messageType === 'video') defaultContent = '🎬 Video';
      else if (messageType === 'view_once_image') defaultContent = '🔒 View-Once Photo';
      else if (messageType === 'view_once_video') defaultContent = '🔒 View-Once Video';
    }

    const message = await db.createChatMessage({
      id: messageId,
      conversationId,
      senderId,
      messageType,
      content: defaultContent,
      mediaStoragePath: storagePath,
      fileSize: fileSize || fileBuffer.length,
      duration: duration || null,
      mimeType,
      status: 'sent',
      createdAt: new Date().toISOString(),
    });

    message.senderHandle = sender?.anonymousHandle || 'Metro Buddy';

    // Broadcast real-time message via Socket.IO
    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('chat:new_message', message);
      if (recipient) {
        io.to(`user_${recipient.userId}`).emit('chat:new_message_notification', {
          conversationId,
          message,
          senderName: sender?.anonymousHandle || 'Metro Buddy',
        });
      }
      console.log(`📎 [ChatService] Emitted media chat:new_message (${messageType}) for conv ${conversationId}`);
    } catch {
      // Socket is optional
    }

    // Persist notification for recipient
    if (recipient) {
      try {
        const senderName = sender?.anonymousHandle || 'Metro Buddy';
        const mediaLabel = messageType.includes('voice')
          ? 'a voice message'
          : messageType.includes('video')
          ? 'a video'
          : 'a photo';
        notifyUser({
          userId: recipient.userId,
          type: 'media',
          title: 'New Message',
          body: `${senderName} sent you ${mediaLabel}.`,
          referenceType: 'chat',
          referenceId: conversationId,
          metadata: { conversationId, senderId, senderName, messageType },
        }).catch(() => {});
      } catch {
        // non-blocking
      }
    }

    return message;
  }

  /**
   * Get temporary signed URL for normal media (voice, image, video).
   */
  async getMediaUrl(conversationId, messageId, userId) {
    await this.verifyMembership(conversationId, userId);

    const message = await db.findChatMessageById(messageId);
    if (!message) {
      const error = new Error('Message not found');
      error.status = 404;
      throw error;
    }

    if (message.conversationId !== conversationId) {
      const error = new Error('Message does not belong to this conversation');
      error.status = 403;
      throw error;
    }

    // Direct access to view-once media is forbidden (must use consumeViewOnceMedia)
    if (message.messageType === 'view_once_image' || message.messageType === 'view_once_video') {
      const error = new Error('View-once media must be unlocked using the consume endpoint');
      error.status = 403;
      throw error;
    }

    if (!message.mediaStoragePath) {
      const error = new Error('Message has no associated media');
      error.status = 404;
      throw error;
    }

    const storageService = require('./storageService');
    const signedUrl = await storageService.createSignedUrl(message.mediaStoragePath, 600); // 10 min

    return {
      messageId: message.id,
      signedUrl,
      messageType: message.messageType,
      mimeType: message.mimeType,
      duration: message.duration,
    };
  }

  /**
   * Consume view-once media (single-use access).
   */
  async consumeViewOnceMedia(conversationId, messageId, userId) {
    await this.verifyMembership(conversationId, userId);

    const message = await db.findChatMessageById(messageId);
    if (!message) {
      const error = new Error('Message not found');
      error.status = 404;
      throw error;
    }

    if (message.conversationId !== conversationId) {
      const error = new Error('Message does not belong to this conversation');
      error.status = 403;
      throw error;
    }

    // Only intended recipient can consume view-once media
    if (message.senderId === userId) {
      const error = new Error('The sender cannot consume their own view-once media');
      error.status = 403;
      throw error;
    }

    if (message.messageType !== 'view_once_image' && message.messageType !== 'view_once_video') {
      const error = new Error('Message is not view-once media');
      error.status = 400;
      throw error;
    }

    // Verify it has not already been consumed
    if (message.viewOnceConsumedAt) {
      const error = new Error('This view-once media has already been opened and expired');
      error.status = 410; // Gone
      throw error;
    }

    // Mark as consumed immediately in database
    await db.updateMessageViewOnceConsumed(messageId, userId);

    const storageService = require('./storageService');
    const signedUrl = await storageService.createSignedUrl(message.mediaStoragePath, 60); // 60s temporary URL

    // Broadcast consumption event via Socket.IO
    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('chat:view_once_consumed', {
        conversationId,
        messageId,
        consumedBy: userId,
        consumedAt: new Date().toISOString(),
      });
      console.log(`🔒 [ChatService] Emitted chat:view_once_consumed for msg ${messageId}`);
    } catch {
      // optional
    }

    // Schedule permanent purge of underlying binary from Supabase storage
    if (message.mediaStoragePath) {
      const purgeDelayMs = process.env.NODE_ENV === 'test' ? 100 : 90 * 1000;
      setTimeout(async () => {
        try {
          await storageService.deleteFile(message.mediaStoragePath);
          console.log(`🗑️ [ChatService] Purged consumed view-once storage file: ${message.mediaStoragePath}`);
        } catch (err) {
          console.warn(`⚠️ [ChatService] Failed to purge view-once file:`, err.message);
        }
      }, purgeDelayMs).unref?.();
    }

    return {
      messageId: message.id,
      signedUrl,
      messageType: message.messageType,
      mimeType: message.mimeType,
      expiresInSeconds: 60,
    };
  }

  /**
   * Mark all messages in a conversation as read for a user.
   */
  async markAsRead(conversationId, userId) {
    await this.verifyMembership(conversationId, userId);
    await db.updateLastReadAt(conversationId, userId);

    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('chat:read_receipt', {
        conversationId,
        userId,
        readAt: new Date().toISOString(),
      });
    } catch {
      // optional
    }

    return { success: true };
  }

  /**
   * End a conversation and connection.
   */
  async endConversation(conversationId, userId) {
    await this.verifyMembership(conversationId, userId);
    const conv = await db.findConversationById(conversationId);
    if (!conv) {
      throw new Error('Conversation not found');
    }

    await db.updateConversationStatus(conversationId, 'ended');
    if (conv.connectionId) {
      await db.endConnection(conv.connectionId);
    }

    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('conversation:ended', {
        conversationId,
        endedBy: userId,
      });
    } catch {
      // optional
    }

    return { success: true, message: 'Conversation ended' };
  }

  /**
   * Block a user in a conversation and end connection.
   */
  async blockBuddy(conversationId, userId) {
    await this.verifyMembership(conversationId, userId);
    const members = await db.findConversationMembers(conversationId);
    const buddyMember = members.find((m) => m.userId !== userId);

    if (buddyMember) {
      await db.blockUser(userId, buddyMember.userId);
    }

    await db.updateConversationStatus(conversationId, 'blocked');
    const conv = await db.findConversationById(conversationId);
    if (conv?.connectionId) {
      await db.endConnection(conv.connectionId);
    }

    try {
      const io = getIo();
      io.to(`conversation_${conversationId}`).emit('conversation:blocked', {
        conversationId,
        blockedBy: userId,
      });
    } catch {
      // optional
    }

    return { success: true, message: 'User blocked' };
  }
}

const chatService = new ChatService();
module.exports = chatService;
