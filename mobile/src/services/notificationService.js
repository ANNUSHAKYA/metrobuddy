/**
 * Metro Buddy — Mobile Notification Service
 * Client wrapper for notifications API and real-time Socket.IO events.
 */

import client from '../api/client';
import { getSocket } from '../api/socketClient';
import { useAuthStore } from '../store/useAuthStore';

class NotificationService {
  /**
   * Fetch paginated list of notifications + unread count
   */
  async getNotifications(limit = 40, offset = 0) {
    const user = useAuthStore.getState().user;
    if (!user?.id) return { notifications: [], unreadCount: 0 };

    const res = await client.get('/notifications', {
      params: { limit, offset },
    });

    const unreadCount = res.data.unreadCount || 0;
    useAuthStore.getState().setUnreadNotifCount(unreadCount);

    return res.data;
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount() {
    const user = useAuthStore.getState().user;
    if (!user?.id) return 0;

    const res = await client.get('/notifications/unread-count');

    const count = res.data.unreadCount || 0;
    useAuthStore.getState().setUnreadNotifCount(count);
    return count;
  }

  /**
   * Mark a single notification as read
   */
  async markAsRead(notificationId) {
    const user = useAuthStore.getState().user;
    if (!user?.id || !notificationId) return;

    const res = await client.put(`/notifications/${notificationId}/read`, {});

    if (res.data?.unreadCount !== undefined) {
      useAuthStore.getState().setUnreadNotifCount(res.data.unreadCount);
    } else {
      useAuthStore.getState().decrementUnreadNotifCount();
    }

    return res.data;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    const user = useAuthStore.getState().user;
    if (!user?.id) return;

    const res = await client.put('/notifications/mark-all-read', {});

    useAuthStore.getState().clearUnreadNotifCount();
    return res.data;
  }

  /**
   * Delete a notification
   */
  async deleteNotification(notificationId) {
    const user = useAuthStore.getState().user;
    if (!user?.id || !notificationId) return;

    const res = await client.delete(`/notifications/${notificationId}`);

    if (res.data?.unreadCount !== undefined) {
      useAuthStore.getState().setUnreadNotifCount(res.data.unreadCount);
    }

    return res.data;
  }

  /**
   * Get notification preferences
   */
  async getPreferences() {
    const user = useAuthStore.getState().user;
    if (!user?.id) return {};

    const res = await client.get('/notifications/preferences');

    return res.data.preferences || {};
  }

  /**
   * Update notification preferences
   */
  async updatePreferences(preferences) {
    const user = useAuthStore.getState().user;
    if (!user?.id) return {};

    const res = await client.put('/notifications/preferences', { preferences });

    return res.data.preferences || {};
  }

  /**
   * Register push token
   */
  async registerPushToken(pushToken) {
    const user = useAuthStore.getState().user;
    if (!user?.id || !pushToken) return;

    await client.post('/notifications/push-token', { pushToken });
  }

  /**
   * Subscribe to real-time notification events
   */
  subscribeToNotifications(onNotification) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handler = (notif) => {
      // Increment unread count in global store
      const currentCount = useAuthStore.getState().unreadNotifCount;
      useAuthStore.getState().setUnreadNotifCount(currentCount + 1);

      if (typeof onNotification === 'function') {
        onNotification(notif);
      }
    };

    socket.on('notification:new', handler);

    return () => {
      socket.off('notification:new', handler);
    };
  }
}

const notificationService = new NotificationService();
export default notificationService;
