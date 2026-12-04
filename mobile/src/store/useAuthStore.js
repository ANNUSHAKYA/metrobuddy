import { create } from 'zustand';

export const useAuthStore = create((set) => ({
  token: null,
  user: null,
  isAuthenticated: false,
  hasOnboarded: false,
  unreadNotifCount: 0,

  setAuth: (token, user) =>
    set({
      token,
      user,
      isAuthenticated: true,
      hasOnboarded: user?.hasOnboarded || false,
    }),

  updateUser: (user) =>
    set((state) => ({
      user,
      hasOnboarded: user?.hasOnboarded !== undefined ? user.hasOnboarded : state.hasOnboarded,
    })),

  setUnreadNotifCount: (count) =>
    set({ unreadNotifCount: Math.max(0, count || 0) }),

  decrementUnreadNotifCount: () =>
    set((state) => ({ unreadNotifCount: Math.max(0, state.unreadNotifCount - 1) })),

  clearUnreadNotifCount: () =>
    set({ unreadNotifCount: 0 }),

  logout: () =>
    set({
      token: null,
      user: null,
      isAuthenticated: false,
      unreadNotifCount: 0,
    }),

  setOnboarded: (val) =>
    set((state) => ({
      hasOnboarded: val,
      user: state.user ? { ...state.user, hasOnboarded: val } : state.user,
    })),
}));
