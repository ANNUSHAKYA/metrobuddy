const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const journeyModeService = require('../services/journeyModeService');

// @route   POST /api/journey-mode/session
// @desc    Get or create a journey session for a connection
// @access  Private
router.post('/session', auth, async (req, res) => {
  const { connectionId } = req.body;
  try {
    const session = await journeyModeService.createSession(connectionId, req.user.id);
    res.json(session);
  } catch (err) {
    console.error('[JourneyMode] create session error:', err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/journey-mode/session/:id
// @desc    Get details of a specific journey session
// @access  Private
router.get('/session/:id', auth, async (req, res) => {
  try {
    const session = await journeyModeService.getSession(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/journey-mode/connection/:connectionId
// @desc    Get session for a connection
// @access  Private
router.get('/connection/:connectionId', auth, async (req, res) => {
  try {
    const session = await journeyModeService.getSessionForConnection(req.params.connectionId, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   GET /api/journey-mode/active
// @desc    Get all active journey sessions for logged-in user
// @access  Private
router.get('/active', auth, async (req, res) => {
  try {
    const sessions = await journeyModeService.getActiveSessionsForUser(req.user.id);
    res.json({ sessions, count: sessions.length });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/meeting-point
// @desc    Set meeting point
// @access  Private
router.post('/session/:id/meeting-point', auth, async (req, res) => {
  const { meetingPoint } = req.body;
  if (!meetingPoint || !meetingPoint.trim()) {
    return res.status(400).json({ error: 'meetingPoint is required' });
  }

  try {
    const session = await journeyModeService.setMeetingPoint(req.params.id, req.user.id, meetingPoint.trim());
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/confirm-meeting-point
// @desc    Confirm meeting point
// @access  Private
router.post('/session/:id/confirm-meeting-point', auth, async (req, res) => {
  try {
    const session = await journeyModeService.confirmMeetingPoint(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/meeting-time
// @desc    Set meeting time
// @access  Private
router.post('/session/:id/meeting-time', auth, async (req, res) => {
  const { meetingTime } = req.body;
  if (!meetingTime) {
    return res.status(400).json({ error: 'meetingTime is required' });
  }

  try {
    const session = await journeyModeService.setMeetingTime(req.params.id, req.user.id, meetingTime);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/confirm-meeting-time
// @desc    Confirm meeting time
// @access  Private
router.post('/session/:id/confirm-meeting-time', auth, async (req, res) => {
  try {
    const session = await journeyModeService.confirmMeetingTime(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/at-station
// @desc    Mark "I'm at the station"
// @access  Private
router.post('/session/:id/at-station', auth, async (req, res) => {
  try {
    const session = await journeyModeService.markAtStation(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/ready
// @desc    Mark ready to start journey
// @access  Private
router.post('/session/:id/ready', auth, async (req, res) => {
  try {
    const session = await journeyModeService.markReady(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/start
// @desc    Start journey
// @access  Private
router.post('/session/:id/start', auth, async (req, res) => {
  try {
    const session = await journeyModeService.startJourney(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/status
// @desc    Update participant status during journey
// @access  Private
router.post('/session/:id/status', auth, async (req, res) => {
  const { status } = req.body;
  if (!status) {
    return res.status(400).json({ error: 'status is required' });
  }

  try {
    const session = await journeyModeService.updateParticipantStatus(req.params.id, req.user.id, status);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/complete
// @desc    Complete journey
// @access  Private
router.post('/session/:id/complete', auth, async (req, res) => {
  try {
    const session = await journeyModeService.completeJourney(req.params.id, req.user.id);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// @route   POST /api/journey-mode/session/:id/cancel
// @desc    Cancel journey
// @access  Private
router.post('/session/:id/cancel', auth, async (req, res) => {
  const { reason } = req.body;
  try {
    const session = await journeyModeService.cancelJourney(req.params.id, req.user.id, reason);
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
