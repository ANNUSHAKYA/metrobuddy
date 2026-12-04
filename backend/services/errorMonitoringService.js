/**
 * Metro Buddy — Categorized Error Monitoring Service
 *
 * Captures, categorizes, aggregates, and reports operational and client-side errors
 * across core application flows without collecting sensitive credentials.
 */

const VALID_ERROR_CATEGORIES = [
  'AUTH_ERROR',
  'NETWORK_ERROR',
  'DATABASE_ERROR',
  'MATCHING_ERROR',
  'MEDIA_UPLOAD_ERROR',
  'CALL_ERROR',
  'NOTIFICATION_ERROR',
  'JOURNEY_ERROR',
  'UNKNOWN_ERROR',
];

const MAX_ERROR_LOGS = 500;
const errorBuffer = [];
const errorCountsByCategory = {};

VALID_ERROR_CATEGORIES.forEach((cat) => {
  errorCountsByCategory[cat] = 0;
});

/**
 * Sanitize error metadata to avoid storing secrets/PII
 */
function sanitizeMetadata(meta = {}) {
  if (!meta || typeof meta !== 'object') return {};
  const clean = {};
  const forbidden = ['token', 'password', 'secret', 'authorization', 'cookie', 'phone', 'email'];
  for (const [k, v] of Object.entries(meta)) {
    if (!forbidden.some((f) => k.toLowerCase().includes(f))) {
      clean[k] = typeof v === 'object' ? JSON.stringify(v).slice(0, 200) : String(v).slice(0, 200);
    }
  }
  return clean;
}

class ErrorMonitoringService {
  /**
   * Log an error under a designated category
   */
  captureError(category, error, metadata = {}) {
    const validCat = VALID_ERROR_CATEGORIES.includes(category) ? category : 'UNKNOWN_ERROR';
    const message = error?.message || (typeof error === 'string' ? error : 'Unknown error');
    const stack = error?.stack ? String(error.stack).split('\n').slice(0, 3).join('\n') : null;

    const entry = {
      id: `err_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      category: validCat,
      message: message.slice(0, 300),
      stack: stack?.slice(0, 500) || null,
      metadata: sanitizeMetadata(metadata),
      timestamp: new Date().toISOString(),
    };

    errorCountsByCategory[validCat] = (errorCountsByCategory[validCat] || 0) + 1;

    errorBuffer.push(entry);
    if (errorBuffer.length > MAX_ERROR_LOGS) {
      errorBuffer.shift();
    }

    return entry;
  }

  /**
   * Get summary counts by category
   */
  getErrorSummary() {
    return {
      totalErrors: errorBuffer.length,
      categoryCounts: { ...errorCountsByCategory },
      recentErrors: errorBuffer.slice(-20).reverse(),
    };
  }

  /**
   * Clear error logs (for testing or maintenance)
   */
  clear() {
    errorBuffer.length = 0;
    VALID_ERROR_CATEGORIES.forEach((cat) => {
      errorCountsByCategory[cat] = 0;
    });
  }
}

const errorMonitoringService = new ErrorMonitoringService();
module.exports = {
  errorMonitoringService,
  VALID_ERROR_CATEGORIES,
};
