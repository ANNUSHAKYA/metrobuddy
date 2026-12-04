const db = require('../supabaseDb');
const { getIo } = require('../socket');
const { notifyUser } = require('./notificationService');

class JourneyModeService {
  /**
   * Verify participant membership in a journey session
   */
  async verifySessionMembership(session, userId) {
    if (!session) {
      const err = new Error('Journey session not found');
      err.status = 404;
      throw err;
    }
    if (session.userAId !== userId && session.userBId !== userId) {
      const err = new Error('Access denied. You are not a participant in this journey session.');
      err.status = 403;
      throw err;
    }
    return true;
  }

  /**
   * Enforce that journey session is not cancelled or completed for mutations
   */
  assertSessionActive(session, action = 'modify') {
    if (session.status === 'cancelled') {
      const err = new Error(`Cannot ${action} a cancelled journey session`);
      err.status = 400;
      throw err;
    }
    if (session.status === 'journey_completed') {
      const err = new Error(`Cannot ${action} an already completed journey session`);
      err.status = 400;
      throw err;
    }
  }

  /**
   * Create or get an active journey session for a mutual connection
   */
  async createSession(connectionId, userId) {
    if (!connectionId) {
      const err = new Error('connectionId is required');
      err.status = 400;
      throw err;
    }

    const connection = await db.findConnectionById(connectionId);
    if (!connection) {
      const err = new Error('Connection not found');
      err.status = 404;
      throw err;
    }

    if (connection.userOneId !== userId && connection.userTwoId !== userId) {
      const err = new Error('Access denied. You are not part of this connection.');
      err.status = 403;
      throw err;
    }

    // Check if an active session already exists for this connection
    let session = await db.findJourneySessionByConnectionId(connectionId);
    if (!session || session.status === 'journey_completed' || session.status === 'cancelled') {
      session = await db.createJourneySession({
        connectionId: connection.id,
        userAId: connection.userOneId,
        userBId: connection.userTwoId,
        departureStation: connection.departureStation || 'Millennium City Centre',
        destinationStation: connection.destinationStation || 'Rajiv Chowk',
        journeyDate: new Date().toISOString().split('T')[0],
        plannedDepartureTime: new Date().toISOString(),
        status: 'planned',
      });

      // Create participants for both users
      await db.createJourneyParticipant({
        journeySessionId: session.id,
        userId: connection.userOneId,
        status: 'waiting',
      });

      await db.createJourneyParticipant({
        journeySessionId: session.id,
        userId: connection.userTwoId,
        status: 'waiting',
      });

      await db.createJourneyStatusEvent({
        journeySessionId: session.id,
        userId,
        eventType: 'session_created',
        payload: { connectionId },
      });

      try {
        const io = getIo();
        io.to(`user_${connection.userOneId}`).emit('journey:session_created', { session });
        io.to(`user_${connection.userTwoId}`).emit('journey:session_created', { session });
      } catch {
        // socket optional
      }
    }

    return this.getSession(session.id, userId);
  }

  /**
   * Get full journey session details with participants & buddy profile
   */
  async getSession(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    const participants = await db.findJourneyParticipants(sessionId);
    const myParticipant = participants.find((p) => p.userId === userId) || null;
    const buddyParticipant = participants.find((p) => p.userId !== userId) || null;

    const buddyId = session.userAId === userId ? session.userBId : session.userAId;
    const buddyUser = await db.findUserById(buddyId);
    const connection = await db.findConnectionById(session.connectionId);
    const conv = await db.findConversationByConnectionId(session.connectionId);
    const events = await db.findJourneyStatusEvents(sessionId);

    const isUserA = session.userAId === userId;
    const myMeetingPointConfirmed = isUserA ? session.meetingPointConfirmedA : session.meetingPointConfirmedB;
    const buddyMeetingPointConfirmed = isUserA ? session.meetingPointConfirmedB : session.meetingPointConfirmedA;

    const myMeetingTimeConfirmed = isUserA ? session.meetingTimeConfirmedA : session.meetingTimeConfirmedB;
    const buddyMeetingTimeConfirmed = isUserA ? session.meetingTimeConfirmedB : session.meetingTimeConfirmedA;

    return {
      ...session,
      conversationId: conv?.id || null,
      isUserA,
      myParticipant,
      buddyParticipant,
      myMeetingPointConfirmed,
      buddyMeetingPointConfirmed,
      myMeetingTimeConfirmed,
      buddyMeetingTimeConfirmed,
      buddy: {
        id: buddyUser?.id || buddyId,
        handle: buddyUser?.anonymousHandle || 'Metro Buddy',
        trustScore: buddyUser?.trustScore || 100,
        verificationTier: buddyUser?.verificationTier || 1,
      },
      connection: connection
        ? {
            id: connection.id,
            status: connection.status,
            departureStation: connection.departureStation,
            destinationStation: connection.destinationStation,
          }
        : null,
      events: events.slice(0, 20),
    };
  }

  /**
   * Get session for connection if one exists
   */
  async getSessionForConnection(connectionId, userId) {
    const session = await db.findJourneySessionByConnectionId(connectionId);
    if (!session) return null;
    return this.getSession(session.id, userId);
  }

  /**
   * Get all active journey sessions for a user
   */
  async getActiveSessionsForUser(userId) {
    const sessions = await db.findActiveJourneySessionsForUser(userId);
    const results = [];
    for (const s of sessions) {
      try {
        const full = await this.getSession(s.id, userId);
        results.push(full);
      } catch {
        // ignore
      }
    }
    return results;
  }

  /**
   * Set meeting point (e.g. Main Entrance, Ticket Counter)
   */
  async setMeetingPoint(sessionId, userId, meetingPoint) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    if (session.status === 'journey_completed' || session.status === 'cancelled') {
      const err = new Error(`Cannot change meeting point in status ${session.status}`);
      err.status = 400;
      throw err;
    }

    const isUserA = session.userAId === userId;
    const updates = {
      meetingPoint,
      // Setting a new meeting point automatically confirms it for the author, and resets it for the buddy
      meetingPointConfirmedA: isUserA,
      meetingPointConfirmedB: !isUserA,
    };

    await db.updateJourneySession(sessionId, updates);
    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'meeting_point_set',
      payload: { meetingPoint },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:meeting_point_set', {
        sessionId,
        meetingPoint,
        setBy: userId,
        session: updated,
      });
    } catch {
      // optional
    }

    return updated;
  }

  /**
   * Confirm meeting point
   */
  async confirmMeetingPoint(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);
    this.assertSessionActive(session, 'confirm meeting point on');

    if (!session.meetingPoint) {
      const err = new Error('No meeting point has been set yet');
      err.status = 400;
      throw err;
    }

    const isUserA = session.userAId === userId;
    const updates = {};
    if (isUserA) {
      updates.meetingPointConfirmedA = true;
    } else {
      updates.meetingPointConfirmedB = true;
    }

    const otherConfirmed = isUserA ? session.meetingPointConfirmedB : session.meetingPointConfirmedA;
    if (otherConfirmed) {
      updates.status = 'meeting_confirmed';
    }

    await db.updateJourneySession(sessionId, updates);
    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'meeting_point_confirmed',
      payload: { meetingPoint: session.meetingPoint, bothConfirmed: otherConfirmed },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:meeting_point_confirmed', {
        sessionId,
        userId,
        bothConfirmed: otherConfirmed,
        session: updated,
      });
    } catch {
      // optional
    }

    try {
      const otherUserId = session.userAId === userId ? session.userBId : session.userAId;
      const user = await db.findUserById(userId);
      const buddyName = user?.anonymousHandle || 'Your buddy';
      notifyUser({
        userId: otherUserId,
        type: 'meeting_confirmed',
        title: 'Meeting Confirmed',
        body: `${buddyName} confirmed the meeting point${session.meetingPoint ? ` at ${session.meetingPoint}` : ''}.`,
        referenceType: 'journey',
        referenceId: sessionId,
        metadata: { sessionId, meetingPoint: session.meetingPoint },
      }).catch(() => {});
    } catch {
      // non-blocking
    }

    return updated;
  }

  /**
   * Set meeting time
   */
  async setMeetingTime(sessionId, userId, meetingTime) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);
    this.assertSessionActive(session, 'set meeting time on');

    const isUserA = session.userAId === userId;
    const updates = {
      meetingTime,
      meetingTimeConfirmedA: isUserA,
      meetingTimeConfirmedB: !isUserA,
    };

    await db.updateJourneySession(sessionId, updates);
    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'meeting_time_set',
      payload: { meetingTime },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:meeting_time_set', {
        sessionId,
        meetingTime,
        setBy: userId,
        session: updated,
      });
    } catch {
      // optional
    }

    return updated;
  }

  /**
   * Confirm meeting time
   */
  async confirmMeetingTime(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);
    this.assertSessionActive(session, 'confirm meeting time on');

    const isUserA = session.userAId === userId;
    const updates = {};
    if (isUserA) {
      updates.meetingTimeConfirmedA = true;
    } else {
      updates.meetingTimeConfirmedB = true;
    }

    await db.updateJourneySession(sessionId, updates);
    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'meeting_time_confirmed',
      payload: { meetingTime: session.meetingTime },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:meeting_time_confirmed', {
        sessionId,
        userId,
        session: updated,
      });
    } catch {
      // optional
    }

    return updated;
  }

  /**
   * Mark "I'm at the station"
   */
  async markAtStation(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    const now = new Date().toISOString();
    await db.updateJourneyParticipant(sessionId, userId, {
      status: 'at_station',
      arrivedAtStationAt: now,
    });

    if (session.status === 'planned' || session.status === 'meeting_confirmed') {
      await db.updateJourneySession(sessionId, { status: 'at_station' });
    }

    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'at_station',
      payload: { arrivedAt: now },
    });

    const user = await db.findUserById(userId);
    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:at_station', {
        sessionId,
        userId,
        userHandle: user?.anonymousHandle || 'Metro Buddy',
        session: updated,
      });
      io.to(`journey_session_${sessionId}`).emit('journey:status_update', {
        sessionId,
        userId,
        status: 'at_station',
        session: updated,
      });
    } catch {
      // optional
    }

    try {
      const otherUserId = session.userAId === userId ? session.userBId : session.userAId;
      const buddyName = user?.anonymousHandle || 'Your buddy';
      notifyUser({
        userId: otherUserId,
        type: 'meeting_arrived',
        title: 'Buddy at Station',
        body: `${buddyName} is at the station.`,
        referenceType: 'journey',
        referenceId: sessionId,
        metadata: { sessionId, status: 'at_station' },
      }).catch(() => {});
    } catch {
      // non-blocking
    }

    return updated;
  }

  /**
   * Mark user ready to start journey.
   * If both ready, auto-transitions to 'journey_active'.
   */
  async markReady(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    const now = new Date().toISOString();
    await db.updateJourneyParticipant(sessionId, userId, {
      isReady: true,
      readyAt: now,
    });

    const participants = await db.findJourneyParticipants(sessionId);
    const buddyParticipant = participants.find((p) => p.userId !== userId);

    let bothReady = false;
    if (buddyParticipant && buddyParticipant.isReady) {
      bothReady = true;
      // Start journey!
      await db.updateJourneySession(sessionId, {
        status: 'journey_active',
        startedAt: now,
      });

      await db.createJourneyStatusEvent({
        journeySessionId: sessionId,
        userId,
        eventType: 'journey_started',
        payload: { startedAt: now, autoStarted: true },
      });
    } else {
      await db.updateJourneySession(sessionId, {
        status: 'ready_to_start',
      });
      await db.createJourneyStatusEvent({
        journeySessionId: sessionId,
        userId,
        eventType: 'ready',
        payload: { readyAt: now },
      });
    }

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      if (bothReady) {
        io.to(`journey_session_${sessionId}`).emit('journey:started', {
          sessionId,
          startedAt: now,
          session: updated,
        });
      } else {
        io.to(`journey_session_${sessionId}`).emit('journey:ready', {
          sessionId,
          userId,
          session: updated,
        });
      }
    } catch {
      // optional
    }

    return updated;
  }

  /**
   * Explicitly start journey
   */
  async startJourney(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    if (session.status === 'cancelled') {
      const err = new Error('Cannot start a cancelled journey');
      err.status = 400;
      throw err;
    }

    if (session.status === 'journey_completed') {
      const err = new Error('Journey is already completed');
      err.status = 400;
      throw err;
    }

    if (session.status === 'journey_active') {
      return this.getSession(sessionId, userId);
    }

    const now = new Date().toISOString();
    await db.updateJourneySession(sessionId, {
      status: 'journey_active',
      startedAt: now,
    });

    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'journey_started',
      payload: { startedAt: now, manualStarted: true },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:started', {
        sessionId,
        startedAt: now,
        session: updated,
      });
    } catch {
      // optional
    }

    try {
      const otherUserId = session.userAId === userId ? session.userBId : session.userAId;
      const user = await db.findUserById(userId);
      const buddyName = user?.anonymousHandle || 'Your buddy';
      notifyUser({
        userId: otherUserId,
        type: 'journey_started',
        title: 'Journey Started',
        body: `${buddyName} started the journey. Safe travels!`,
        referenceType: 'journey',
        referenceId: sessionId,
        metadata: { sessionId },
      }).catch(() => {});
    } catch {
      // non-blocking
    }

    return updated;
  }

  /**
   * Update participant status during journey
   */
  async updateParticipantStatus(sessionId, userId, status) {
    const validStatuses = [
      'waiting',
      'heading_to_station',
      'at_station',
      'on_the_train',
      'changed_platform',
      'arrived',
      'need_help',
    ];

    if (!validStatuses.includes(status)) {
      const err = new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
      err.status = 400;
      throw err;
    }

    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);
    this.assertSessionActive(session, 'update status on');

    await db.updateJourneyParticipant(sessionId, userId, { status });
    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'status_update',
      payload: { status },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:status_update', {
        sessionId,
        userId,
        status,
        session: updated,
      });
    } catch {
      // optional
    }

    return updated;
  }

  /**
   * Complete journey
   */
  async completeJourney(sessionId, userId) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    if (session.status === 'cancelled') {
      const err = new Error('Cannot complete a cancelled journey');
      err.status = 400;
      throw err;
    }

    if (session.status === 'journey_completed') {
      return this.getSession(sessionId, userId);
    }

    const now = new Date().toISOString();
    await db.updateJourneySession(sessionId, {
      status: 'journey_completed',
      completedAt: now,
    });

    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'journey_completed',
      payload: { completedAt: now, completedBy: userId },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:completed', {
        sessionId,
        completedAt: now,
        completedBy: userId,
        session: updated,
      });
    } catch {
      // optional
    }

    try {
      const otherUserId = session.userAId === userId ? session.userBId : session.userAId;
      notifyUser({
        userId: otherUserId,
        type: 'journey_completed',
        title: 'Journey Completed',
        body: 'Your journey has been completed. Leave feedback for your buddy!',
        referenceType: 'journey',
        referenceId: sessionId,
        metadata: { sessionId },
      }).catch(() => {});
    } catch {
      // non-blocking
    }

    return updated;
  }

  /**
   * Cancel journey
   */
  async cancelJourney(sessionId, userId, reason) {
    const session = await db.findJourneySessionById(sessionId);
    await this.verifySessionMembership(session, userId);

    if (session.status === 'journey_completed') {
      const err = new Error('Cannot cancel an already completed journey');
      err.status = 400;
      throw err;
    }

    if (session.status === 'cancelled') {
      return this.getSession(sessionId, userId);
    }

    const now = new Date().toISOString();
    await db.updateJourneySession(sessionId, {
      status: 'cancelled',
      cancelledAt: now,
      cancelledBy: userId,
      cancelReason: reason || 'Plans changed',
    });

    await db.createJourneyStatusEvent({
      journeySessionId: sessionId,
      userId,
      eventType: 'journey_cancelled',
      payload: { cancelledAt: now, cancelledBy: userId, reason },
    });

    const updated = await this.getSession(sessionId, userId);

    try {
      const io = getIo();
      io.to(`journey_session_${sessionId}`).emit('journey:cancelled', {
        sessionId,
        cancelledAt: now,
        cancelledBy: userId,
        reason,
        session: updated,
      });
    } catch {
      // optional
    }

    return updated;
  }
}

const journeyModeService = new JourneyModeService();
module.exports = journeyModeService;
