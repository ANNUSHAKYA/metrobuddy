# Metro Buddy — Supabase Schema & Migration Review

**Review Date:** 2026-12-02  
**Target Schema:** [backend/schema.sql](file:///Users/annushakya/metrobuddy/backend/schema.sql)  
**Backend DB Layer Inspected:** [backend/supabaseDb.js](file:///Users/annushakya/metrobuddy/backend/supabaseDb.js), [backend/routes/beta.js](file:///Users/annushakya/metrobuddy/backend/routes/beta.js), [backend/services/analyticsService.js](file:///Users/annushakya/metrobuddy/backend/services/analyticsService.js), [backend/services/storageService.js](file:///Users/annushakya/metrobuddy/backend/services/storageService.js), [backend/data/metroStations.js](file:///Users/annushakya/metrobuddy/backend/data/metroStations.js), [backend/server.js](file:///Users/annushakya/metrobuddy/backend/server.js)  
**Database State:** Existing `public.users` and `public.journeys` tables already exist in Supabase; `connections`, `conversations`, `chat_messages`, `calls`, `notifications`, `metro_stations`, `journey_sessions` (and related tables) are missing.  
**Execution Status:** **No SQL was executed and no connection was made to the production database.**

---

## Executive Verdict

**`backend/schema.sql` is NOT safe to run directly as-is** against your existing Supabase database. While it contains **zero destructive statements** (`DROP`, `TRUNCATE`, `DELETE`), it has:
1. A **PostgreSQL syntax error** on all 21 `CREATE POLICY` statements (`TO service_role FOR ALL` instead of `FOR ALL TO service_role`).
2. **Non-idempotent `CREATE POLICY` statements** (would fail if policies already exist on `users` or `journeys`).
3. **Missing `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`** for existing `users` and `journeys` tables (so `CREATE TABLE IF NOT EXISTS` would skip updating them, causing `idx_journeys_search` or queries to fail if columns differ).
4. **Schema-to-code column mismatches** in `journeys`, `beta_feedback`, `blocked_users`, and `connection_requests`.
5. **No `metro_stations` seed data** in `schema.sql`.

A safe, transactional, idempotent migration script has been created at:  
👉 [backend/migrations/001_production_safe_migration.sql](file:///Users/annushakya/metrobuddy/backend/migrations/001_production_safe_migration.sql)

---

## 1. Statement-by-Statement Audit of `backend/schema.sql`

| Statement Type | Count | Line Numbers / Details | Destructive? | Safe on Existing `users` & `journeys`? |
|---|---|---|---|---|
| `CREATE TABLE IF NOT EXISTS` | **21** | `users`, `otps`, `metro_stations`, `journeys`, `connection_requests`, `connections`, `blocked_users`, `conversations`, `conversation_members`, `chat_messages`, `matches`, `messages`, `journey_sessions`, `journey_participants`, `journey_status_events`, `journey_feedback`, `reports`, `notifications`, `calls`, `analytics_events`, `beta_feedback` (note: comment numbering skips `-- 18.`) | No | **Partial** — skips existing `users` & `journeys` without adding any missing columns. |
| `CREATE INDEX IF NOT EXISTS` | **28** | Lines 64, 78, 79, 96, 117, 129, 151–153, 211, 212, 228, 240, 255, 256, 271, 272, 288, 289, 306–309, 364–366, 379, 380 | No | **Conditional** — line 64 (`idx_journeys_search`) fails if existing `journeys` lacks `departure_station_id`, `destination_station_id`, or `departure_time`. |
| `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` | **21** | Lines 312–330 and 382–383 | No | **Yes** — idempotent in PostgreSQL. |
| `CREATE POLICY` | **21** | Lines 333–351 and 385–386 (`TO service_role FOR ALL USING (true)`) | No | **No** — **invalid PostgreSQL clause order** (`TO` before `FOR ALL` fails with syntax error `42601`) and **not idempotent** (`42710` if policy exists). |
| `DROP` | **0** | None | — | — |
| `TRUNCATE` | **0** | None | — | — |
| `DELETE` | **0** | None (only `ON DELETE CASCADE` / `ON DELETE SET NULL` foreign key rules) | — | — |
| `INSERT` | **0** | None (`metro_stations` has no seed `INSERT` in `schema.sql`) | — | — |
| `TRIGGER` / `FUNCTION` / `EXTENSION` | **0** | None defined in `schema.sql` | — | — |

---

## 2. Duplicate Definitions, Dependencies, Triggers, Functions & Extensions

- **Duplicate Table Definitions:** None in `schema.sql`. (Note: `matches` and `messages` are legacy compatibility tables alongside `connections` and `chat_messages`; both sets are used by `supabaseDb.js`.)
- **Foreign-Key Dependency Order:** In `schema.sql`, all `REFERENCES` targets appear *above* the tables that reference them:
  1. `users` (root)
  2. `journeys` → `users`
  3. `connection_requests` → `users`
  4. `connections` → `users`
  5. `blocked_users` → `users`
  6. `conversations` → `connections`
  7. `conversation_members` → `conversations`, `users`
  8. `chat_messages` → `conversations`, `users`
  9. `journey_sessions` → `connections`, `users`
  10. `journey_participants` → `journey_sessions`, `users`
  11. `journey_status_events` → `journey_sessions`, `users`
  12. `journey_feedback` → `journey_sessions`, `users`
  13. `reports` → `users`, `journey_sessions`, `connections`
  14. `notifications` → `users`
  15. `calls` → `users`, `connections`
  16. `analytics_events` → `users`
  17. `beta_feedback` → `users`
- **ID Type Compatibility Risk (Important Pre-Flight Check):** All tables in `schema.sql` use `TEXT PRIMARY KEY` (because the backend generates IDs such as `String(Date.now())`, `'jrn_...'`, `'conn_...'`, `'commuter_alex_94'`). If your existing `public.users.id` or `public.journeys.id` was created as `UUID` or `BIGINT`, creating foreign keys like `user_one_id TEXT REFERENCES public.users(id)` will fail with `42804` type mismatch. Run the read-only check in Section 6 first to confirm `text` / `varchar`.
- **Triggers / Functions / Extensions:** None required or created.

---

## 3. Existing `users` and `journeys` Table Modifications Needed

Because `users` and `journeys` already exist in your Supabase project, `CREATE TABLE IF NOT EXISTS` leaves their existing definitions untouched. Both tables must safely run `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` to guarantee all backend-queried columns exist without modifying existing rows:

1. **`public.users`:**
   - Ensure columns exist: `phone`, `email`, `anonymous_handle`, `profile_photo_path`, `bio`, `age`, `gender`, `is_deactivated`, `deactivated_at`, `has_onboarded`, `notification_preferences`, `push_token`, `journey_count`, `rating_sum`, `rating_count`, `verification_tier`, `trust_score`, `created_at`.
   - Drop `NOT NULL` on `users.phone` if an older schema had `phone TEXT NOT NULL`, because Metro Buddy supports Email-only authentication (`phone: null`).
2. **`public.journeys`:**
   - Ensure columns exist: `current_location_label`, `current_location_latitude`, `current_location_longitude`, `departure_station_id`, `destination_station_id`, `departure_station`, `destination_station`, `departure_time`, `departure_time_window`, `date`, `status`, `created_at`, `updated_at`.
   - **Critical Fix:** `supabaseDb.js` inserts **both** `departure_station_id` / `destination_station_id` **and** `departure_station` / `destination_station`, whereas `schema.sql` omitted `departure_station` and `destination_station`. The migration adds both columns.

---

## 4. Backend Queries vs. Schema Verification

| Table | Backend Call Sites | Schema Status & Findings |
|---|---|---|
| `users` | `supabaseDb.js` (lines 225, 239, 252, 267, 304, 326, 345, 354, 367, 379, 1989, 2050, 2077, 2087) | All columns covered via `ADD COLUMN IF NOT EXISTS` in migration. |
| `otps` | `supabaseDb.js` (lines 420, 425, 435) | Matches `(phone, otp, created_at)`. |
| `metro_stations` | `server.js` (`/health` check) | Table exists in migration + seeded with all 32 stations from `backend/data/metroStations.js` using `ON CONFLICT (id) DO NOTHING`. |
| `journeys` | `supabaseDb.js` (lines 448, 477, 508, 517, 605) | **Mismatch fixed in migration:** `supabaseDb.js:457-458` inserts `departure_station` & `destination_station` (missing from `schema.sql`). Migration adds both. |
| `connection_requests` | `supabaseDb.js` (lines 574, 788, 806, 875, 898) | **Query warning:** `supabaseDb.js:807` calls `.select('*, journeys(*), users!connection_requests_sender_id_fkey(*)')`. `sender_id` has FK `connection_requests_sender_id_fkey`, **but `journey_id` has no FK to `journeys(id)`** (and `routes/connections.js:55` can pass `'general'`). PostgREST skips/errors on that embedded `journeys(*)` join, and `safeQuery` falls back to `findActiveJourneyByUserId()`. Keeping `journey_id TEXT NOT NULL` without a strict FK preserves `'general'` requests without erroring. |
| `connections` | `supabaseDb.js` (lines 533, 955, 995, 1059, 1474) | All columns match (`user_one_id`, `user_two_id`, `journey_one_id`, `journey_two_id`, `departure_station`, `destination_station`, `meetup_spot`, `status`, `created_at`, `updated_at`). |
| `blocked_users` | `supabaseDb.js` (lines 1082–1099, 1878) | **Fixed:** `blockUser` in `supabaseDb.js` has been updated to insert `{ id: entry.id, blocker_id: blockerId, blocked_id: blockedId }`, matching `unblockUser` (`blocker_id`/`blocked_id`) and the `blocked_users` table schema. |
| `conversations` | `supabaseDb.js` (lines 1106, 1154, 1178, 1300, 1460) | All columns match. |
| `conversation_members` | `supabaseDb.js` (lines 1135, 1205, 1231, 1429) | All columns match. |
| `chat_messages` | `supabaseDb.js` (lines 1275, 1313, 1349, 1362) | All columns and `chat_messages_sender_id_fkey` match. |
| `matches` & `messages` | `supabaseDb.js` (lines 971, 1489, 1514, 1525) | Legacy tables match. |
| `journey_sessions` | `supabaseDb.js` (lines 1567, 1598, 1637, 1701) | All columns match. |
| `journey_participants` | `supabaseDb.js` (lines 1727, 1753, 1784, 1823) | All columns match. |
| `journey_status_events` | `supabaseDb.js` (line 1850) | All columns match. |
| `journey_feedback` | `supabaseDb.js` (line 1966) | All columns match. |
| `reports` | `supabaseDb.js` (line 1916) | All columns match. |
| `notifications` | `supabaseDb.js` (lines 2120, 2142, 2173, 2194, 2210, 2227) | All columns match. |
| `calls` | `supabaseDb.js` (lines 2257, 2279, 2329, 2355) | All columns match. |
| `analytics_events` | `analyticsService.js` (line 71) | All columns match. |
| `beta_feedback` | `routes/beta.js` (lines 100–135) | **Mismatch fixed in migration:** `beta.js` inserts `feedback_text`, `app_version`, `platform`, `os_version` and omits `description` (which was `NOT NULL` in `schema.sql`). Migration adds those 4 columns and makes `description` nullable with `DEFAULT ''`. |
| Storage (`chat-media`) | `storageService.js` (lines 38, 59, 76) | Private bucket (`public: false`) auto-created by backend using `SUPABASE_SERVICE_ROLE_KEY`. |

---

## 5. Metro Station Seed Data

- `backend/schema.sql` contains **no** initial `metro_stations` seed data (`0` `INSERT` statements).
- The migration file [001_production_safe_migration.sql](file:///Users/annushakya/metrobuddy/backend/migrations/001_production_safe_migration.sql) includes all **32 stations** from [backend/data/metroStations.js](file:///Users/annushakya/metrobuddy/backend/data/metroStations.js) using:
  ```sql
  INSERT INTO public.metro_stations (id, name, city, lines, latitude, longitude)
  VALUES (...)
  ON CONFLICT (id) DO NOTHING;
  ```
  Existing rows are never overwritten.

---

## 6. Exact Pre-Flight & Execution Instructions

### Pre-Flight Read-Only Check (Run First in Supabase SQL Editor)
Before running the migration, verify the column types of your existing `users` and `journeys` tables:

```sql
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('users', 'journeys')
ORDER BY table_name, ordinal_position;
```

Confirm that `users.id` and `journeys.id` are `text` (or `character varying`). *(If either is `uuid` or `bigint`, stop and convert/align types before creating foreign keys.)*

Also verify that your existing `users` and `journeys` tables do not have unintended legacy `anon` or `public` RLS policies from prototyping:

```sql
SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'journeys');
```

### Summary Answers

- **Is the current `schema.sql` safe to execute?**  
  **No.** It will fail immediately in PostgreSQL due to invalid `CREATE POLICY` syntax (`TO service_role FOR ALL`), lacks idempotency for existing policies, does not add missing columns to existing `users`/`journeys` tables, and has schema mismatches on `journeys` and `beta_feedback`.
- **Is a separate migration file required?**  
  **Yes.** Use the newly created safe, transactional, idempotent migration file instead of `backend/schema.sql`.
- **Exact SQL file to run in Supabase SQL Editor:**  
  [backend/migrations/001_production_safe_migration.sql](file:///Users/annushakya/metrobuddy/backend/migrations/001_production_safe_migration.sql)
- **Manual steps required:**
  1. *(Recommended)* Take a manual database snapshot/backup in **Supabase Dashboard → Database → Backups** (or export existing `users`/`journeys` rows if on free tier).
  2. Run the two read-only pre-flight `SELECT` queries above to confirm `users.id` and `journeys.id` are `text` and no accidental `anon`/`public` policies exist on `users` or `journeys`.
  3. Paste the full contents of [backend/migrations/001_production_safe_migration.sql](file:///Users/annushakya/metrobuddy/backend/migrations/001_production_safe_migration.sql) into **Supabase Dashboard → SQL Editor** and click **Run**.
  4. Verify in **Storage → Buckets** that `chat-media` exists and is **Private** (`public = false`).
