/**
 * Metro Buddy — Profile Service (Mobile Client)
 * Wraps all /api/profile backend calls (client baseURL already includes /api)
 */
import apiClient from '../api/client';

// ─── Current user profile ─────────────────────────────────────────────────────
export const getMyProfile = async () => {
  const res = await apiClient.get('/profile/me');
  return res.data;
};

export const updateMyProfile = async (_userId, { handle, bio, age, gender }) => {
  const res = await apiClient.put('/profile/me', { handle, bio, age, gender });
  return res.data;
};

// ─── Profile photo ────────────────────────────────────────────────────────────
export const uploadProfilePhoto = async (_userId, fileInput) => {
  const uri = typeof fileInput === 'string' ? fileInput : fileInput?.uri;
  const mimeType = (typeof fileInput === 'object' && fileInput?.mimeType) || 'image/jpeg';
  if (!uri) throw new Error('Photo URI is required');

  const formData = new FormData();
  const filename = uri.split('/').pop() || `avatar_${Date.now()}.jpg`;
  formData.append('photo', { uri, name: filename, type: mimeType });

  const res = await apiClient.post('/profile/photo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

export const deleteProfilePhoto = async () => {
  const res = await apiClient.delete('/profile/photo');
  return res.data;
};

// ─── Public commuter profile ──────────────────────────────────────────────────
export const getCommuterProfile = async (_viewerId, targetUserId) => {
  const res = await apiClient.get(`/profile/${targetUserId}`);
  return res.data;
};

// ─── Private journey history ──────────────────────────────────────────────────
export const getMyJourneyHistory = async () => {
  const res = await apiClient.get('/profile/history/my-journeys');
  return res.data;
};

// ─── Post-journey feedback ────────────────────────────────────────────────────
export const submitFeedback = async (_userId, { journeySessionId, toUserId, rating, tags, comment }) => {
  const res = await apiClient.post('/profile/feedback', {
    journeySessionId,
    toUserId,
    rating,
    tags,
    comment,
  });
  return res.data;
};

export const checkFeedbackSubmitted = async (_userId, journeySessionId) => {
  const res = await apiClient.get('/profile/feedback/check', {
    params: { journeySessionId },
  });
  return res.data;
};

// ─── Safety: blocking & reporting ────────────────────────────────────────────
export const getBlockedUsers = async () => {
  const res = await apiClient.get('/profile/safety/blocked');
  return res.data;
};

export const blockUser = async (_userId, targetUserId, reason = 'Blocked from Discovery') => {
  const res = await apiClient.post('/profile/safety/block', {
    userId: targetUserId,
    reason,
  });
  return res.data;
};

export const unblockUser = async (_userId, targetUserId) => {
  const res = await apiClient.post('/profile/safety/unblock', {
    userId: targetUserId,
  });
  return res.data;
};

export const reportUser = async (_userId, { reportedUserId, category, description, journeySessionId, connectionId }) => {
  const res = await apiClient.post('/profile/report', {
    reportedUserId,
    category,
    description,
    journeySessionId,
    connectionId,
  });
  return res.data;
};

// ─── Account management ───────────────────────────────────────────────────────
export const deactivateAccount = async () => {
  const res = await apiClient.post('/profile/deactivate', {});
  return res.data;
};

export const deleteAccount = async () => {
  const res = await apiClient.delete('/profile/account', {
    data: { confirm: 'DELETE_MY_ACCOUNT' },
  });
  return res.data;
};
