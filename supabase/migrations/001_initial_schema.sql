-- ============================================================================
-- CreaseGuard: Initial PostgreSQL Schema
-- Migration: 001_initial_schema.sql
-- Core principle: THE PLAYER OWNS THE DATA. COACHES CONTRIBUTE WITH PERMISSION.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Custom Enums
CREATE TYPE user_role AS ENUM (
  'bowler',
  'parent',
  'coach',
  'org_admin',
  'platform_admin'
);

CREATE TYPE age_group_type AS ENUM ('U13', 'U15', 'U17', 'U19', 'Senior');
CREATE TYPE bowling_arm_type AS ENUM ('right', 'left');
CREATE TYPE org_type AS ENUM ('school', 'academy', 'club', 'district', 'national');
CREATE TYPE session_type_enum AS ENUM ('match', 'net_practice', 'training', 'academy_session', 'other');
CREATE TYPE session_status_enum AS ENUM ('confirmed', 'awaiting_coach_confirmation', 'corrected');
CREATE TYPE pain_level_enum AS ENUM ('none', 'mild', 'moderate', 'severe');
CREATE TYPE sleep_quality_enum AS ENUM ('good', 'average', 'poor');
CREATE TYPE readiness_status_enum AS ENUM ('green', 'amber', 'red');
CREATE TYPE access_request_status_enum AS ENUM (
  'pending_player',
  'pending_parent',
  'approved',
  'rejected',
  'revoked'
);
CREATE TYPE alert_severity_enum AS ENUM ('info', 'warning', 'critical');

-- 1. profiles (1:1 with auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'bowler',
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'si', 'ta')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. organisations
CREATE TABLE organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type org_type NOT NULL,
  district TEXT,
  province TEXT,
  country TEXT NOT NULL DEFAULT 'Sri Lanka',
  contact_email TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'community' CHECK (subscription_tier IN ('community', 'school', 'academy_pro')),
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. organisation_members
CREATE TABLE organisation_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL CHECK (member_role IN ('admin', 'coach', 'staff')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organisation_id, profile_id)
);

-- 4. player_passports (Player-owned central bowling passport)
CREATE TABLE player_passports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  passport_code TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(8), 'hex'),
  qr_token TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  date_of_birth DATE NOT NULL,
  batting_style TEXT,
  bowling_style TEXT NOT NULL DEFAULT 'Fast',
  bowling_arm bowling_arm_type NOT NULL DEFAULT 'right',
  primary_organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  guideline_pack_code TEXT NOT NULL DEFAULT 'ECB_JUNIOR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. guardians (Parent/guardian links for under-18 players)
CREATE TABLE guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  guardian_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent',
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, guardian_profile_id)
);

-- 6. squads
CREATE TABLE squads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  age_group age_group_type NOT NULL,
  season TEXT NOT NULL DEFAULT '2026',
  coach_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. squad_players
CREATE TABLE squad_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  added_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (squad_id, player_id)
);

-- 8. coach_access_requests
CREATE TABLE coach_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  coach_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  requested_view BOOLEAN NOT NULL DEFAULT TRUE,
  requested_log BOOLEAN NOT NULL DEFAULT TRUE,
  status access_request_status_enum NOT NULL DEFAULT 'pending_player',
  player_decision_at TIMESTAMPTZ,
  parent_decision_at TIMESTAMPTZ,
  parent_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. player_consents (Active consent records governing every protected read/write)
CREATE TABLE player_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  coach_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  request_id UUID REFERENCES coach_access_requests(id) ON DELETE SET NULL,
  can_view BOOLEAN NOT NULL DEFAULT TRUE,
  can_log BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by_player_at TIMESTAMPTZ,
  approved_by_parent_at TIMESTAMPTZ,
  approved_by_parent_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_active_player_consent
  ON player_consents (player_id, coach_profile_id, organisation_id)
  WHERE revoked_at IS NULL;

-- 10. sessions (Combined cross-organisation bowling workload)
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_mutation_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  logged_by_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  session_date DATE NOT NULL,
  session_type session_type_enum NOT NULL,
  deliveries INTEGER NOT NULL CHECK (deliveries >= 0 AND deliveries <= 600),
  overs_display TEXT,
  effort_rating INTEGER NOT NULL CHECK (effort_rating BETWEEN 1 AND 10),
  notes TEXT,
  status session_status_enum NOT NULL DEFAULT 'confirmed',
  confirmed_by_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  original_deliveries INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_player_date ON sessions (player_id, session_date DESC);
CREATE INDEX idx_sessions_org ON sessions (organisation_id, session_date DESC);

-- 11. check_ins (20-second pre-session pain & fatigue check-in)
CREATE TABLE check_ins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_mutation_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lower_back_pain pain_level_enum NOT NULL,
  muscle_soreness pain_level_enum NOT NULL,
  sleep_quality sleep_quality_enum NOT NULL,
  fatigue_level INTEGER CHECK (fatigue_level BETWEEN 1 AND 10),
  while_bowling BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_check_ins_player_time ON check_ins (player_id, recorded_at DESC);

-- 12. guideline_packs
CREATE TABLE guideline_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  version TEXT NOT NULL,
  effective_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. guideline_rules
CREATE TABLE guideline_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_id UUID NOT NULL REFERENCES guideline_packs(id) ON DELETE CASCADE,
  age_group age_group_type NOT NULL,
  max_overs_per_spell INTEGER,
  max_overs_per_day INTEGER,
  max_balls_per_day INTEGER,
  max_bowling_days_per_week INTEGER,
  min_rest_days_after_spell INTEGER,
  rest_requirements TEXT NOT NULL,
  amber_threshold_pct INTEGER NOT NULL DEFAULT 80 CHECK (amber_threshold_pct BETWEEN 50 AND 99),
  UNIQUE (pack_id, age_group)
);

-- 14. workload_summaries (Materialized/cached daily snapshot per player)
CREATE TABLE workload_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  summary_date DATE NOT NULL,
  daily_balls INTEGER NOT NULL DEFAULT 0,
  rolling_7d_balls INTEGER NOT NULL DEFAULT 0,
  rolling_7d_bowling_days INTEGER NOT NULL DEFAULT 0,
  consecutive_bowling_days INTEGER NOT NULL DEFAULT 0,
  rolling_28d_balls INTEGER NOT NULL DEFAULT 0,
  acwr_ratio NUMERIC(5,2),
  acwr_sufficient_data BOOLEAN NOT NULL DEFAULT FALSE,
  readiness_status readiness_status_enum NOT NULL DEFAULT 'green',
  readiness_reason TEXT NOT NULL DEFAULT '',
  suggested_max_additional_balls INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, summary_date)
);

-- 15. readiness_alerts
CREATE TABLE readiness_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('back_pain_stop', 'workload_red', 'workload_amber', 'rest_required')),
  severity alert_severity_enum NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_medical_red_flag BOOLEAN NOT NULL DEFAULT FALSE,
  triggered_by_check_in_id UUID REFERENCES check_ins(id) ON DELETE SET NULL,
  triggered_by_session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  acknowledged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_player ON readiness_alerts (player_id, created_at DESC);

-- 16. action_analyses (MediaPipe PhoneCam Action Check metadata ONLY — no raw video)
CREATE TABLE action_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  coach_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
  fps NUMERIC(5,2),
  back_foot_contact_ms INTEGER,
  front_foot_contact_ms INTEGER,
  ball_release_ms INTEGER,
  phase_detection_source TEXT NOT NULL DEFAULT 'estimated' CHECK (phase_detection_source IN ('estimated', 'coach_confirmed')),
  shoulder_alignment_deg NUMERIC(5,2),
  hip_alignment_deg NUMERIC(5,2),
  front_knee_angle_deg NUMERIC(5,2),
  trunk_lean_deg NUMERIC(5,2),
  observations TEXT,
  coach_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  video_shared_explicitly BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  player_id UUID REFERENCES player_passports(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'access_request',
    'access_approved',
    'access_revoked',
    'critical_back_pain',
    'workload_warning',
    'weekly_summary'
  )),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  delivery_channel TEXT NOT NULL DEFAULT 'in_app' CHECK (delivery_channel IN ('in_app', 'web_push', 'email')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_recipient ON notifications (recipient_profile_id, created_at DESC);

-- 18. audit_logs (Consent changes, session corrections, alert acknowledgements)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
