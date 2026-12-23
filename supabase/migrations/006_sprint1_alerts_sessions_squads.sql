-- ============================================================================
-- CreaseGuard Sprint 1: Persistent Alerts, Session Rejection, & Squads
-- Migration: 006_sprint1_alerts_sessions_squads.sql
-- ============================================================================

-- 1. Add 'rejected' to session_status_enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'session_status_enum' AND e.enumlabel = 'rejected'
  ) THEN
    ALTER TYPE session_status_enum ADD VALUE 'rejected';
  END IF;
END $$;

-- 2. Unique partial indexes to prevent duplicate alerts per check-in or session
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_alert_per_checkin
  ON readiness_alerts (triggered_by_check_in_id, alert_type)
  WHERE triggered_by_check_in_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_alert_per_session
  ON readiness_alerts (triggered_by_session_id, alert_type)
  WHERE triggered_by_session_id IS NOT NULL;

-- 3. Trigger: Persist critical back-pain alerts & notify player + guardians + linked coaches
CREATE OR REPLACE FUNCTION trg_fn_check_in_critical_alert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_critical BOOLEAN;
  v_player_profile_id UUID;
  v_alert_id UUID;
  v_recipient UUID;
BEGIN
  v_is_critical :=
    (NEW.lower_back_pain <> 'none' AND NEW.while_bowling = TRUE)
    OR NEW.lower_back_pain IN ('moderate', 'severe');

  IF NOT v_is_critical THEN
    RETURN NEW;
  END IF;

  SELECT profile_id INTO v_player_profile_id
  FROM player_passports WHERE id = NEW.player_id;

  INSERT INTO readiness_alerts (
    player_id, alert_type, severity, title, message,
    is_medical_red_flag, triggered_by_check_in_id
  )
  VALUES (
    NEW.player_id,
    'back_pain_stop',
    'critical',
    'CRITICAL: Lower-Back Pain Reported',
    'STOP BOWLING. Do not continue this session. Please speak with a qualified sports doctor or physiotherapist.',
    TRUE,
    NEW.id
  )
  ON CONFLICT (triggered_by_check_in_id, alert_type)
  WHERE triggered_by_check_in_id IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_alert_id;

  IF v_alert_id IS NOT NULL THEN
    -- Notify player, guardians, and all active consented coaches
    FOR v_recipient IN
      SELECT DISTINCT uid FROM (
        SELECT v_player_profile_id AS uid
        UNION
        SELECT g.guardian_profile_id AS uid FROM guardians g WHERE g.player_id = NEW.player_id
        UNION
        SELECT pc.coach_profile_id AS uid
        FROM player_consents pc
        WHERE pc.player_id = NEW.player_id AND pc.revoked_at IS NULL AND pc.can_view = TRUE
      ) t WHERE uid IS NOT NULL
    LOOP
      INSERT INTO notifications (
        recipient_profile_id, player_id, event_type, title, body, payload
      )
      VALUES (
        v_recipient,
        NEW.player_id,
        'critical_back_pain',
        'CRITICAL: Lower-Back Pain Reported',
        'STOP BOWLING. Do not continue this session. Please speak with a qualified sports doctor or physiotherapist.',
        jsonb_build_object('alert_id', v_alert_id, 'check_in_id', NEW.id)
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_in_critical_alert ON check_ins;
CREATE TRIGGER trg_check_in_critical_alert
  AFTER INSERT ON check_ins
  FOR EACH ROW
  EXECUTE FUNCTION trg_fn_check_in_critical_alert();

-- 4. Trigger: Persist workload threshold alerts when a non-rejected session is inserted
CREATE OR REPLACE FUNCTION trg_fn_session_workload_alert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dob DATE;
  v_pack_code TEXT;
  v_age_years INTEGER;
  v_age_group age_group_type;
  v_max_balls INTEGER;
  v_amber_pct INTEGER;
  v_daily_balls INTEGER;
  v_alert_type TEXT;
  v_severity alert_severity_enum;
  v_title TEXT;
  v_msg TEXT;
  v_alert_id UUID;
  v_player_profile_id UUID;
  v_recipient UUID;
BEGIN
  IF NEW.status = 'rejected' THEN
    RETURN NEW;
  END IF;

  SELECT date_of_birth, guideline_pack_code, profile_id
  INTO v_dob, v_pack_code, v_player_profile_id
  FROM player_passports WHERE id = NEW.player_id;

  IF v_dob IS NULL THEN
    RETURN NEW;
  END IF;

  v_age_years := EXTRACT(YEAR FROM AGE(NEW.session_date, v_dob));
  IF v_age_years < 13 THEN v_age_group := 'U13';
  ELSIF v_age_years < 15 THEN v_age_group := 'U15';
  ELSIF v_age_years < 17 THEN v_age_group := 'U17';
  ELSIF v_age_years < 19 THEN v_age_group := 'U19';
  ELSE v_age_group := 'Senior';
  END IF;

  SELECT gr.max_balls_per_day, gr.amber_threshold_pct
  INTO v_max_balls, v_amber_pct
  FROM guideline_rules gr
  JOIN guideline_packs gp ON gp.id = gr.pack_id
  WHERE gp.code = v_pack_code AND gp.is_active = TRUE AND gr.age_group = v_age_group
  LIMIT 1;

  IF v_max_balls IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(deliveries), 0) INTO v_daily_balls
  FROM sessions
  WHERE player_id = NEW.player_id
    AND session_date = NEW.session_date
    AND status <> 'rejected';

  IF v_daily_balls > v_max_balls THEN
    v_alert_type := 'workload_red';
    v_severity := 'critical';
    v_title := 'Daily Workload Limit Exceeded';
    v_msg := format('Combined daily total (%s balls) exceeds %s %s limit (%s balls).', v_daily_balls, v_pack_code, v_age_group, v_max_balls);
  ELSIF v_daily_balls >= ROUND((v_max_balls * v_amber_pct) / 100.0) THEN
    v_alert_type := 'workload_amber';
    v_severity := 'warning';
    v_title := 'Approaching Daily Workload Limit';
    v_msg := format('Combined daily total (%s balls) reached %s%%+ of %s %s limit (%s balls).', v_daily_balls, v_amber_pct, v_pack_code, v_age_group, v_max_balls);
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO readiness_alerts (
    player_id, alert_type, severity, title, message,
    is_medical_red_flag, triggered_by_session_id
  )
  VALUES (
    NEW.player_id, v_alert_type, v_severity, v_title, v_msg, FALSE, NEW.id
  )
  ON CONFLICT (triggered_by_session_id, alert_type)
  WHERE triggered_by_session_id IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_alert_id;

  IF v_alert_id IS NOT NULL THEN
    FOR v_recipient IN
      SELECT DISTINCT uid FROM (
        SELECT v_player_profile_id AS uid
        UNION
        SELECT g.guardian_profile_id AS uid FROM guardians g WHERE g.player_id = NEW.player_id
        UNION
        SELECT pc.coach_profile_id AS uid
        FROM player_consents pc
        WHERE pc.player_id = NEW.player_id AND pc.revoked_at IS NULL AND pc.can_view = TRUE
      ) t WHERE uid IS NOT NULL
    LOOP
      INSERT INTO notifications (
        recipient_profile_id, player_id, event_type, title, body, payload
      )
      VALUES (
        v_recipient, NEW.player_id, 'workload_warning', v_title, v_msg,
        jsonb_build_object('alert_id', v_alert_id, 'session_id', NEW.id)
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_session_workload_alert ON sessions;
CREATE TRIGGER trg_session_workload_alert
  AFTER INSERT ON sessions
  FOR EACH ROW
  EXECUTE FUNCTION trg_fn_session_workload_alert();

-- 5. Squad & Organisation Member Management RPCs
CREATE OR REPLACE FUNCTION invite_org_member_by_email(
  p_organisation_id UUID,
  p_email TEXT,
  p_member_role TEXT DEFAULT 'coach'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_profile_id UUID;
  v_member_id UUID;
BEGIN
  IF NOT is_org_admin(p_organisation_id) AND NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Only organisation administrators can invite members.';
  END IF;

  IF p_member_role NOT IN ('admin', 'coach', 'staff') THEN
    RAISE EXCEPTION 'Invalid organisation member role.';
  END IF;

  SELECT id INTO v_target_profile_id
  FROM profiles WHERE LOWER(email) = LOWER(TRIM(p_email));

  IF v_target_profile_id IS NULL THEN
    RAISE EXCEPTION 'No registered CreaseGuard user found with that email.';
  END IF;

  INSERT INTO organisation_members (organisation_id, profile_id, member_role, status)
  VALUES (p_organisation_id, v_target_profile_id, p_member_role, 'active')
  ON CONFLICT (organisation_id, profile_id)
  DO UPDATE SET member_role = EXCLUDED.member_role, status = 'active'
  RETURNING id INTO v_member_id;

  RETURN v_member_id;
END;
$$;

-- Allow org creator to be auto-added as active org_admin member
CREATE OR REPLACE FUNCTION trg_fn_org_creator_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO organisation_members (organisation_id, profile_id, member_role, status)
    VALUES (NEW.id, NEW.created_by, 'admin', 'active')
    ON CONFLICT (organisation_id, profile_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_org_creator_member ON organisations;
CREATE TRIGGER trg_org_creator_member
  AFTER INSERT ON organisations
  FOR EACH ROW
  EXECUTE FUNCTION trg_fn_org_creator_member();
