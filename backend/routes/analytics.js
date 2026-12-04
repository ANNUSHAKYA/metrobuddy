/**
 * Metro Buddy — Analytics & Metrics Routes
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const analyticsService = require('../services/analyticsService');
const { errorMonitoringService } = require('../services/errorMonitoringService');
const { getJwtSecret, isProduction, isTest } = require('../config/env');

/**
 * Helper to optionally extract user ID from auth token without throwing 401
 */
function getOptionalUserId(req) {
  const token = req.header('x-auth-token') || req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      const decoded = jwt.verify(token, getJwtSecret());
      if (decoded?.user?.id) return decoded.user.id;
    } catch (_) {}
  }
  if (isTest() && req.headers['x-user-id']) {
    return req.headers['x-user-id'];
  }
  return null;
}

function requireAdminInProd(req, res, next) {
  if (!isProduction()) return next();
  const adminKey = process.env.ADMIN_API_KEY;
  if (adminKey && req.header('x-admin-key') === adminKey) {
    return next();
  }
  if (getOptionalUserId(req) && !adminKey) {
    return next();
  }
  return res.status(403).json({ error: 'Admin access required' });
}

/**
 * POST /api/analytics/events
 * Ingest single or batch analytics events
 */
router.post('/events', async (req, res) => {
  try {
    const authUserId = getOptionalUserId(req);
    const { event, events, eventType, properties, platform, sessionId } = req.body;

    if (Array.isArray(events)) {
      const sanitizedEvents = events.map((e) => ({
        ...e,
        userId: e.userId || authUserId,
      }));
      const results = await analyticsService.trackBatch(sanitizedEvents);
      return res.status(200).json({ success: true, count: results.length });
    }

    const targetEvent = event || {
      eventType,
      userId: req.body.userId || authUserId,
      sessionId,
      platform,
      properties,
    };

    if (!targetEvent.eventType) {
      return res.status(400).json({ error: 'Missing required field: eventType' });
    }

    if (!targetEvent.userId && authUserId) {
      targetEvent.userId = authUserId;
    }

    const recorded = await analyticsService.trackEvent(targetEvent);
    return res.status(200).json({ success: true, event: recorded });
  } catch (err) {
    // Fail-safe: Analytics failures must NEVER break client flow
    return res.status(200).json({ success: false, error: 'Analytics failure handled gracefully' });
  }
});

/**
 * GET /api/analytics/metrics
 * Returns funnel conversion, match quality, and product health metrics
 */
router.get('/metrics', requireAdminInProd, (req, res) => {
  try {
    const metrics = analyticsService.getAllMetrics();
    return res.status(200).json({ success: true, metrics });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute metrics' });
  }
});

/**
 * POST /api/analytics/errors
 * Ingest client or service reported errors
 */
router.post('/errors', (req, res) => {
  try {
    const { category, error, message, metadata } = req.body;
    const authUserId = getOptionalUserId(req);

    const logged = errorMonitoringService.captureError(
      category || 'UNKNOWN_ERROR',
      error || message || 'Client error reported',
      {
        ...(metadata || {}),
        userId: authUserId || metadata?.userId,
      }
    );

    return res.status(200).json({ success: true, errorId: logged.id });
  } catch (err) {
    return res.status(200).json({ success: false });
  }
});

/**
 * GET /api/analytics/errors
 * Returns aggregated error counts by category & recent error traces
 */
router.get('/errors', requireAdminInProd, (req, res) => {
  try {
    const summary = errorMonitoringService.getErrorSummary();
    return res.status(200).json({ success: true, ...summary });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve error summary' });
  }
});

module.exports = router;
