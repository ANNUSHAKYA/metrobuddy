/**
 * Metro Buddy — Centralized Environment & Security Configuration
 *
 * Validates required environment variables at backend startup and prevents
 * development secrets or mock OTP providers from running in production.
 */

require('dotenv').config();

const DEV_JWT_PLACEHOLDER = 'metrobuddy_secret_dev';

function getNodeEnv() {
  return (process.env.NODE_ENV || 'development').toLowerCase();
}

function isProduction() {
  return getNodeEnv() === 'production';
}

function isTest() {
  return getNodeEnv() === 'test';
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (isProduction()) {
    if (!secret || secret === DEV_JWT_PLACEHOLDER || secret.length < 32) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a strong secret (>= 32 chars) in production.'
      );
    }
    return secret;
  }
  return secret || DEV_JWT_PLACEHOLDER;
}

function getAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS;
  if (raw && raw.trim().length > 0) {
    return raw.split(',').map((o) => o.trim()).filter(Boolean);
  }
  return isProduction() ? [] : ['*'];
}

function validateEnv() {
  const env = getNodeEnv();
  const errors = [];
  const warnings = [];

  // ─── 1. JWT Secret ──────────────────────────────────────────
  const jwtSecret = process.env.JWT_SECRET;
  if (isProduction()) {
    if (!jwtSecret) {
      errors.push('JWT_SECRET is missing.');
    } else if (jwtSecret === DEV_JWT_PLACEHOLDER || jwtSecret.includes('placeholder') || jwtSecret.includes('change_me')) {
      errors.push('JWT_SECRET is using a development placeholder. Generate a random 64-byte hex secret.');
    } else if (jwtSecret.length < 32) {
      errors.push('JWT_SECRET is too short for production (minimum 32 characters required).');
    }
  } else if (!jwtSecret || jwtSecret === DEV_JWT_PLACEHOLDER) {
    warnings.push('JWT_SECRET is using the development fallback (acceptable only in local dev/test).');
  }

  // ─── 2. Supabase ────────────────────────────────────────────
  if (isProduction()) {
    if (!process.env.SUPABASE_URL) {
      errors.push('SUPABASE_URL is missing.');
    }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      errors.push('SUPABASE_SERVICE_ROLE_KEY is missing (backend requires service_role to satisfy RLS).');
    }
  } else {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      warnings.push('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing; DB persistence may fall back to in-memory cache.');
    }
  }

  // ─── 3. SMS OTP Provider ──────────────────────────────────────
  const otpProvider = (process.env.OTP_PROVIDER || (isProduction() ? '' : 'mock')).toLowerCase();
  const validOtpProviders = ['mock', 'msg91', 'twilio'];

  if (isProduction()) {
    if (!otpProvider || otpProvider === 'mock') {
      errors.push('OTP_PROVIDER cannot be "mock" or empty in production. Set OTP_PROVIDER=msg91 or OTP_PROVIDER=twilio.');
    } else if (!validOtpProviders.includes(otpProvider)) {
      errors.push(`OTP_PROVIDER "${otpProvider}" is unsupported. Use msg91 or twilio.`);
    } else if (otpProvider === 'msg91') {
      if (!process.env.MSG91_API_KEY) errors.push('MSG91_API_KEY is required when OTP_PROVIDER=msg91.');
      if (!process.env.MSG91_TEMPLATE_ID) errors.push('MSG91_TEMPLATE_ID is required when OTP_PROVIDER=msg91.');
      if (!process.env.MSG91_SENDER_ID) {
        warnings.push('MSG91_SENDER_ID is not set; MSG91 will use the sender ID bound to your DLT template.');
      }
    } else if (otpProvider === 'twilio') {
      if (!process.env.TWILIO_ACCOUNT_SID) errors.push('TWILIO_ACCOUNT_SID is required when OTP_PROVIDER=twilio.');
      if (!process.env.TWILIO_AUTH_TOKEN) errors.push('TWILIO_AUTH_TOKEN is required when OTP_PROVIDER=twilio.');
      if (!process.env.TWILIO_VERIFY_SERVICE_SID) errors.push('TWILIO_VERIFY_SERVICE_SID is required when OTP_PROVIDER=twilio.');
    }
  } else if (otpProvider === 'mock') {
    warnings.push('OTP_PROVIDER=mock is active (development/test mode only).');
  }

  // ─── 4. Email OTP Provider ────────────────────────────────────
  const emailProvider = (process.env.EMAIL_PROVIDER || (isProduction() ? '' : 'mock')).toLowerCase();
  const validEmailProviders = ['mock', 'resend', 'nodemailer', 'disabled'];

  if (isProduction()) {
    if (!emailProvider || emailProvider === 'mock') {
      errors.push('EMAIL_PROVIDER cannot be "mock" or empty in production. Set EMAIL_PROVIDER=resend, nodemailer, or disabled.');
    } else if (!validEmailProviders.includes(emailProvider)) {
      errors.push(`EMAIL_PROVIDER "${emailProvider}" is unsupported. Use resend, nodemailer, or disabled.`);
    } else if (emailProvider === 'resend') {
      if (!process.env.RESEND_API_KEY) errors.push('RESEND_API_KEY is required when EMAIL_PROVIDER=resend.');
    } else if (emailProvider === 'nodemailer') {
      if (!process.env.SMTP_HOST) errors.push('SMTP_HOST is required when EMAIL_PROVIDER=nodemailer.');
      if (!process.env.SMTP_USER) errors.push('SMTP_USER is required when EMAIL_PROVIDER=nodemailer.');
      if (!process.env.SMTP_PASS) errors.push('SMTP_PASS is required when EMAIL_PROVIDER=nodemailer.');
    }
  }

  // ─── 5. Optional Production Advisories ────────────────────────
  if (isProduction()) {
    if (!process.env.ALLOWED_ORIGINS) {
      warnings.push('ALLOWED_ORIGINS is not set; browser CORS requests will be blocked while native mobile apps (no Origin) remain allowed.');
    }
    if (!process.env.TURN_SERVER_URL) {
      warnings.push('TURN_SERVER_URL is not set; WebRTC calls will rely on STUN only (may fail on strict mobile carrier NATs).');
    }
  }

  for (const w of warnings) {
    console.warn(`⚠️  [Config Warning] ${w}`);
  }

  if (errors.length > 0) {
    console.error(`\n❌ [Startup Config Error] Invalid environment configuration for NODE_ENV=${env}:`);
    for (const err of errors) {
      console.error(`   - ${err}`);
    }
    console.error('   Refusing to start with unsafe or incomplete production configuration.\n');
    throw new Error(`Environment validation failed (${errors.length} error(s))`);
  }

  return {
    env,
    otpProvider,
    emailProvider,
    port: Number(process.env.PORT) || 5001,
  };
}

module.exports = {
  DEV_JWT_PLACEHOLDER,
  getNodeEnv,
  isProduction,
  isTest,
  getJwtSecret,
  getAllowedOrigins,
  validateEnv,
};
