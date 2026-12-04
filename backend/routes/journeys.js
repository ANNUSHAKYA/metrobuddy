const express = require('express');
const router = express.Router();
const db = require('../supabaseDb');
const auth = require('../middleware/auth');
const { notifyMatchFound, notifyJourneyEnded } = require('../socket');
const { notifyUser } = require('../services/notificationService');
const { logTelemetry } = require('../services/matchTelemetry');

// @route   POST /api/journeys
// @desc    Create a new journey in Supabase with status 'searching'
// @access  Private
router.post('/', auth, async (req, res) => {
  const {
    departureStation,
    destinationStation,
    departureTime,
    departureTimeWindow,
    currentLocationLabel,
    currentLocationLatitude,
    currentLocationLongitude,
    date,
  } = req.body;

  if (!departureStation || !destinationStation) {
    return res.status(400).json({ error: 'Departure and destination stations are required' });
  }

  try {
    const effectiveTime = departureTime || date || new Date().toISOString();
    const windowStart = departureTimeWindow?.start || effectiveTime;
    const windowEnd = departureTimeWindow?.end || new Date(new Date(windowStart).getTime() + 30 * 60000).toISOString();

    const newJourney = {
      id: 'jrn_' + Date.now(),
      userId: req.user.id,
      departureStation,
      destinationStation,
      departureTime: effectiveTime,
      departureTimeWindow: { start: windowStart, end: windowEnd },
      currentLocationLabel: currentLocationLabel || null,
      currentLocationLatitude: currentLocationLatitude || null,
      currentLocationLongitude: currentLocationLongitude || null,
      date: effectiveTime,
      status: 'searching',
      createdAt: new Date().toISOString(),
    };

    await db.createJourney(newJourney);
    console.log(`🚆 [JOURNEY] Created journey ${newJourney.id} for user ${req.user.id}: ${departureStation} -> ${destinationStation}`);

    // Check for compatible matches and notify user
    try {
      const matches = await db.findCompatibleJourneys({
        userId: req.user.id,
        departureStation,
        destinationStation,
        departureTime: effectiveTime,
        journeyId: newJourney.id,
      });

      if (matches && matches.length > 0) {
        notifyUser({
          userId: req.user.id,
          type: 'match',
          title: 'Potential Metro Buddy Found',
          body: `We found ${matches.length} commuter${matches.length > 1 ? 's' : ''} traveling on your route.`,
          referenceType: 'match',
          referenceId: newJourney.id,
          metadata: { count: matches.length, departureStation, destinationStation },
        }).catch(() => {});
      }
    } catch {
      // Notification is non-blocking
    }

    res.json({ journey: newJourney, success: true });
  } catch (err) {
    console.error('[Journeys] Create error:', err.message);
    res.status(500).json({ error: 'Server Error creating journey' });
  }
});

// @route   GET /api/journeys/my-active
// @desc    Get user's current searching or active journey
// @access  Private
router.get('/my-active', auth, async (req, res) => {
  try {
    const journey = await db.findActiveJourneyByUserId(req.user.id);
    res.json({ journey });
  } catch (err) {
    console.error('[Journeys] my-active error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// @route   GET /api/journeys/matches
// @desc    Find real compatible journeys in Supabase matching user's route & time
// @access  Private
router.get('/matches', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const activeJourney = await db.findActiveJourneyByUserId(userId);

    const departureStation = req.query.departureStation || activeJourney?.departureStation;
    const destinationStation = req.query.destinationStation || activeJourney?.destinationStation;
    const departureTime = req.query.departureTime || activeJourney?.departureTime;

    const timeWindowMinutes = req.query.timeWindowMinutes ? parseInt(req.query.timeWindowMinutes, 10) : 30;
    const sortBy = req.query.sortBy || 'best_match';
    const sameDestinationOnly = req.query.sameDestinationOnly === 'true';
    const verifiedOnly = req.query.verifiedOnly === 'true';

    if (!departureStation || !destinationStation) {
      return res.json({
        matches: [],
        count: 0,
        suggestions: { alternativeTimes: [], nearbyStations: [], canExpandTime: true },
        message: 'No active route to match',
      });
    }

    const matches = await db.findCompatibleJourneys({
      userId,
      departureStation,
      destinationStation,
      departureTime,
      journeyId: activeJourney?.id,
      timeWindowMinutes,
      sortBy,
      sameDestinationOnly,
      verifiedOnly,
    });

    try {
      logTelemetry('matches_queried', {
        userId,
        departureStation,
        destinationStation,
        matchCount: matches.length,
        timeWindowMinutes,
        sortBy,
        sameDestinationOnly,
        verifiedOnly,
      });
    } catch {
      // Telemetry is non-blocking
    }

    res.json({
      matches,
      count: matches.length,
      suggestions: matches.suggestions || { alternativeTimes: [], nearbyStations: [], canExpandTime: true },
      route: { departureStation, destinationStation },
      searchParams: {
        timeWindowMinutes,
        sortBy,
        sameDestinationOnly,
        verifiedOnly,
      },
    });
  } catch (err) {
    console.error('[Journeys] matches error:', err.message);
    res.status(500).json({ error: 'Server error fetching matches' });
  }
});

// @route   GET /api/journeys/active-match
// @desc    Get the current active match/connection for the logged-in user
// @access  Private
router.get('/active-match', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const connections = await db.findActiveConnections(userId);

    if (connections && connections.length > 0) {
      const conn = connections[0];
      return res.json({
        match: {
          id: conn.id,
          departureStation: conn.departureStation,
          destinationStation: conn.destinationStation,
          meetupSpot: conn.meetupSpot,
          buddyHandle: conn.buddyHandle,
          status: conn.status,
        },
      });
    }

    res.json({ match: null });
  } catch (err) {
    console.error('[Journeys] active-match error:', err.message);
    res.status(500).json({ error: 'Server Error' });
  }
});

// @route   POST /api/journeys/cancel
// @desc    Cancel journey / search
// @access  Private
router.post('/cancel', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    await db.cancelUserJourneys(userId);
    res.json({ message: 'Journey cancelled successfully', success: true });
  } catch (err) {
    console.error('[Journeys] cancel error:', err.message);
    res.status(500).json({ error: 'Server Error' });
  }
});

module.exports = router;
