/**
 * Metro Buddy — Dynamic Feature Flags Zustand Store
 */

import { create } from 'zustand';
import { betaService } from '../services/betaService';

export const useFeatureFlagStore = create((set, get) => ({
  flags: {
    voice_calls_enabled: true,
    video_calls_enabled: true,
    new_matching_enabled: true,
    notifications_enabled: true,
    beta_feedback_enabled: true,
  },
  loading: false,

  fetchFlags: async () => {
    set({ loading: true });
    try {
      const flags = await betaService.fetchFeatureFlags();
      set({ flags: { ...get().flags, ...flags }, loading: false });
    } catch (_) {
      set({ loading: false });
    }
  },

  isFeatureEnabled: (flagName) => {
    return Boolean(get().flags[flagName]);
  },
}));
