/**
 * Metro Buddy — Closed Beta Management & Feedback Routes
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const supabase = require('../supabaseClient');
const featureFlags = require('../services/featureFlags');
const { getJwtSecret, isProduction, isTest } = require('../config/env');

// Approved Closed Beta Invitation Codes
const APPROVED_INVITE_CODES = new Set([
  'BETA2026',
  'METRO2026',
  'DELHIBETA',
  'FOUNDINGRIDER',
]);

// In-memory feedback store for resilient fallback
const memoryFeedback = [];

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
 * POST /api/beta/verify-code
 * Validates a closed beta invitation code
 */
router.post('/verify-code', (req, res) => {
  const { code } = req.body;
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ valid: false, error: 'Beta invitation code is required' });
  }

  const normalized = code.trim().toUpperCase();
  if (APPROVED_INVITE_CODES.has(normalized)) {
    return res.status(200).json({
      valid: true,
      message: 'Invitation code verified successfully. Welcome to Metro Buddy Closed Beta!',
      cohort: 'Delhi NCR Commuter Cohort 1',
    });
  }

  return res.status(400).json({
    valid: false,
    error: 'Invalid invitation code. Please check your invitation or contact support.',
  });
});

/**
 * GET /api/beta/feature-flags
 * Expose dynamic feature flags
 */
router.get('/feature-flags', (req, res) => {
  try {
    const flags = featureFlags.getFlags();
    return res.status(200).json({ success: true, flags });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve feature flags' });
  }
});

/**
 * POST /api/beta/feedback
 * Ingests user feedback & bug reports with auto-attached client diagnostics
 */
router.post('/feedback', async (req, res) => {
  try {
    const authUserId = getOptionalUserId(req);
    const {
      category = 'Bug',
      feedbackText,
      description,
      rating = 5,
      appVersion = '0.1.0-beta',
      platform = 'android',
      osVersion = 'Android 14',
      screen = 'Settings',
      metadata = {},
    } = req.body;

    const content = feedbackText || description;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ error: 'Feedback content is required' });
    }

    const feedbackEntry = {
      id: `fb_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      user_id: authUserId || req.body.userId || null,
      category: category.trim(),
      feedback_text: content.trim(),
      rating: Math.min(Math.max(Number(rating) || 5, 1), 5),
      app_version: appVersion,
      platform,
      os_version: osVersion,
      metadata: {
        screen,
        ...metadata,
      },
      created_at: new Date().toISOString(),
    };

    memoryFeedback.push(feedbackEntry);
    if (memoryFeedback.length > 500) {
      memoryFeedback.shift();
    }

    // Persist to Supabase if table exists
    try {
      if (supabase && typeof supabase.from === 'function') {
        supabase.from('beta_feedback').insert([feedbackEntry]).catch?.(() => {});
      }
    } catch (_) {}

    return res.status(200).json({
      success: true,
      message: 'Thank you for your feedback! It helps shape Metro Buddy.',
      feedbackId: feedbackEntry.id,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to record beta feedback' });
  }
});

/**
 * GET /api/beta/feedback
 * Retrieve submitted feedback items (for beta inspection / admin review)
 */
router.get('/feedback', requireAdminInProd, (req, res) => {
  return res.status(200).json({
    success: true,
    total: memoryFeedback.length,
    feedback: memoryFeedback.slice(-50).reverse(),
  });
});

module.exports = router;
