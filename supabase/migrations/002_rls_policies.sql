-- ============================================================================
-- CreaseGuard: Row Level Security (RLS) & Consent Enforcement
-- Migration: 002_rls_policies.sql
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_passports ENABLE ROW LEVEL SECURITY;
ALTER TABLE guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE squad_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE guideline_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE guideline_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE workload_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE readiness_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Security Definer Helper Functions
CREATE OR REPLACE FUNCTION is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'platform_admin'
  );
$$;

CREATE OR REPLACE FUNCTION is_player_owner(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM player_passports
    WHERE id = p_player_id AND profile_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_player_guardian(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM guardians
    WHERE player_id = p_player_id AND guardian_profile_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_player_under_18(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM player_passports
    WHERE id = p_player_id
      AND date_of_birth > (CURRENT_DATE - INTERVAL '18 years')
  );
$$;

CREATE OR REPLACE FUNCTION has_coach_view_consent(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM player_consents pc
    WHERE pc.player_id = p_player_id
      AND pc.coach_profile_id = auth.uid()
      AND pc.revoked_at IS NULL
      AND pc.can_view = TRUE
      AND pc.approved_by_player_at IS NOT NULL
      AND (
        NOT is_player_under_18(p_player_id)
        OR pc.approved_by_parent_at IS NOT NULL
      )
  );
$$;

CREATE OR REPLACE FUNCTION has_coach_log_consent(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM player_consents pc
    WHERE pc.player_id = p_player_id
      AND pc.coach_profile_id = auth.uid()
      AND pc.revoked_at IS NULL
      AND pc.can_log = TRUE
      AND pc.approved_by_player_at IS NOT NULL
      AND (
        NOT is_player_under_18(p_player_id)
        OR pc.approved_by_parent_at IS NOT NULL
      )
  );
$$;

CREATE OR REPLACE FUNCTION is_org_admin(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organisation_members
    WHERE organisation_id = p_org_id
      AND profile_id = auth.uid()
      AND member_role = 'admin'
      AND status = 'active'
  );
$$;

-- ============================================================================
-- PROFILES
-- ============================================================================
CREATE POLICY "profiles_select_self_or_admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR is_platform_admin());

CREATE POLICY "profiles_insert_self" ON profiles
  FOR INSERT WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_self" ON profiles
  FOR UPDATE USING (id = auth.uid() OR is_platform_admin())
  WITH CHECK (id = auth.uid() OR is_platform_admin());

-- ============================================================================
-- ORGANISATIONS & MEMBERS
-- ============================================================================
CREATE POLICY "organisations_select_authenticated" ON organisations
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "organisations_insert_coach_or_admin" ON organisations
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "organisations_update_org_admin" ON organisations
  FOR UPDATE USING (is_org_admin(id) OR is_platform_admin());

CREATE POLICY "org_members_select" ON organisation_members
  FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR is_org_admin(organisation_id)
    OR is_platform_admin()
  );

CREATE POLICY "org_members_manage" ON organisation_members
  FOR ALL USING (is_org_admin(organisation_id) OR is_platform_admin())
  WITH CHECK (is_org_admin(organisation_id) OR is_platform_admin());

-- ============================================================================
-- PLAYER PASSPORTS (THE PLAYER OWNS THE DATA)
-- ============================================================================
CREATE POLICY "passports_select_authorized" ON player_passports
  FOR SELECT USING (
    profile_id = auth.uid()
    OR is_player_guardian(id)
    OR has_coach_view_consent(id)
    OR is_platform_admin()
  );

CREATE POLICY "passports_insert_owner" ON player_passports
  FOR INSERT WITH CHECK (profile_id = auth.uid() OR is_platform_admin());

CREATE POLICY "passports_update_owner_or_guardian" ON player_passports
  FOR UPDATE USING (
    profile_id = auth.uid()
    OR is_player_guardian(id)
    OR is_platform_admin()
  );

-- ============================================================================
-- GUARDIANS
-- ============================================================================
CREATE POLICY "guardians_select" ON guardians
  FOR SELECT USING (
    guardian_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "guardians_manage" ON guardians
  FOR ALL USING (
    guardian_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_platform_admin()
  );

-- ============================================================================
-- COACH ACCESS REQUESTS & PLAYER CONSENTS
-- ============================================================================
CREATE POLICY "access_requests_select" ON coach_access_requests
  FOR SELECT USING (
    coach_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "access_requests_insert_coach" ON coach_access_requests
  FOR INSERT WITH CHECK (coach_profile_id = auth.uid());

CREATE POLICY "access_requests_update_player_or_guardian" ON coach_access_requests
  FOR UPDATE USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "consents_select" ON player_consents
  FOR SELECT USING (
    coach_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "consents_manage_player_or_guardian" ON player_consents
  FOR ALL USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR is_platform_admin()
  )
  WITH CHECK (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR is_platform_admin()
  );

-- ============================================================================
-- SESSIONS (Cross-org combined workload, gated by consent)
-- ============================================================================
CREATE POLICY "sessions_select" ON sessions
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "sessions_insert" ON sessions
  FOR INSERT WITH CHECK (
    (is_player_owner(player_id) AND logged_by_profile_id = auth.uid())
    OR (has_coach_log_consent(player_id) AND logged_by_profile_id = auth.uid())
    OR is_platform_admin()
  );

CREATE POLICY "sessions_update" ON sessions
  FOR UPDATE USING (
    is_player_owner(player_id)
    OR has_coach_log_consent(player_id)
    OR is_platform_admin()
  );

-- ============================================================================
-- CHECK-INS
-- ============================================================================
CREATE POLICY "check_ins_select" ON check_ins
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "check_ins_insert" ON check_ins
  FOR INSERT WITH CHECK (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_log_consent(player_id)
  );

-- ============================================================================
-- WORKLOAD SUMMARIES & READINESS ALERTS
-- ============================================================================
CREATE POLICY "workload_summaries_select" ON workload_summaries
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "alerts_select" ON readiness_alerts
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

-- Coaches CANNOT dismiss/acknowledge critical medical red-flag alerts
CREATE POLICY "alerts_acknowledge" ON readiness_alerts
  FOR UPDATE USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR (has_coach_view_consent(player_id) AND is_medical_red_flag = FALSE)
    OR is_platform_admin()
  );

-- ============================================================================
-- ACTION ANALYSES (MediaPipe metadata)
-- ============================================================================
CREATE POLICY "action_analyses_select" ON action_analyses
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "action_analyses_insert" ON action_analyses
  FOR INSERT WITH CHECK (
    is_player_owner(player_id)
    OR has_coach_log_consent(player_id)
    OR is_platform_admin()
  );

-- ============================================================================
-- GUIDELINE PACKS & RULES (Public read for authenticated, admin write)
-- ============================================================================
CREATE POLICY "guideline_packs_select" ON guideline_packs
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "guideline_packs_admin_write" ON guideline_packs
  FOR ALL USING (is_platform_admin());

CREATE POLICY "guideline_rules_select" ON guideline_rules
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "guideline_rules_admin_write" ON guideline_rules
  FOR ALL USING (is_platform_admin());

-- ============================================================================
-- SQUADS & SQUAD PLAYERS
-- ============================================================================
CREATE POLICY "squads_select" ON squads
  FOR SELECT TO authenticated
  USING (
    coach_profile_id = auth.uid()
    OR is_org_admin(organisation_id)
    OR EXISTS (
      SELECT 1 FROM organisation_members om
      WHERE om.organisation_id = squads.organisation_id
        AND om.profile_id = auth.uid()
        AND om.status = 'active'
    )
    OR is_platform_admin()
  );

CREATE POLICY "squads_manage" ON squads
  FOR ALL USING (
    coach_profile_id = auth.uid()
    OR is_org_admin(organisation_id)
    OR is_platform_admin()
  );

CREATE POLICY "squad_players_select" ON squad_players
  FOR SELECT USING (
    is_player_owner(player_id)
    OR is_player_guardian(player_id)
    OR has_coach_view_consent(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "squad_players_manage" ON squad_players
  FOR ALL USING (
    has_coach_log_consent(player_id)
    OR is_platform_admin()
  );

-- ============================================================================
-- NOTIFICATIONS & AUDIT LOGS
-- ============================================================================
CREATE POLICY "notifications_select_recipient" ON notifications
  FOR SELECT USING (recipient_profile_id = auth.uid() OR is_platform_admin());

CREATE POLICY "notifications_update_recipient" ON notifications
  FOR UPDATE USING (recipient_profile_id = auth.uid());

CREATE POLICY "audit_logs_select" ON audit_logs
  FOR SELECT USING (
    actor_profile_id = auth.uid()
    OR is_platform_admin()
  );
