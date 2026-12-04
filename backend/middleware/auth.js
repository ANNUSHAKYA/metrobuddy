/**
 * Metro Buddy — Unified JWT Authentication Middleware
 * Enforces cryptographic token verification for all private API routes.
 */

const jwt = require('jsonwebtoken');
const { getJwtSecret, isTest } = require('../config/env');

function auth(req, res, next) {
  const token =
    req.header('x-auth-token') ||
    req.header('authorization')?.replace(/^Bearer\s+/i, '');

  if (!token) {
    // In test environment only: allow x-user-id fallback for mock test suites
    if (isTest() && req.headers['x-user-id']) {
      const mockId = req.headers['x-user-id'].trim();
      req.user = { id: mockId };
      req.userId = mockId;
      return next();
    }
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded || !decoded.user || !decoded.user.id) {
      return res.status(401).json({ error: 'Token is not valid' });
    }
    req.user = decoded.user;
    req.userId = decoded.user.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token is not valid' });
  }
}

module.exports = auth;
