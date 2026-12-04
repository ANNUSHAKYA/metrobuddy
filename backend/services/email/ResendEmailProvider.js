const bcrypt = require('bcryptjs');
const EmailProvider = require('./EmailProvider');

/**
 * ResendEmailProvider
 * Sends real OTP emails via the Resend API (https://resend.com).
 *
 * Required environment variables:
 *   RESEND_API_KEY  — your Resend API key (starts with re_)
 *   EMAIL_FROM      — sender address, e.g. "Metro Buddy <no-reply@metrobuddy.app>"
 *                     NOTE: For testing with Resend's free tier you MUST use
 *                     "onboarding@resend.dev" as the from address until you
 *                     verify your own domain.
 *
 * Setup:
 *   1. Sign up at https://resend.com
 *   2. Create an API key in the dashboard
 *   3. Set RESEND_API_KEY in your .env
 *   4. (Optional) Verify a sending domain for production use
 */
class ResendEmailProvider extends EmailProvider {
  constructor() {
    super();
    this.OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
    this.MAX_ATTEMPTS = 5;
    this.otpStore = new Map();

    if (!process.env.RESEND_API_KEY) {
      console.warn('⚠️  Resend: RESEND_API_KEY must be set in .env');
    }

    // Lazy-load Resend SDK
    try {
      const { Resend } = require('resend');
      this.resend = new Resend(process.env.RESEND_API_KEY);
    } catch (err) {
      console.warn('⚠️  resend not installed. Run: cd backend && npm install resend');
      this.resend = null;
    }
  }

  _generateCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async sendOtp(email) {
    if (!this.resend) {
      return { success: false, message: 'Email provider not configured. resend package not installed.' };
    }

    const code = this._generateCode();
    const salt = await bcrypt.genSalt(8);
    const hash = await bcrypt.hash(code, salt);

    this.otpStore.set(email, {
      hash,
      expiresAt: Date.now() + this.OTP_EXPIRY_MS,
      attempts: 0,
    });

    // Default to onboarding@resend.dev for Resend's free tier (no domain verification needed)
    const from = process.env.EMAIL_FROM || 'Metro Buddy <onboarding@resend.dev>';

    try {
      const { data, error } = await this.resend.emails.send({
        from,
        to: [email],
        subject: 'Your Metro Buddy verification code',
        text: `Your Metro Buddy verification code is: ${code}\n\nThis code expires in 5 minutes. Do not share it with anyone.`,
        html: `
          <div style="font-family: sans-serif; max-width: 480px; margin: auto; padding: 32px; background: #f5f5dc; border-radius: 16px;">
            <h2 style="color: #008080; text-align: center;">🚇 Metro Buddy</h2>
            <p style="color: #333; text-align: center;">Your verification code is:</p>
            <div style="background: #008080; color: white; font-size: 36px; font-weight: bold; letter-spacing: 12px; text-align: center; padding: 20px; border-radius: 12px; margin: 24px 0;">
              ${code}
            </div>
            <p style="color: #666; font-size: 13px; text-align: center;">
              This code expires in <strong>5 minutes</strong>.<br/>
              Never share this code with anyone.
            </p>
          </div>
        `,
      });

      if (error) {
        console.error('[Resend] ❌ API error:', error.message);
        return { success: false, message: 'Failed to send verification email. Please try again.' };
      }

      console.log(`[Resend] ✅ OTP email sent to ${email} (id: ${data?.id})`);
      return { success: true, message: 'OTP sent to email successfully' };
    } catch (err) {
      console.error('[Resend] ❌ Failed to send email:', err.message);
      return { success: false, message: 'Failed to send verification email. Please try again.' };
    }
  }

  async verifyOtp(email, code) {
    const entry = this.otpStore.get(email);

    if (!entry) {
      return { success: false, message: 'Invalid or expired verification code' };
    }

    if (Date.now() > entry.expiresAt) {
      this.otpStore.delete(email);
      return { success: false, message: 'Invalid or expired verification code' };
    }

    if (entry.attempts >= this.MAX_ATTEMPTS) {
      this.otpStore.delete(email);
      return { success: false, message: 'Too many failed attempts. Please request a new code.' };
    }

    entry.attempts += 1;

    const isMatch = await bcrypt.compare(code, entry.hash);
    if (!isMatch) {
      return { success: false, message: 'Invalid or expired verification code' };
    }

    this.otpStore.delete(email);
    return { success: true };
  }
}

module.exports = ResendEmailProvider;
