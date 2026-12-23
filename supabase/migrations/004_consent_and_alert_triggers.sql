-- ============================================================================
-- CreaseGuard: Database Functions & Triggers for Consent, Audit, & Safety
-- Migration: 004_consent_and_alert_triggers.sql
-- ============================================================================

-- 1. Enforce U18 parental co-approval when activating consent
CREATE OR REPLACE FUNCTION enforce_u18_consent_coapproval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_under_18 BOOLEAN;
BEGIN
  v_under_18 := is_player_under_18(NEW.player_id);

  IF v_under_18 AND NEW.revoked_at IS NULL THEN
    IF NEW.approved_by_player_at IS NULL OR NEW.approved_by_parent_at IS NULL THEN
      RAISE EXCEPTION 'Under-18 players require both player approval and parent/guardian co-approval before consent is active.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_u18_consent
  BEFORE INSERT OR UPDATE ON player_consents
  FOR EACH ROW
  EXECUTE FUNCTION enforce_u18_consent_coapproval();

-- 2. Audit log on consent changes
CREATE OR REPLACE FUNCTION log_consent_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO audit_logs (actor_profile_id, entity_type, entity_id, action, metadata)
  VALUES (
    COALESCE(auth.uid(), NEW.coach_profile_id),
    'player_consent',
    NEW.id,
    CASE
      WHEN TG_OP = 'INSERT' THEN 'consent_granted'
      WHEN NEW.revoked_at IS NOT NULL AND OLD.revoked_at IS NULL THEN 'consent_revoked'
      ELSE 'consent_updated'
    END,
    jsonb_build_object(
      'player_id', NEW.player_id,
      'coach_profile_id', NEW.coach_profile_id,
      'organisation_id', NEW.organisation_id,
      'can_view', NEW.can_view,
      'can_log', NEW.can_log
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_log_consent_audit
  AFTER INSERT OR UPDATE ON player_consents
  FOR EACH ROW
  EXECUTE FUNCTION log_consent_audit();

-- 3. Audit log on session corrections
CREATE OR REPLACE FUNCTION log_session_correction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.deliveries IS DISTINCT FROM NEW.deliveries OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO audit_logs (actor_profile_id, entity_type, entity_id, action, metadata)
    VALUES (
      auth.uid(),
      'session',
      NEW.id,
      'session_updated',
      jsonb_build_object(
        'old_deliveries', OLD.deliveries,
        'new_deliveries', NEW.deliveries,
        'old_status', OLD.status,
        'new_status', NEW.status
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_log_session_correction
  AFTER UPDATE ON sessions
  FOR EACH ROW
  EXECUTE FUNCTION log_session_correction();

-- 4. RPC to request coach access via QR token safely (never leaks passport data)
CREATE OR REPLACE FUNCTION request_access_by_qr(
  p_qr_token TEXT,
  p_organisation_id UUID,
  p_requested_view BOOLEAN DEFAULT TRUE,
  p_requested_log BOOLEAN DEFAULT TRUE,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id UUID;
  v_request_id UUID;
  v_player_profile_id UUID;
BEGIN
  SELECT id, profile_id INTO v_player_id, v_player_profile_id
  FROM player_passports
  WHERE qr_token = p_qr_token;

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired Bowling Passport QR code.';
  END IF;

  INSERT INTO coach_access_requests (
    player_id, coach_profile_id, organisation_id,
    requested_view, requested_log, status, notes
  )
  VALUES (
    v_player_id, auth.uid(), p_organisation_id,
    p_requested_view, p_requested_log, 'pending_player', p_notes
  )
  RETURNING id INTO v_request_id;

  -- Notify the player
  INSERT INTO notifications (
    recipient_profile_id, player_id, event_type, title, body, payload
  )
  VALUES (
    v_player_profile_id,
    v_player_id,
    'access_request',
    'New Coach Access Request',
    'A coach has scanned your Bowling Passport QR code and requested access.',
    jsonb_build_object('request_id', v_request_id, 'organisation_id', p_organisation_id)
  );

  RETURN v_request_id;
END;
$$;
