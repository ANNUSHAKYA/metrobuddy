import client from '../api/client';
import { getSocket } from '../api/socketClient';

class ChatService {
  /**
   * Get or create a conversation for a mutual connection.
   */
  async getOrCreateConversation(connectionId) {
    const res = await client.post('/chat/conversation', { connectionId });
    return res.data;
  }

  /**
   * List all conversations with latest message previews & unread counts.
   */
  async getConversations() {
    try {
      const res = await client.get('/chat/conversations');
      return res.data.conversations || [];
    } catch (err) {
      console.warn('⚠️ [ChatService] Failed to load conversations:', err.message);
      return [];
    }
  }

  /**
   * Get details of a single conversation.
   */
  async getConversation(conversationId) {
    const res = await client.get(`/chat/conversation/${conversationId}`);
    return res.data;
  }

  /**
   * Get paginated messages for a conversation (default latest 50).
   */
  async getMessages(conversationId, { limit = 50, before = null } = {}) {
    const params = { limit };
    if (before) params.before = before;

    const res = await client.get(`/chat/conversation/${conversationId}/messages`, { params });
    return res.data.messages || [];
  }

  /**
   * Send a text message in a conversation.
   */
  async sendMessage(conversationId, content) {
    if (!content || !content.trim()) return null;

    const res = await client.post(`/chat/conversation/${conversationId}/messages`, {
      content: content.trim(),
      messageType: 'text',
    });
    return res.data;
  }

  /**
   * Send a media message (voice, image, video, view_once_image, view_once_video).
   */
  async sendMediaMessage(conversationId, { fileUri, fileName, mimeType, messageType, duration = null, content = null }) {
    if (!fileUri || !conversationId) return null;

    const formData = new FormData();
    formData.append('media', {
      uri: fileUri,
      name: fileName || `media_${Date.now()}`,
      type: mimeType || 'application/octet-stream',
    });
    formData.append('messageType', messageType);
    if (duration) formData.append('duration', String(duration));
    if (content) formData.append('content', content);

    const res = await client.post(`/chat/conversation/${conversationId}/media`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return res.data;
  }

  /**
   * Get temporary signed URL for normal media.
   */
  async getMediaUrl(conversationId, messageId) {
    if (!this._mediaUrlCache) this._mediaUrlCache = new Map();

    const cacheKey = `${conversationId}_${messageId}`;
    const cached = this._mediaUrlCache.get(cacheKey);
    // Cache valid for 8 minutes
    if (cached && Date.now() - cached.timestamp < 8 * 60 * 1000) {
      return cached.signedUrl;
    }

    try {
      const res = await client.get(`/chat/conversation/${conversationId}/media/${messageId}/url`);
      const signedUrl = res.data.signedUrl;
      this._mediaUrlCache.set(cacheKey, { signedUrl, timestamp: Date.now() });
      return signedUrl;
    } catch (err) {
      console.warn('⚠️ [ChatService] Failed to get media URL:', err.message);
      return null;
    }
  }

  /**
   * Consume view-once media (single-use unlock).
   */
  async consumeViewOnceMedia(conversationId, messageId) {
    const res = await client.post(`/chat/conversation/${conversationId}/media/${messageId}/consume`);
    return res.data;
  }

  /**
   * Mark all messages in a conversation as read.
   */
  async markAsRead(conversationId) {
    try {
      const res = await client.post(`/chat/conversation/${conversationId}/read`);
      return res.data;
    } catch {
      return { success: false };
    }
  }

  /**
   * End a conversation and connection.
   */
  async endConversation(conversationId) {
    const res = await client.post(`/chat/conversation/${conversationId}/end`);
    return res.data;
  }

  /**
   * Block a buddy in a conversation and end connection.
   */
  async blockBuddy(conversationId) {
    const res = await client.post(`/chat/conversation/${conversationId}/block`);
    return res.data;
  }

  // ─── Socket.IO Real-Time Subscriptions ─────────────────────────

  joinConversation(conversationId) {
    const socket = getSocket();
    if (socket && conversationId) {
      socket.emit('chat:join_conversation', { conversationId });
    }
  }

  leaveConversation(conversationId) {
    const socket = getSocket();
    if (socket && conversationId) {
      socket.emit('chat:leave_conversation', { conversationId });
    }
  }

  sendTyping(conversationId, isTyping, handle) {
    const socket = getSocket();
    if (socket && conversationId) {
      socket.emit('chat:typing', {
        conversationId,
        isTyping: !!isTyping,
        handle: handle || 'Metro Buddy',
      });
    }
  }

  subscribeToMessages(conversationId, onMessage) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleNewMessage = (msg) => {
      if (msg.conversationId === conversationId || msg.matchId === conversationId) {
        onMessage(msg);
      }
    };

    socket.on('chat:new_message', handleNewMessage);
    socket.on('chat:message', handleNewMessage);

    return () => {
      socket.off('chat:new_message', handleNewMessage);
      socket.off('chat:message', handleNewMessage);
    };
  }

  subscribeToTyping(conversationId, onTyping) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleTyping = (data) => {
      if (data.conversationId === conversationId) {
        onTyping(data);
      }
    };

    const handleStopTyping = (data) => {
      if (data.conversationId === conversationId) {
        onTyping({ ...data, isTyping: false });
      }
    };

    socket.on('chat:typing', handleTyping);
    socket.on('chat:stop_typing', handleStopTyping);

    return () => {
      socket.off('chat:typing', handleTyping);
      socket.off('chat:stop_typing', handleStopTyping);
    };
  }

  subscribeToReadReceipts(conversationId, onRead) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleRead = (data) => {
      if (data.conversationId === conversationId) {
        onRead(data);
      }
    };

    socket.on('chat:read_receipt', handleRead);
    return () => {
      socket.off('chat:read_receipt', handleRead);
    };
  }

  subscribeToViewOnceConsumed(conversationId, onConsumed) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleConsumed = (data) => {
      if (data.conversationId === conversationId) {
        onConsumed(data);
      }
    };

    socket.on('chat:view_once_consumed', handleConsumed);
    return () => {
      socket.off('chat:view_once_consumed', handleConsumed);
    };
  }

  subscribeToConversationEnded(conversationId, onEnded) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleEnded = (data) => {
      if (data.conversationId === conversationId) {
        onEnded(data);
      }
    };

    socket.on('conversation:ended', handleEnded);
    socket.on('connection:ended', handleEnded);

    return () => {
      socket.off('conversation:ended', handleEnded);
      socket.off('connection:ended', handleEnded);
    };
  }
}

export const chatService = new ChatService();
export default chatService;
