const OtpProvider = require('./OtpProvider');

/**
 * MSG91 OTP Provider (v5 API)
 * Preferred SMS OTP provider for Indian (+91) phone numbers.
 *
 * Official API Docs:
 *   Send OTP:   POST https://control.msg91.com/api/v5/otp
 *   Verify OTP: GET  https://control.msg91.com/api/v5/otp/verify
 *   Resend OTP: GET  https://control.msg91.com/api/v5/otp/retry
 *
 * Required environment variables:
 *   MSG91_API_KEY       — MSG91 Authkey
 *   MSG91_TEMPLATE_ID   — DLT-approved OTP template ID containing ##OTP##
 *   MSG91_SENDER_ID     — Approved 6-char DLT Header / Sender ID (e.g., METBDY)
 */

const OTP_EXPIRY_MINUTES = Math.max(1, parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10) || 5);
const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = Math.max(1, parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10) || 5);
const REQUEST_TIMEOUT_MS = 10_000;

class Msg91OtpProvider extends OtpProvider {
  constructor() {
    super();
    this.apiKey = (process.env.MSG91_API_KEY || '').trim();
    this.senderId = (process.env.MSG91_SENDER_ID || '').trim();
    this.templateId = (process.env.MSG91_TEMPLATE_ID || '').trim();
    this.baseUrl = 'https://control.msg91.com/api/v5';

    // Tracks local expiry and brute-force attempts per phone number
    this.otpAttempts = new Map();
    const cleanup = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.otpAttempts) {
        if (now > entry.expiresAt) {
          this.otpAttempts.delete(key);
        }
      }
    }, 120_000);
    if (cleanup.unref) cleanup.unref();

    if (!this.apiKey || !this.templateId) {
      console.warn(
        '⚠️  MSG91_API_KEY and MSG91_TEMPLATE_ID must be set to send real SMS OTPs via MSG91.'
      );
    }
  }

  _assertConfigured() {
    if (!this.apiKey || !this.templateId) {
      throw new Error(
        'MSG91 provider is not configured. Set MSG91_API_KEY and MSG91_TEMPLATE_ID.'
      );
    }
  }

  /**
   * MSG91 expects international format without leading '+', e.g. 919876543210
   */
  _formatMobile(phoneNumber) {
    return String(phoneNumber || '').replace(/[^\d]/g, '');
  }

  _maskMobile(mobile) {
    if (mobile.length <= 6) return '***';
    return `${mobile.slice(0, 4)}****${mobile.slice(-3)}`;
  }

  async sendOtp(phoneNumber) {
    this._assertConfigured();

    const mobile = this._formatMobile(phoneNumber);
    if (!mobile || mobile.length < 10) {
      return { success: false, message: 'Invalid phone number format' };
    }

    const params = new URLSearchParams({
      template_id: this.templateId,
      mobile,
      otp_length: '6',
      otp_expiry: String(OTP_EXPIRY_MINUTES),
    });

    if (this.senderId) {
      params.set('sender', this.senderId);
    }

    const url = `${this.baseUrl}/otp?${params.toString()}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          authkey: this.apiKey,
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.type !== 'success') {
        console.error(
          `[MSG91] Send OTP failed for ${this._maskMobile(mobile)} (HTTP ${response.status}): ${data?.message || 'Unknown error'}`
        );
        return {
          success: false,
          message: 'Failed to send SMS verification code. Please try again.',
        };
      }

      this.otpAttempts.set(mobile, {
        attempts: 0,
        expiresAt: Date.now() + OTP_EXPIRY_MS,
      });

      console.log(`[MSG91] OTP request accepted for ${this._maskMobile(mobile)}`);
      return {
        success: true,
        message: 'Verification code sent via SMS',
      };
    } catch (err) {
      console.error(`[MSG91] Send OTP request error for ${this._maskMobile(mobile)}:`, err.message);
      return {
        success: false,
        message: 'SMS service temporarily unavailable. Please try again.',
      };
    }
  }

  async resendOtp(phoneNumber, retryType = 'text') {
    this._assertConfigured();

    const mobile = this._formatMobile(phoneNumber);
    const params = new URLSearchParams({
      mobile,
      retrytype: retryType === 'voice' ? 'voice' : 'text',
    });

    try {
      const response = await fetch(`${this.baseUrl}/otp/retry?${params.toString()}`, {
        method: 'GET',
        headers: {
          authkey: this.apiKey,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.type !== 'success') {
        console.error(
          `[MSG91] Resend OTP failed for ${this._maskMobile(mobile)}: ${data?.message || 'Unknown error'}`
        );
        return {
          success: false,
          message: 'Could not resend OTP. Please try requesting a new code.',
        };
      }

      return { success: true, message: 'Verification code resent via SMS' };
    } catch (err) {
      console.error(`[MSG91] Resend OTP error for ${this._maskMobile(mobile)}:`, err.message);
      return { success: false, message: 'SMS service temporarily unavailable. Please try again.' };
    }
  }

  async verifyOtp(phoneNumber, code) {
    this._assertConfigured();

    const mobile = this._formatMobile(phoneNumber);
    const trimmedCode = String(code || '').trim();

    if (!/^\d{6}$/.test(trimmedCode)) {
      return { success: false, message: 'Verification code must be 6 digits' };
    }

    const now = Date.now();
    let entry = this.otpAttempts.get(mobile);

    if (entry) {
      if (now > entry.expiresAt) {
        this.otpAttempts.delete(mobile);
        return { success: false, message: 'Verification code has expired. Please request a new code.' };
      }
      if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
        this.otpAttempts.delete(mobile);
        return { success: false, message: 'Too many failed attempts. Please request a new code.' };
      }
      entry.attempts += 1;
    } else {
      // Allow verification even if server restarted between send and verify,
      // while still enforcing attempt limits from this point forward.
      entry = { attempts: 1, expiresAt: now + OTP_EXPIRY_MS };
      this.otpAttempts.set(mobile, entry);
    }

    const params = new URLSearchParams({
      otp: trimmedCode,
      mobile,
    });

    try {
      const response = await fetch(`${this.baseUrl}/otp/verify?${params.toString()}`, {
        method: 'GET',
        headers: {
          authkey: this.apiKey,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.type !== 'success') {
        return {
          success: false,
          message: 'Invalid or expired verification code',
        };
      }

      this.otpAttempts.delete(mobile);
      return { success: true };
    } catch (err) {
      console.error(`[MSG91] Verify OTP error for ${this._maskMobile(mobile)}:`, err.message);
      return {
        success: false,
        message: 'Could not verify code right now. Please try again.',
      };
    }
  }
}

module.exports = Msg91OtpProvider;
