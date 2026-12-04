/**
 * Rate Limiter Middleware for Metro Buddy
 *
 * Provides granular rate limiters for:
 * 1. OTP send endpoints (per-identifier cooldown + window & per-IP)
 * 2. OTP verify endpoints (brute-force protection per-identifier & per-IP)
 * 3. Chat messages (per-user)
 * 4. Media uploads (per-user)
 * 5. Calls (per-user)
 * 6. Reports (per-user)
 */

const { isProduction, isTest } = require('../config/env');

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PER_PHONE = 3;
const MAX_PER_IP = 10;

const VERIFY_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_VERIFY_PER_IDENTIFIER = 10;
const MAX_VERIFY_PER_IP = 25;

// ─── In-Memory Rate Store ─────────────────────────────────────
// { key: { count, windowStart, windowMs } }
const store = new Map();

// Clean expired windows periodically
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now - entry.windowStart > entry.windowMs) {
      store.delete(key);
    }
  }
}, 2 * 60 * 1000);
if (cleanupInterval.unref) cleanupInterval.unref();

function checkLimit(key, max, windowMs = WINDOW_MS) {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now - entry.windowStart > windowMs) {
    store.set(key, { count: 1, windowStart: now, windowMs });
    return { allowed: true, remaining: max - 1, retryAfterSec: 0 };
  }

  if (entry.count >= max) {
    const retryAfterSec = Math.ceil((entry.windowStart + windowMs - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.count += 1;
  return { allowed: true, remaining: max - entry.count, retryAfterSec: 0 };
}

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function shouldSkipLocalIp(ip) {
  if (isProduction()) return false;
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'unknown';
}

/**
 * Generic factory for user-keyed rate limiters
 */
function createUserRateLimiter({ keyPrefix, maxRequests, windowMs, errorMessage }) {
  return (req, res, next) => {
    // Only allow bypassing rate limits inside automated test suites
    if (isTest() && req.headers['x-bypass-rate-limit'] === 'true') {
      return next();
    }
    const userId = req.user?.id || req.userId || getClientIp(req);
    const key = `${keyPrefix}:${userId}`;
    const result = checkLimit(key, maxRequests, windowMs);

    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfterSec);
      return res.status(429).json({
        error: errorMessage || 'Too many requests. Please try again later.',
        retryAfterSeconds: result.retryAfterSec,
      });
    }

    res.setHeader(`X-RateLimit-${keyPrefix}-Remaining`, result.remaining);
    next();
  };
}

// ─── Middleware: Rate limit OTP sends by identifier (phone OR email) ────
function otpPhoneRateLimiter(req, res, next) {
  const identifier = req.body?.phone || req.body?.email;
  if (!identifier || typeof identifier !== 'string') return next();

  const key = `otp_identifier:${identifier.trim().toLowerCase()}`;
  const result = checkLimit(key, MAX_PER_PHONE, WINDOW_MS);

  if (!result.allowed) {
    res.setHeader('Retry-After', result.retryAfterSec);
    return res.status(429).json({
      error: 'Too many verification code requests. Please try again later.',
      retryAfterSeconds: result.retryAfterSec,
    });
  }

  res.setHeader('X-RateLimit-Remaining', result.remaining);
  next();
}

// ─── Middleware: Rate limit OTP sends by IP address ─────────────────────
function otpIpRateLimiter(req, res, next) {
  const ip = getClientIp(req);
  if (shouldSkipLocalIp(ip)) {
    return next();
  }
  const key = `otp_ip:${ip}`;
  const result = checkLimit(key, MAX_PER_IP, WINDOW_MS);

  if (!result.allowed) {
    res.setHeader('Retry-After', result.retryAfterSec);
    return res.status(429).json({
      error: 'Too many requests from this IP address. Please try again later.',
      retryAfterSeconds: result.retryAfterSec,
    });
  }

  res.setHeader('X-RateLimit-Remaining-IP', result.remaining);
  next();
}

// ─── Combined OTP send middleware ────────────────────────────────────────
function otpRateLimiter(req, res, next) {
  otpIpRateLimiter(req, res, (err) => {
    if (err) return next(err);
    otpPhoneRateLimiter(req, res, next);
  });
}

// ─── Middleware: Brute-force rate limiter for OTP verification ───────────
function otpVerifyRateLimiter(req, res, next) {
  const ip = getClientIp(req);
  if (!shouldSkipLocalIp(ip)) {
    const ipResult = checkLimit(`otp_verify_ip:${ip}`, MAX_VERIFY_PER_IP, VERIFY_WINDOW_MS);
    if (!ipResult.allowed) {
      res.setHeader('Retry-After', ipResult.retryAfterSec);
      return res.status(429).json({
        error: 'Too many verification attempts from this network. Please wait and try again.',
        retryAfterSeconds: ipResult.retryAfterSec,
      });
    }
  }

  const rawId = req.body?.identifier || req.body?.email || req.body?.phone;
  if (rawId && typeof rawId === 'string') {
    const idResult = checkLimit(
      `otp_verify_id:${rawId.trim().toLowerCase()}`,
      MAX_VERIFY_PER_IDENTIFIER,
      VERIFY_WINDOW_MS
    );
    if (!idResult.allowed) {
      res.setHeader('Retry-After', idResult.retryAfterSec);
      return res.status(429).json({
        error: 'Too many verification attempts. Please request a new code later.',
        retryAfterSeconds: idResult.retryAfterSec,
      });
    }
  }

  next();
}

// ─── Specialized Rate Limiters ────────────────────────────────
const messageRateLimiter = createUserRateLimiter({
  keyPrefix: 'messages',
  maxRequests: 60,
  windowMs: 60 * 1000, // 60 messages per minute
  errorMessage: 'Message limit reached. Please wait a moment before sending more messages.',
});

const mediaRateLimiter = createUserRateLimiter({
  keyPrefix: 'media',
  maxRequests: 20,
  windowMs: 10 * 60 * 1000, // 20 uploads per 10 minutes
  errorMessage: 'Media upload limit reached. Please wait before uploading more files.',
});

const callRateLimiter = createUserRateLimiter({
  keyPrefix: 'calls',
  maxRequests: 15,
  windowMs: 10 * 60 * 1000, // 15 calls per 10 minutes
  errorMessage: 'Call rate limit reached. Please wait before placing another call.',
});

const reportRateLimiter = createUserRateLimiter({
  keyPrefix: 'reports',
  maxRequests: 5,
  windowMs: 60 * 60 * 1000, // 5 reports per hour
  errorMessage: 'Report submission limit reached. Please wait before submitting another report.',
});

module.exports = {
  otpRateLimiter,
  otpVerifyRateLimiter,
  otpPhoneRateLimiter,
  otpIpRateLimiter,
  createUserRateLimiter,
  messageRateLimiter,
  mediaRateLimiter,
  callRateLimiter,
  reportRateLimiter,
};
