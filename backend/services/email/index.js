const MockEmailProvider = require('./MockEmailProvider');
const NodemailerEmailProvider = require('./NodemailerEmailProvider');
const ResendEmailProvider = require('./ResendEmailProvider');
const { isProduction } = require('../../config/env');

let providerInstance = null;

/**
 * Factory: Returns the active Email OTP provider based on EMAIL_PROVIDER env var.
 *
 * Development / Test: defaults to 'mock' ($0 cost, OTP printed to console + dev banner).
 * Production: MUST be 'resend', 'nodemailer', or 'disabled'. Mock is forbidden in production.
 */
function getEmailProvider() {
  if (providerInstance) return providerInstance;

  const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const providerName = configured || (isProduction() ? '' : 'mock');

  if (isProduction() && (!providerName || providerName === 'mock')) {
    throw new Error(
      'EMAIL_PROVIDER cannot be "mock" or unset in production. Set EMAIL_PROVIDER=resend, nodemailer, or disabled.'
    );
  }

  switch (providerName) {
    case 'resend':
      console.log('📧 Email Provider: Resend API (Live email)');
      providerInstance = new ResendEmailProvider();
      break;
    case 'nodemailer':
      console.log('📧 Email Provider: Nodemailer SMTP (Live email)');
      providerInstance = new NodemailerEmailProvider();
      break;
    case 'disabled':
      providerInstance = {
        async sendOtp() {
          return { success: false, message: 'Email login is currently disabled. Please sign in with phone.' };
        },
        async verifyOtp() {
          return { success: false, message: 'Email login is currently disabled.' };
        },
      };
      break;
    case 'mock':
      console.log('📧 Email Provider: Mock ($0 cost — dev/test mode)');
      providerInstance = new MockEmailProvider();
      break;
    default:
      throw new Error(`Unsupported EMAIL_PROVIDER "${providerName}". Expected resend, nodemailer, disabled, or mock.`);
  }

  return providerInstance;
}

module.exports = { getEmailProvider };
