import client from '../api/client';
import { getSocket } from '../api/socketClient';

export const JOURNEY_STATUS = {
  PLANNED: 'planned',
  MEETING_CONFIRMED: 'meeting_confirmed',
  HEADING_TO_STATION: 'heading_to_station',
  AT_STATION: 'at_station',
  READY_TO_START: 'ready_to_start',
  JOURNEY_ACTIVE: 'journey_active',
  JOURNEY_COMPLETED: 'journey_completed',
  CANCELLED: 'cancelled',
};

export const PARTICIPANT_STATUS = {
  WAITING: 'waiting',
  HEADING_TO_STATION: 'heading_to_station',
  AT_STATION: 'at_station',
  ON_THE_TRAIN: 'on_the_train',
  CHANGED_PLATFORM: 'changed_platform',
  ARRIVED: 'arrived',
  NEED_HELP: 'need_help',
};

export const PREDEFINED_MEETING_POINTS = [
  'Main Entrance',
  'Ticket Counter / Token Machines',
  'Platform Entrance',
  'Security / Baggage Checking Area',
  'Station Gate 1',
  'Station Gate 2',
  'Station Gate 3',
  'Customer Care Counter',
];

export const PREDEFINED_STATUS_OPTIONS = [
  { id: 'at_station', label: '📍 At Station', icon: '📍' },
  { id: 'waiting', label: '⏳ Waiting', icon: '⏳' },
  { id: 'on_the_train', label: '🚇 On the Train', icon: '🚇' },
  { id: 'changed_platform', label: '🔄 Changed Platform', icon: '🔄' },
  { id: 'arrived', label: '🏁 Arrived', icon: '🏁' },
  { id: 'need_help', label: '🆘 Need Help', icon: '🆘' },
];

export const CANCELLATION_REASONS = [
  'Plans changed',
  'Running late',
  "Couldn't find meeting point",
  "Other person didn't arrive",
  'Safety concern',
  'Other reason',
];

class JourneyModeService {
  async createSession(connectionId) {
    const res = await client.post('/journey-mode/session', { connectionId });
    return res.data;
  }

  async getSession(sessionId) {
    const res = await client.get(`/journey-mode/session/${sessionId}`);
    return res.data;
  }

  async getSessionForConnection(connectionId) {
    try {
      const res = await client.get(`/journey-mode/connection/${connectionId}`);
      return res.data;
    } catch {
      return null;
    }
  }

  async getActiveSessions() {
    try {
      const res = await client.get('/journey-mode/active');
      return res.data.sessions || [];
    } catch {
      return [];
    }
  }

  async setMeetingPoint(sessionId, meetingPoint) {
    const res = await client.post(`/journey-mode/session/${sessionId}/meeting-point`, {
      meetingPoint,
    });
    return res.data;
  }

  async confirmMeetingPoint(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/confirm-meeting-point`);
    return res.data;
  }

  async setMeetingTime(sessionId, meetingTime) {
    const res = await client.post(`/journey-mode/session/${sessionId}/meeting-time`, {
      meetingTime,
    });
    return res.data;
  }

  async confirmMeetingTime(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/confirm-meeting-time`);
    return res.data;
  }

  async markAtStation(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/at-station`);
    return res.data;
  }

  async markReady(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/ready`);
    return res.data;
  }

  async startJourney(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/start`);
    return res.data;
  }

  async updateStatus(sessionId, status) {
    const res = await client.post(`/journey-mode/session/${sessionId}/status`, { status });
    return res.data;
  }

  async completeJourney(sessionId) {
    const res = await client.post(`/journey-mode/session/${sessionId}/complete`);
    return res.data;
  }

  async cancelJourney(sessionId, reason) {
    const res = await client.post(`/journey-mode/session/${sessionId}/cancel`, { reason });
    return res.data;
  }

  // ─── Socket.IO Subscriptions ───

  joinSession(sessionId) {
    const socket = getSocket();
    if (socket && sessionId) {
      socket.emit('journey:join_session', { sessionId });
    }
  }

  leaveSession(sessionId) {
    const socket = getSocket();
    if (socket && sessionId) {
      socket.emit('journey:leave_session', { sessionId });
    }
  }

  subscribeToJourneyEvents(sessionId, onEvent) {
    const socket = getSocket();
    if (!socket) return () => {};

    const handleEvent = (data) => {
      if (data.sessionId === sessionId) {
        onEvent(data);
      }
    };

    socket.on('journey:meeting_point_set', handleEvent);
    socket.on('journey:meeting_point_confirmed', handleEvent);
    socket.on('journey:meeting_time_set', handleEvent);
    socket.on('journey:meeting_time_confirmed', handleEvent);
    socket.on('journey:at_station', handleEvent);
    socket.on('journey:ready', handleEvent);
    socket.on('journey:status_update', handleEvent);
    socket.on('journey:started', handleEvent);
    socket.on('journey:completed', handleEvent);
    socket.on('journey:cancelled', handleEvent);

    return () => {
      socket.off('journey:meeting_point_set', handleEvent);
      socket.off('journey:meeting_point_confirmed', handleEvent);
      socket.off('journey:meeting_time_set', handleEvent);
      socket.off('journey:meeting_time_confirmed', handleEvent);
      socket.off('journey:at_station', handleEvent);
      socket.off('journey:ready', handleEvent);
      socket.off('journey:status_update', handleEvent);
      socket.off('journey:started', handleEvent);
      socket.off('journey:completed', handleEvent);
      socket.off('journey:cancelled', handleEvent);
    };
  }
}

export const journeyModeService = new JourneyModeService();
export default journeyModeService;
