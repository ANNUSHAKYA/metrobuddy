-- ─── Metro Buddy Supabase Database Schema ───────────────────
-- Execute this SQL script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/lohcbdstvuqwcttzkzqf/sql

-- 1. Users Table
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE,
  email TEXT UNIQUE,
  anonymous_handle TEXT,
  profile_photo_path TEXT,
  bio TEXT,
  age INTEGER,
  gender TEXT,
  is_deactivated BOOLEAN DEFAULT FALSE,
  deactivated_at TIMESTAMPTZ,
  has_onboarded BOOLEAN DEFAULT FALSE,
  notification_preferences JSONB DEFAULT '{"connection_requests":true,"matches":true,"messages":true,"journey_updates":true,"safety":true}',
  push_token TEXT,
  journey_count INTEGER DEFAULT 0,
  rating_sum INTEGER DEFAULT 0,
  rating_count INTEGER DEFAULT 0,
  verification_tier INTEGER DEFAULT 1,
  trust_score INTEGER DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. OTPs Table
CREATE TABLE IF NOT EXISTS public.otps (
  phone TEXT PRIMARY KEY,
  otp TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Metro Stations Table
CREATE TABLE IF NOT EXISTS public.metro_stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  lines JSONB NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Journeys Table (Enhanced for Real Matching)
CREATE TABLE IF NOT EXISTS public.journeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  current_location_label TEXT,
  current_location_latitude DOUBLE PRECISION,
  current_location_longitude DOUBLE PRECISION,
  departure_station_id TEXT NOT NULL,
  destination_station_id TEXT NOT NULL,
  departure_time TIMESTAMPTZ NOT NULL,
  departure_time_window JSONB,
  date TEXT,
  status TEXT DEFAULT 'searching', -- 'searching', 'matched', 'active', 'completed', 'cancelled'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast journey matching queries
CREATE INDEX IF NOT EXISTS idx_journeys_search ON public.journeys (status, departure_station_id, destination_station_id, departure_time);

-- 5. Connection Requests Table
CREATE TABLE IF NOT EXISTS public.connection_requests (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_id TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- 'pending', 'accepted', 'rejected', 'cancelled'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_pending_request UNIQUE (sender_id, receiver_id, journey_id)
);

CREATE INDEX IF NOT EXISTS idx_conn_req_receiver ON public.connection_requests (receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_conn_req_sender ON public.connection_requests (sender_id, status);

-- 6. Mutual Connections Table (Active Metro Buddies)
CREATE TABLE IF NOT EXISTS public.connections (
  id TEXT PRIMARY KEY,
  user_one_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_two_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_one_id TEXT,
  journey_two_id TEXT,
  departure_station TEXT,
  destination_station TEXT,
  meetup_spot TEXT,
  status TEXT DEFAULT 'active', -- 'active', 'ended', 'blocked'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connections_users ON public.connections (user_one_id, user_two_id, status);

-- 7. Blocked Users Table
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id TEXT PRIMARY KEY,
  blocker_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id)
);

-- 8. Conversations Table (1-to-1 Metro Buddy Chats)
CREATE TABLE IF NOT EXISTS public.conversations (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'active', -- 'active', 'ended', 'blocked'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_conversation_connection UNIQUE (connection_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_conn ON public.conversations (connection_id, status);

-- 9. Conversation Members Table
CREATE TABLE IF NOT EXISTS public.conversation_members (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ DEFAULT NOW(),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_conversation_member UNIQUE (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON public.conversation_members (user_id, conversation_id);

-- 10. Chat Messages Table (Supports Text, Voice, Photo, Video, View-Once)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message_type TEXT DEFAULT 'text', -- 'text', 'voice', 'image', 'video', 'view_once_image', 'view_once_video'
  content TEXT,
  media_storage_path TEXT,
  file_size INTEGER,
  duration INTEGER, -- duration in seconds for voice notes and videos
  mime_type TEXT,
  thumbnail_path TEXT,
  view_once_consumed_at TIMESTAMPTZ,
  view_once_consumed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'sent', -- 'sending', 'sent', 'delivered', 'read'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_chat_msgs_conv_created ON public.chat_messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_msgs_sender ON public.chat_messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_chat_msgs_type ON public.chat_messages (message_type);

-- 11. Legacy Matches & Messages Table (Preserved for backwards compatibility)
CREATE TABLE IF NOT EXISTS public.matches (
  id TEXT PRIMARY KEY,
  user1_id TEXT NOT NULL,
  user1_handle TEXT,
  user2_id TEXT NOT NULL,
  user2_handle TEXT,
  journey1_id TEXT,
  journey2_id TEXT,
  departure_station TEXT NOT NULL,
  destination_station TEXT NOT NULL,
  meetup_spot TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  type TEXT NOT NULL,
  content TEXT,
  media_url TEXT,
  view_once BOOLEAN DEFAULT FALSE,
  is_opened BOOLEAN DEFAULT FALSE,
  duration INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Journey Sessions Table (Active Journey Mode & Meeting Coordination)
CREATE TABLE IF NOT EXISTS public.journey_sessions (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  user_a_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_b_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  departure_station TEXT NOT NULL,
  destination_station TEXT NOT NULL,
  journey_date TEXT,
  planned_departure_time TIMESTAMPTZ,
  meeting_point TEXT,
  meeting_point_confirmed_a BOOLEAN DEFAULT FALSE,
  meeting_point_confirmed_b BOOLEAN DEFAULT FALSE,
  meeting_time TIMESTAMPTZ,
  meeting_time_confirmed_a BOOLEAN DEFAULT FALSE,
  meeting_time_confirmed_b BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'planned', -- 'planned', 'meeting_confirmed', 'heading_to_station', 'at_station', 'ready_to_start', 'journey_active', 'journey_completed', 'cancelled'
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancelled_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  cancel_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_session_connection UNIQUE (connection_id)
);

CREATE INDEX IF NOT EXISTS idx_journey_sessions_conn ON public.journey_sessions (connection_id, status);
CREATE INDEX IF NOT EXISTS idx_journey_sessions_users ON public.journey_sessions (user_a_id, user_b_id, status);

-- 13. Journey Participants Table
CREATE TABLE IF NOT EXISTS public.journey_participants (
  id TEXT PRIMARY KEY,
  journey_session_id TEXT NOT NULL REFERENCES public.journey_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'waiting', -- 'waiting', 'heading_to_station', 'at_station', 'on_the_train', 'changed_platform', 'arrived', 'need_help'
  is_ready BOOLEAN DEFAULT FALSE,
  ready_at TIMESTAMPTZ,
  arrived_at_station_at TIMESTAMPTZ,
  last_status_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_session_participant UNIQUE (journey_session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_journey_participants_session ON public.journey_participants (journey_session_id, user_id);

-- 14. Journey Status Events Table
CREATE TABLE IF NOT EXISTS public.journey_status_events (
  id TEXT PRIMARY KEY,
  journey_session_id TEXT NOT NULL REFERENCES public.journey_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journey_status_events_session ON public.journey_status_events (journey_session_id, created_at DESC);

-- 15. Journey Feedback Table (Ratings & Tags)
CREATE TABLE IF NOT EXISTS public.journey_feedback (
  id TEXT PRIMARY KEY,
  journey_session_id TEXT NOT NULL REFERENCES public.journey_sessions(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags JSONB,
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_journey_feedback UNIQUE (journey_session_id, from_user_id)
);

CREATE INDEX IF NOT EXISTS idx_feedback_to_user ON public.journey_feedback (to_user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_session ON public.journey_feedback (journey_session_id);

-- 16. Reports Table (Safety Reports)
CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY,
  reporter_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reported_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_session_id TEXT REFERENCES public.journey_sessions(id) ON DELETE SET NULL,
  connection_id TEXT REFERENCES public.connections(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'OPEN', -- 'OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_reported ON public.reports (reported_user_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports (reporter_user_id);

-- 17. Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- 'match', 'connection_request', 'connection_accepted', 'message', 'media', 'meeting_confirmed', 'meeting_arrived', 'journey_started', 'journey_completed', 'safety_block', 'system'
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reference_type TEXT, -- 'chat', 'connection', 'journey', 'match', 'safety'
  reference_id TEXT,
  metadata JSONB,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);

-- 19. Calls Table (1-to-1 Voice & Video Calling)
CREATE TABLE IF NOT EXISTS public.calls (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  connection_id TEXT REFERENCES public.connections(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'VOICE', -- 'VOICE', 'VIDEO'
  status TEXT NOT NULL DEFAULT 'INITIATED', -- 'INITIATED', 'RINGING', 'ANSWERED', 'DECLINED', 'MISSED', 'BUSY', 'FAILED', 'ENDED'
  started_at TIMESTAMPTZ DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration INTEGER DEFAULT 0, -- in seconds
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calls_caller ON public.calls (caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_receiver ON public.calls (receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_conn ON public.calls (connection_id);
CREATE INDEX IF NOT EXISTS idx_calls_status ON public.calls (status);

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metro_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connection_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;

-- Allow full service role access strictly for backend API (backend API uses service_role key)
CREATE POLICY "Allow service role full access users" ON public.users TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access otps" ON public.otps TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access metro_stations" ON public.metro_stations TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access journeys" ON public.journeys TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access connection_requests" ON public.connection_requests TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access connections" ON public.connections TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access blocked_users" ON public.blocked_users TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access conversations" ON public.conversations TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access conversation_members" ON public.conversation_members TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access chat_messages" ON public.chat_messages TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access matches" ON public.matches TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access messages" ON public.messages TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access journey_sessions" ON public.journey_sessions TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access journey_participants" ON public.journey_participants TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access journey_status_events" ON public.journey_status_events TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access journey_feedback" ON public.journey_feedback TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access reports" ON public.reports TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access notifications" ON public.notifications TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access calls" ON public.calls TO service_role FOR ALL USING (true);

-- 20. Analytics Events Table (Privacy-Preserving Funnel & Telemetry)
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  session_id TEXT,
  platform TEXT DEFAULT 'android',
  properties JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_event_type ON public.analytics_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_user ON public.analytics_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_created ON public.analytics_events (created_at DESC);

-- 21. Beta Feedback & Bug Reports Table
CREATE TABLE IF NOT EXISTS public.beta_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  category TEXT NOT NULL, -- 'Bug', 'Suggestion', 'Matching issue', 'Safety concern', 'Other'
  description TEXT NOT NULL,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_feedback_user ON public.beta_feedback (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_beta_feedback_category ON public.beta_feedback (category);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beta_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow service role full access analytics_events" ON public.analytics_events TO service_role FOR ALL USING (true);
CREATE POLICY "Allow service role full access beta_feedback" ON public.beta_feedback TO service_role FOR ALL USING (true);


