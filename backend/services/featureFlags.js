/**
 * Metro Buddy — Dynamic Feature Flags Service
 *
 * Provides remote feature flag management allowing immediate kill-switches
 * and phased rollouts during the closed beta.
 */

const DEFAULT_FLAGS = {
  voice_calls_enabled: true,
  video_calls_enabled: true,
  new_matching_enabled: true,
  notifications_enabled: true,
  beta_feedback_enabled: true,
  strict_matching_tolerance: false,
};

class FeatureFlagsService {
  constructor() {
    this.flags = { ...DEFAULT_FLAGS };
  }

  /**
   * Get all active feature flags
   */
  getFlags() {
    return { ...this.flags };
  }

  /**
   * Check if a specific feature is enabled
   */
  isEnabled(flagName) {
    if (this.flags[flagName] === undefined) {
      return false;
    }
    return Boolean(this.flags[flagName]);
  }

  /**
   * Update feature flags at runtime
   */
  updateFlags(updates = {}) {
    for (const [key, value] of Object.entries(updates)) {
      if (typeof value === 'boolean') {
        this.flags[key] = value;
      }
    }
    return { ...this.flags };
  }

  /**
   * Reset flags to defaults
   */
  resetDefaults() {
    this.flags = { ...DEFAULT_FLAGS };
    return { ...this.flags };
  }
}

const featureFlags = new FeatureFlagsService();
module.exports = featureFlags;
