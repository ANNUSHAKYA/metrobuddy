/**
 * Metro Buddy — Mobile Categorized Error Monitoring Service
 */

import client from '../api/client';
import { Platform } from 'react-native';

export const ERROR_CATEGORIES = {
  AUTH_ERROR: 'AUTH_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  MATCHING_ERROR: 'MATCHING_ERROR',
  MEDIA_UPLOAD_ERROR: 'MEDIA_UPLOAD_ERROR',
  CALL_ERROR: 'CALL_ERROR',
  NOTIFICATION_ERROR: 'NOTIFICATION_ERROR',
  JOURNEY_ERROR: 'JOURNEY_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
};

class MobileErrorMonitoringService {
  reportError(category, error, metadata = {}) {
    const errorCategory = ERROR_CATEGORIES[category] || ERROR_CATEGORIES.UNKNOWN_ERROR;
    const message = error?.message || (typeof error === 'string' ? error : 'Mobile runtime error');

    const payload = {
      category: errorCategory,
      message,
      metadata: {
        platform: Platform.OS,
        osVersion: Platform.Version,
        ...metadata,
      },
    };

    // Non-blocking fire-and-forget
    Promise.resolve().then(async () => {
      try {
        await client.post('/analytics/errors', payload);
      } catch (_) {
        // Suppress telemetry errors silently
      }
    });
  }
}

export const errorMonitoring = new MobileErrorMonitoringService();
export default errorMonitoring;
