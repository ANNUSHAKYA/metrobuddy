const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');

const db = require('../supabaseDb');
const { getOtpProvider } = require('../services/otp');
const { getEmailProvider } = require('../services/email');
const { otpRateLimiter, otpVerifyRateLimiter } = require('../middleware/rateLimiter');
const { getJwtSecret, isProduction, isTest } = require('../config/env');

// ─── Validators & Cooldown ────────────────────────────────────
const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_CODE_REGEX = /^\d{6}$/;
const RESEND_COOLDOWN_MS = Math.max(
  0,
  (parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '45', 10) || 45) * 1000
);

// Per-identifier resend cooldown tracker: { "channel:identifier": lastSentTimestampMs }
const resendCooldowns = new Map();
const cooldownCleanup = setInterval(() => {
  const cutoff = Date.now() - RESEND_COOLDOWN_MS * 2;
  for (const [k, ts] of resendCooldowns) {
    if (ts < cutoff) resendCooldowns.delete(k);
  }
}, 5 * 60 * 1000);
if (cooldownCleanup.unref) cooldownCleanup.unref();

/**
 * Determine the channel ('phone' or 'email') and validate the identifier.
 * Returns { valid, channel, identifier, error }
 */
function resolveIdentifier(body) {
  const { phone, email } = body || {};

  if (phone && email) {
    return { valid: false, error: 'Provide either phone or email, not both' };
  }

  if (phone) {
    const normalizedPhone = String(phone).trim();
    if (!E164_REGEX.test(normalizedPhone)) {
      return { valid: false, error: 'Phone must be in E.164 format (e.g. +919876543210)' };
    }
    return { valid: true, channel: 'phone', identifier: normalizedPhone };
  }

  if (email) {
    const normalized = String(email).toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalized)) {
      return { valid: false, error: 'Please enter a valid email address' };
    }
    return { valid: true, channel: 'email', identifier: normalized };
  }

  return { valid: false, error: 'Either phone or email is required' };
}

function extractToken(req) {
  return (
    req.header('x-auth-token') ||
    req.header('authorization')?.replace(/^Bearer\s+/i, '') ||
    req.body?.token ||
    req.query?.token
  );
}

// ─── @route   POST /api/auth/send-otp ─────────────────────────
// Rate limited: 3 per identifier/10min + resend cooldown (default 45s)
router.post('/send-otp', otpRateLimiter, async (req, res) => {
  const resolved = resolveIdentifier(req.body);
  if (!resolved.valid) {
    return res.status(400).json({ error: resolved.error });
  }

  const { channel, identifier } = resolved;
  const cooldownKey = `${channel}:${identifier}`;
  const bypassCooldown = isTest() && req.headers['x-bypass-rate-limit'] === 'true';

  if (!bypassCooldown && RESEND_COOLDOWN_MS > 0) {
    const lastSent = resendCooldowns.get(cooldownKey);
    if (lastSent && Date.now() - lastSent < RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - lastSent)) / 1000);
      res.setHeader('Retry-After', retryAfterSeconds);
      return res.status(429).json({
        error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        retryAfterSeconds,
      });
    }
  }

  try {
    let result;

    if (channel === 'phone') {
      const provider = getOtpProvider();
      result = await provider.sendOtp(identifier);
    } else {
      const provider = getEmailProvider();
      result = await provider.sendOtp(identifier);
    }

    if (!result.success) {
      return res.status(502).json({ error: result.message || 'Failed to send verification code' });
    }

    resendCooldowns.set(cooldownKey, Date.now());

    const masked = maskIdentifier(identifier, channel);
    const response = {
      message: 'Verification code sent successfully',
      channel,
      maskedIdentifier: masked,
      cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
    };

    // NEVER expose OTP codes in API responses in production
    if (!isProduction() && result.mockOtp) {
      response.mockOtp = result.mockOtp;
    }

    console.log(`[Auth] OTP dispatched via ${channel} to ${masked}`);
    res.json(response);
  } catch (err) {
    console.error('[Auth] send-otp error:', err.message);
    res.status(500).json({ error: 'Failed to send verification code' });
  }
});

// ─── @route   POST /api/auth/verify-otp ───────────────────────
router.post('/verify-otp', otpVerifyRateLimiter, async (req, res) => {
  const rawIdentifier = req.body.identifier || req.body.email || req.body.phone;
  const rawOtp = req.body.otp || req.body.code;

  if (!rawIdentifier || !rawOtp) {
    return res.status(400).json({ error: 'identifier (or email/phone) and otp (or code) are required' });
  }

  const trimmedIdentifier = String(rawIdentifier).trim();
  const trimmedOtp = String(rawOtp).trim();

  if (!OTP_CODE_REGEX.test(trimmedOtp)) {
    return res.status(400).json({ error: 'Verification code must be a 6-digit number' });
  }

  // Determine channel from identifier format
  const channel = E164_REGEX.test(trimmedIdentifier) ? 'phone' : 'email';
  const identifier = channel === 'email' ? trimmedIdentifier.toLowerCase() : trimmedIdentifier;

  if (channel === 'email' && !EMAIL_REGEX.test(identifier)) {
    return res.status(400).json({ error: 'Invalid identifier format' });
  }

  try {
    let verifyResult;

    if (channel === 'phone') {
      const provider = getOtpProvider();
      verifyResult = await provider.verifyOtp(identifier, trimmedOtp);
    } else {
      const provider = getEmailProvider();
      verifyResult = await provider.verifyOtp(identifier, trimmedOtp);
    }

    if (!verifyResult.success) {
      return res.status(401).json({ error: verifyResult.message || 'Invalid or expired verification code' });
    }

    // Clear resend cooldown after successful verification
    resendCooldowns.delete(`${channel}:${identifier}`);

    // OTP verified — find or create user
    let user = channel === 'phone'
      ? await db.findUserByPhone(identifier)
      : await db.findUserByEmail(identifier);

    let isNewUser = false;

    if (!user) {
      user = {
        id: String(Date.now()),
        phone: channel === 'phone' ? identifier : null,
        email: channel === 'email' ? identifier : null,
        anonymousHandle: null,
        verificationTier: 1,
        trustScore: 100,
      };
      await db.createUser(user);
      isNewUser = true;
    }

    if (user.isDeactivated) {
      return res.status(403).json({ error: 'Account is deactivated', isDeactivated: true });
    }

    // Issue JWT session token
    const payload = { user: { id: user.id } };
    jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' }, (err, token) => {
      if (err) {
        console.error('[Auth] JWT sign error:', err.message);
        return res.status(500).json({ error: 'Failed to create authentication session' });
      }
      res.json({ token, isNewUser, user, channel });
    });
  } catch (err) {
    console.error('[Auth] verify-otp error:', err.message);
    res.status(500).json({ error: 'Server error verifying code' });
  }
});

// ─── @route   POST /api/auth/profile ──────────────────────────
router.post('/profile', async (req, res) => {
  const token = extractToken(req);
  const { handle, bio, age, gender, profilePhotoPath } = req.body;

  if (!token || !handle) {
    return res.status(400).json({ error: 'Token and handle are required' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const userId = decoded.user.id;

    // Check if handle is taken
    const existingUser = await db.findUserByHandle(handle);
    if (existingUser && existingUser.id !== userId) {
      return res.status(400).json({ error: 'Handle is already taken. Please pick another.' });
    }

    await db.updateUserProfile(userId, {
      handle: handle.trim(),
      bio: bio ? bio.trim() : null,
      age: age ? parseInt(age, 10) : null,
      gender: gender || null,
    });

    if (profilePhotoPath) {
      await db.updateUserProfilePhoto(userId, profilePhotoPath);
    }

    // Persist onboarding completion
    const updatedUser = await db.setUserOnboarded(userId, true);

    res.json({ message: 'Profile setup completed', user: updatedUser });
  } catch (err) {
    console.error('[Auth] profile error:', err.message);
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// ─── @route   GET /api/auth/me ────────────────────────────────
router.get('/me', async (req, res) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await db.findUserById(decoded.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.isDeactivated) return res.status(403).json({ error: 'Account is deactivated', isDeactivated: true });

    res.json({ user });
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// ─── @route   POST /api/auth/onboarded ────────────────────────
router.post('/onboarded', async (req, res) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await db.setUserOnboarded(decoded.user.id, true);
    res.json({ success: true, user });
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// ─── Helper: mask identifier for response & logs ──────────────
function maskIdentifier(identifier, channel) {
  if (channel === 'phone') {
    if (identifier.length <= 7) return '***';
    return identifier.slice(0, identifier.length - 7) + '****' + identifier.slice(-3);
  }
  const [local, domain] = identifier.split('@');
  if (!domain) return '***';
  const masked = local.length <= 3
    ? local[0] + '***'
    : local.slice(0, 3) + '***';
  return `${masked}@${domain}`;
}

module.exports = router;
