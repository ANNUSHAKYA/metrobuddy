const express = require('express');
const router = express.Router();
const chatService = require('../services/chatService');
const db = require('../supabaseDb');
const auth = require('../middleware/auth');
const { messageRateLimiter, mediaRateLimiter } = require('../middleware/rateLimiter');

// @route   POST /api/chat/conversation
// @desc    Get or create a conversation for a connection
// @access  Private
router.post('/conversation', auth, async (req, res) => {
  const { connectionId } = req.body;
  if (!connectionId) {
    return res.status(400).json({ error: 'connectionId is required' });
  }

  try {
    const conv = await chatService.getOrCreateConversation(connectionId, req.user.id);
    const details = await chatService.getConversation(conv.id, req.user.id);
    res.json(details);
  } catch (err) {
    console.error('[Chat Route] create conversation error:', err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/chat/conversations
// @desc    Get all conversations for the current user (with last message & unread count)
// @access  Private
router.get('/conversations', auth, async (req, res) => {
  try {
    const conversations = await chatService.getUserConversations(req.user.id);
    res.json({ conversations, count: conversations.length });
  } catch (err) {
    console.error('[Chat Route] get conversations error:', err.message);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

// @route   GET /api/chat/conversation/:conversationId
// @desc    Get specific conversation details
// @access  Private
router.get('/conversation/:conversationId', auth, async (req, res) => {
  try {
    const conv = await chatService.getConversation(req.params.conversationId, req.user.id);
    res.json(conv);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/chat/conversation/:conversationId/messages
// @desc    Get paginated messages for a conversation
// @access  Private
router.get('/conversation/:conversationId/messages', auth, async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  const before = req.query.before || null;

  try {
    const messages = await chatService.getMessages(req.params.conversationId, req.user.id, { limit, before });
    res.json({ messages, count: messages.length });
  } catch (err) {
    console.error('[Chat Route] get messages error:', err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/chat/conversation/:conversationId/messages
// @desc    Send a text message in a conversation
// @access  Private
router.post('/conversation/:conversationId/messages', auth, messageRateLimiter, async (req, res) => {
  const { content, messageType } = req.body;

  if (!content || typeof content !== 'string' || content.trim().length === 0) {
    return res.status(400).json({ error: 'Message content cannot be empty' });
  }

  if (content.length > 2000) {
    return res.status(400).json({ error: 'Message content exceeds maximum length (2000 characters)' });
  }

  try {
    const message = await chatService.sendMessage({
      conversationId: req.params.conversationId,
      senderId: req.user.id,
      content: content.trim(),
      messageType: messageType || 'text',
    });
    res.json(message);
  } catch (err) {
    console.error('[Chat Route] send message error:', err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
});

const multer = require('multer');

// Configure multer for memory storage with 50MB limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 52428800, // 50 MB limit
  },
});

// @route   POST /api/chat/conversation/:conversationId/media
// @desc    Upload media (voice, image, video, view_once_image, view_once_video)
// @access  Private
router.post('/conversation/:conversationId/media', auth, mediaRateLimiter, upload.single('media'), async (req, res) => {
  const { conversationId } = req.params;
  const { messageType, duration, content } = req.body;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: 'No media file provided' });
  }

  const validTypes = ['voice', 'image', 'video', 'view_once_image', 'view_once_video'];
  if (!messageType || !validTypes.includes(messageType)) {
    return res.status(400).json({ error: `Invalid messageType. Must be one of: ${validTypes.join(', ')}` });
  }

  // Strict MIME type validation
  const mime = file.mimetype.toLowerCase();
  if (messageType === 'voice' && !mime.startsWith('audio/')) {
    return res.status(400).json({ error: 'Only audio files are allowed for voice messages' });
  }
  if ((messageType === 'image' || messageType === 'view_once_image') && !mime.startsWith('image/')) {
    return res.status(400).json({ error: 'Only image files are allowed for photo messages' });
  }
  if ((messageType === 'video' || messageType === 'view_once_video') && !mime.startsWith('video/')) {
    return res.status(400).json({ error: 'Only video files are allowed for video messages' });
  }

  // Size limit validation
  if ((messageType === 'voice' || messageType === 'image' || messageType === 'view_once_image') && file.size > 10 * 1024 * 1024) {
    return res.status(400).json({ error: 'File size exceeds 10MB limit' });
  }

  try {
    const message = await chatService.sendMediaMessage({
      conversationId,
      senderId: req.user.id,
      messageType,
      fileBuffer: file.buffer,
      fileName: file.originalname || 'upload.bin',
      mimeType: file.mimetype,
      fileSize: file.size,
      duration: duration ? parseInt(duration, 10) : null,
      content,
    });

    res.json(message);
  } catch (err) {
    console.error('[Chat Route] upload media error:', err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/chat/conversation/:conversationId/media/:messageId/url
// @desc    Get temporary signed URL for normal media (voice, image, video)
// @access  Private
router.get('/conversation/:conversationId/media/:messageId/url', auth, async (req, res) => {
  const { conversationId, messageId } = req.params;
  try {
    const data = await chatService.getMediaUrl(conversationId, messageId, req.user.id);
    res.json(data);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/chat/conversation/:conversationId/media/:messageId/consume
// @desc    Consume view-once media and get 60s single-use temporary URL
// @access  Private
router.post('/conversation/:conversationId/media/:messageId/consume', auth, async (req, res) => {
  const { conversationId, messageId } = req.params;
  try {
    const data = await chatService.consumeViewOnceMedia(conversationId, messageId, req.user.id);
    res.json(data);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/chat/conversation/:conversationId/read
// @desc    Mark all messages in a conversation as read
// @access  Private
router.post('/conversation/:conversationId/read', auth, async (req, res) => {
  try {
    const result = await chatService.markAsRead(req.params.conversationId, req.user.id);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/chat/conversation/:conversationId/end
// @desc    End conversation & connection
// @access  Private
router.post('/conversation/:conversationId/end', auth, async (req, res) => {
  try {
    const result = await chatService.endConversation(req.params.conversationId, req.user.id);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/chat/conversation/:conversationId/block
// @desc    Block buddy in conversation & end connection
// @access  Private
router.post('/conversation/:conversationId/block', auth, async (req, res) => {
  try {
    const result = await chatService.blockBuddy(req.params.conversationId, req.user.id);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── BACKWARDS COMPATIBILITY ROUTES (matchId based) ───────────
router.get('/:matchId/messages', auth, async (req, res) => {
  const { matchId } = req.params;
  try {
    // If matchId corresponds to a connection, get or create conversation
    const conv = await chatService.getOrCreateConversation(matchId, req.user.id);
    const messages = await chatService.getMessages(conv.id, req.user.id, { limit: 50 });
    res.json(messages);
  } catch {
    res.json([]);
  }
});

router.post('/:matchId/messages', auth, async (req, res) => {
  const { matchId } = req.params;
  const { content, type } = req.body;
  try {
    const conv = await chatService.getOrCreateConversation(matchId, req.user.id);
    const message = await chatService.sendMessage({
      conversationId: conv.id,
      senderId: req.user.id,
      content: content || 'Hello!',
      messageType: type || 'text',
    });
    res.json(message);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
