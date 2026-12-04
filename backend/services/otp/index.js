const MockOtpProvider = require('./MockOtpProvider');
const Msg91OtpProvider = require('./Msg91OtpProvider');
const TwilioOtpProvider = require('./TwilioOtpProvider');
const { isProduction } = require('../../config/env');

let providerInstance = null;

/**
 * Factory: Returns the active OTP provider based on OTP_PROVIDER env var.
 *
 * Development / Test: defaults to 'mock' ($0 cost, dev banner).
 * Production: MUST be explicitly set to 'msg91' or 'twilio'.
 *             Mock OTP is strictly disabled in production and never used as a fallback.
 */
function getOtpProvider() {
  if (providerInstance) return providerInstance;

  const configured = (process.env.OTP_PROVIDER || '').trim().toLowerCase();
  const providerName = configured || (isProduction() ? '' : 'mock');

  if (isProduction() && (!providerName || providerName === 'mock')) {
    throw new Error(
      'OTP_PROVIDER cannot be "mock" or unset in production. Configure OTP_PROVIDER=msg91 or OTP_PROVIDER=twilio.'
    );
  }

  switch (providerName) {
    case 'msg91':
      console.log('📱 OTP Provider: MSG91 (Live SMS)');
      providerInstance = new Msg91OtpProvider();
      break;
    case 'twilio':
      console.log('📱 OTP Provider: Twilio Verify (Live SMS)');
      providerInstance = new TwilioOtpProvider();
      break;
    case 'mock':
      console.log('📱 OTP Provider: Mock ($0 cost — dev/test mode)');
      providerInstance = new MockOtpProvider();
      break;
    default:
      throw new Error(`Unsupported OTP_PROVIDER "${providerName}". Expected one of: msg91, twilio, mock.`);
  }

  return providerInstance;
}

function resetOtpProvider() {
  providerInstance = null;
}

module.exports = { getOtpProvider, resetOtpProvider };
