-- ============================================================================
-- Metro Buddy — Safe, Idempotent Production Migration SQL
-- ============================================================================
-- Purpose:
--   Safely upgrade an existing Supabase database (which already contains
--   `public.users` and `public.journeys`) to match all backend queries
--   without dropping, truncating, deleting, or overwriting existing data.
--
-- Pre-flight requirement:
--   Verify in Supabase SQL Editor that existing `public.users.id` and
--   `public.journeys.id` are `text` (or `character varying`). See
--   SUPABASE_MIGRATION_REVIEW.md for the read-only pre-flight query.
--
-- Safety guarantees:
--   * Zero DROP, TRUNCATE, DELETE, or destructive UPDATE statements.
--   * Uses CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS,
--     CREATE INDEX IF NOT EXISTS, and ON CONFLICT DO NOTHING.
--   * Fixes PostgreSQL RLS policy syntax (`FOR ALL TO service_role`) and wraps
--     policy creation in idempotent pg_policies checks.
--   * Wrapped in a transaction (BEGIN ... COMMIT).
-- ============================================================================

BEGIN;

-- ─── 1. Users Table (Ensure exists + safely backfill any missing columns) ─────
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
  notification_preferences JSONB DEFAULT '{"connection_requests":true,"matches":true,"messages":true,"journey_updates":true,"safety":true}'::jsonb,
  push_token TEXT,
  journey_count INTEGER DEFAULT 0,
  rating_sum INTEGER DEFAULT 0,
  rating_count INTEGER DEFAULT 0,
  verification_tier INTEGER DEFAULT 1,
  trust_score INTEGER DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS anonymous_handle TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS profile_photo_path TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS age INTEGER;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS has_onboarded BOOLEAN DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{"connection_requests":true,"matches":true,"messages":true,"journey_updates":true,"safety":true}'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS push_token TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS journey_count INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS rating_sum INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS rating_count INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS verification_tier INTEGER DEFAULT 1;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS trust_score INTEGER DEFAULT 100;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- Ensure email-only sign-ups are permitted even if an older users table set phone NOT NULL
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'phone'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.users ALTER COLUMN phone DROP NOT NULL;
  END IF;
END $$;

-- ─── 2. OTPs Table ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.otps (
  phone TEXT PRIMARY KEY,
  otp TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── 3. Metro Stations Table + Idempotent Seed Data ──────────────────────────
CREATE TABLE IF NOT EXISTS public.metro_stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  lines JSONB NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.metro_stations (id, name, city, lines, latitude, longitude) VALUES
  ('millennium_city_centre', 'Millennium City Centre', 'Gurugram', '["yellow"]'::jsonb, 28.4593, 77.0725),
  ('iffco_chowk', 'IFFCO Chowk', 'Gurugram', '["yellow"]'::jsonb, 28.4721, 77.0726),
  ('mg_road', 'MG Road', 'Gurugram', '["yellow"]'::jsonb, 28.4797, 77.0801),
  ('sikanderpur', 'Sikanderpur', 'Gurugram', '["yellow"]'::jsonb, 28.4818, 77.0927),
  ('guru_dronacharya', 'Guru Dronacharya', 'Gurugram', '["yellow"]'::jsonb, 28.4944, 77.1017),
  ('arjan_garh', 'Arjan Garh', 'Delhi', '["yellow"]'::jsonb, 28.4807, 77.1264),
  ('chhatarpur', 'Chhatarpur', 'Delhi', '["yellow"]'::jsonb, 28.5065, 77.1742),
  ('qutab_minar', 'Qutab Minar', 'Delhi', '["yellow"]'::jsonb, 28.5133, 77.1860),
  ('saket', 'Saket', 'Delhi', '["yellow"]'::jsonb, 28.5204, 77.2014),
  ('malviya_nagar', 'Malviya Nagar', 'Delhi', '["yellow"]'::jsonb, 28.5282, 77.2065),
  ('hauz_khas', 'Hauz Khas', 'Delhi', '["yellow","magenta"]'::jsonb, 28.5432, 77.2066),
  ('green_park', 'Green Park', 'Delhi', '["yellow"]'::jsonb, 28.5588, 77.2064),
  ('aiims', 'AIIMS', 'Delhi', '["yellow"]'::jsonb, 28.5686, 77.2078),
  ('dilli_haat_ina', 'Dilli Haat - INA', 'Delhi', '["yellow","pink"]'::jsonb, 28.5744, 77.2098),
  ('central_secretariat', 'Central Secretariat', 'Delhi', '["yellow","violet"]'::jsonb, 28.6148, 77.2119),
  ('patel_chowk', 'Patel Chowk', 'Delhi', '["yellow"]'::jsonb, 28.6231, 77.2144),
  ('rajiv_chowk', 'Rajiv Chowk', 'Delhi', '["yellow","blue"]'::jsonb, 28.6328, 77.2195),
  ('barakhamba_road', 'Barakhamba Road', 'Delhi', '["blue"]'::jsonb, 28.6305, 77.2274),
  ('mandi_house', 'Mandi House', 'Delhi', '["blue","violet"]'::jsonb, 28.6258, 77.2342),
  ('new_delhi', 'New Delhi', 'Delhi', '["yellow","orange"]'::jsonb, 28.6431, 77.2224),
  ('chandni_chowk', 'Chandni Chowk', 'Delhi', '["yellow"]'::jsonb, 28.6578, 77.2304),
  ('kashmere_gate', 'Kashmere Gate', 'Delhi', '["red","yellow","violet"]'::jsonb, 28.6675, 77.2285),
  ('vishwavidyalaya', 'Vishwavidyalaya', 'Delhi', '["yellow"]'::jsonb, 28.6946, 77.2144),
  ('karol_bagh', 'Karol Bagh', 'Delhi', '["blue"]'::jsonb, 28.6441, 77.1904),
  ('rajouri_garden', 'Rajouri Garden', 'Delhi', '["blue","pink"]'::jsonb, 28.6493, 77.1228),
  ('janakpuri_west', 'Janakpuri West', 'Delhi', '["blue","magenta"]'::jsonb, 28.6294, 77.0778),
  ('noida_sector_18', 'Noida Sector 18', 'Noida', '["blue"]'::jsonb, 28.5708, 77.3261),
  ('botanical_garden', 'Botanical Garden', 'Noida', '["blue","magenta"]'::jsonb, 28.5641, 77.3343),
  ('noida_electronic_city', 'Noida Electronic City', 'Noida', '["blue"]'::jsonb, 28.6277, 77.3734),
  ('lajpat_nagar', 'Lajpat Nagar', 'Delhi', '["violet","pink"]'::jsonb, 28.5707, 77.2374),
  ('kalkaji_mandir', 'Kalkaji Mandir', 'Delhi', '["violet","magenta"]'::jsonb, 28.5497, 77.2588),
  ('nehru_place', 'Nehru Place', 'Delhi', '["violet"]'::jsonb, 28.5516, 77.2519)
ON CONFLICT (id) DO NOTHING;

-- ─── 4. Journeys Table (Ensure exists + add missing columns safely) ─────────
CREATE TABLE IF NOT EXISTS public.journeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  current_location_label TEXT,
  current_location_latitude DOUBLE PRECISION,
  current_location_longitude DOUBLE PRECISION,
  departure_station_id TEXT,
  destination_station_id TEXT,
  departure_station TEXT,
  destination_station TEXT,
  departure_time TIMESTAMPTZ,
  departure_time_window JSONB,
  date TEXT,
  status TEXT DEFAULT 'searching',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add columns required by backend/supabaseDb.js if an older journeys table already exists
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS current_location_label TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS current_location_latitude DOUBLE PRECISION;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS current_location_longitude DOUBLE PRECISION;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS departure_station_id TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS destination_station_id TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS departure_station TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS destination_station TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS departure_time TIMESTAMPTZ;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS departure_time_window JSONB;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS date TEXT;
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'searching';
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.journeys ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_journeys_search
  ON public.journeys (status, departure_station_id, destination_station_id, departure_time);
CREATE INDEX IF NOT EXISTS idx_journeys_user_status
  ON public.journeys (user_id, status);

-- ─── 5. Connection Requests Table ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.connection_requests (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_id TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_pending_request UNIQUE (sender_id, receiver_id, journey_id)
);

CREATE INDEX IF NOT EXISTS idx_conn_req_receiver ON public.connection_requests (receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_conn_req_sender ON public.connection_requests (sender_id, status);

-- ─── 6. Mutual Connections Table ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.connections (
  id TEXT PRIMARY KEY,
  user_one_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_two_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_one_id TEXT,
  journey_two_id TEXT,
  departure_station TEXT,
  destination_station TEXT,
  meetup_spot TEXT,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connections_users ON public.connections (user_one_id, user_two_id, status);

-- ─── 7. Blocked Users Table ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id TEXT PRIMARY KEY DEFAULT ('blk_' || md5(random()::text || clock_timestamp()::text)),
  blocker_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id)
);

-- ─── 8. Conversations Table ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.conversations (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_conversation_connection UNIQUE (connection_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_conn ON public.conversations (connection_id, status);

-- ─── 9. Conversation Members Table ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.conversation_members (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ DEFAULT NOW(),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_conversation_member UNIQUE (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON public.conversation_members (user_id, conversation_id);

-- ─── 10. Chat Messages Table ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message_type TEXT DEFAULT 'text',
  content TEXT,
  media_storage_path TEXT,
  file_size INTEGER,
  duration INTEGER,
  mime_type TEXT,
  thumbnail_path TEXT,
  view_once_consumed_at TIMESTAMPTZ,
  view_once_consumed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'sent',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_chat_msgs_conv_created ON public.chat_messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_msgs_sender ON public.chat_messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_chat_msgs_type ON public.chat_messages (message_type);

-- ─── 11. Legacy Matches & Messages Tables (Backwards Compatibility) ──────────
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

-- ─── 12. Journey Sessions Table ───────────────────────────────────────────────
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
  status TEXT DEFAULT 'planned',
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

-- ─── 13. Journey Participants Table ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.journey_participants (
  id TEXT PRIMARY KEY,
  journey_session_id TEXT NOT NULL REFERENCES public.journey_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'waiting',
  is_ready BOOLEAN DEFAULT FALSE,
  ready_at TIMESTAMPTZ,
  arrived_at_station_at TIMESTAMPTZ,
  last_status_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_session_participant UNIQUE (journey_session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_journey_participants_session ON public.journey_participants (journey_session_id, user_id);

-- ─── 14. Journey Status Events Table ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.journey_status_events (
  id TEXT PRIMARY KEY,
  journey_session_id TEXT NOT NULL REFERENCES public.journey_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journey_status_events_session ON public.journey_status_events (journey_session_id, created_at DESC);

-- ─── 15. Journey Feedback Table ───────────────────────────────────────────────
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

-- ─── 16. Safety Reports Table ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY,
  reporter_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reported_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  journey_session_id TEXT REFERENCES public.journey_sessions(id) ON DELETE SET NULL,
  connection_id TEXT REFERENCES public.connections(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'OPEN',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_reported ON public.reports (reported_user_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports (reporter_user_id);

-- ─── 17. Notifications Table ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  metadata JSONB,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);

-- ─── 18. Calls Table (1-to-1 Voice & Video Calling) ───────────────────────────
CREATE TABLE IF NOT EXISTS public.calls (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  connection_id TEXT REFERENCES public.connections(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'VOICE',
  status TEXT NOT NULL DEFAULT 'INITIATED',
  started_at TIMESTAMPTZ DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calls_caller ON public.calls (caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_receiver ON public.calls (receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_conn ON public.calls (connection_id);
CREATE INDEX IF NOT EXISTS idx_calls_status ON public.calls (status);

-- ─── 19. Analytics Events Table ───────────────────────────────────────────────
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

-- ─── 20. Beta Feedback Table (Aligned with backend/routes/beta.js) ────────────
CREATE TABLE IF NOT EXISTS public.beta_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  feedback_text TEXT,
  description TEXT DEFAULT '',
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  app_version TEXT,
  platform TEXT,
  os_version TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.beta_feedback ADD COLUMN IF NOT EXISTS feedback_text TEXT;
ALTER TABLE public.beta_feedback ADD COLUMN IF NOT EXISTS app_version TEXT;
ALTER TABLE public.beta_feedback ADD COLUMN IF NOT EXISTS platform TEXT;
ALTER TABLE public.beta_feedback ADD COLUMN IF NOT EXISTS os_version TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'beta_feedback'
      AND column_name = 'description'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.beta_feedback ALTER COLUMN description DROP NOT NULL;
    ALTER TABLE public.beta_feedback ALTER COLUMN description SET DEFAULT '';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_beta_feedback_user ON public.beta_feedback (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_beta_feedback_category ON public.beta_feedback (category);

-- ─── 21. Enable Row Level Security (RLS) & Idempotent Service-Role Policies ──
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
  tables TEXT[] := ARRAY[
    'users',
    'otps',
    'metro_stations',
    'journeys',
    'connection_requests',
    'connections',
    'blocked_users',
    'conversations',
    'conversation_members',
    'chat_messages',
    'matches',
    'messages',
    'journey_sessions',
    'journey_participants',
    'journey_status_events',
    'journey_feedback',
    'reports',
    'notifications',
    'calls',
    'analytics_events',
    'beta_feedback'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    pol := format('Allow service role full access %s', tbl);

    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = tbl
        AND policyname = pol
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        pol,
        tbl
      );
    END IF;
  END LOOP;
END $$;

COMMIT;
