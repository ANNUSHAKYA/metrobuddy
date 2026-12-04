/**
 * Metro Buddy — Mobile Closed Beta & Remote Configuration Service
 */

import client from '../api/client';
import { Platform } from 'react-native';

class MobileBetaService {
  /**
   * Verify an invite code for closed beta cohort access
   */
  async verifyBetaCode(code) {
    try {
      const response = await client.post('/beta/verify-code', { code });
      return response.data;
    } catch (error) {
      throw error.response?.data || { error: 'Failed to verify invitation code' };
    }
  }

  /**
   * Fetch latest dynamic feature flags
   */
  async fetchFeatureFlags() {
    try {
      const response = await client.get('/beta/feature-flags');
      return response.data?.flags || {};
    } catch (_) {
      // Return safe defaults if offline
      return {
        voice_calls_enabled: true,
        video_calls_enabled: true,
        new_matching_enabled: true,
        notifications_enabled: true,
        beta_feedback_enabled: true,
      };
    }
  }

  /**
   * Submit in-app beta feedback / bug report
   */
  async submitFeedback({ category, feedbackText, description, rating = 5, screen = 'BetaFeedback', metadata = {} }) {
    try {
      const payload = {
        category,
        feedbackText: feedbackText || description,
        rating,
        appVersion: '0.1.0-beta',
        platform: Platform.OS,
        osVersion: `${Platform.OS} ${Platform.Version}`,
        screen,
        metadata,
      };

      const response = await client.post('/beta/feedback', payload);
      return response.data;
    } catch (error) {
      throw error.response?.data || { error: 'Failed to submit feedback' };
    }
  }
}

export const betaService = new MobileBetaService();
export default betaService;
