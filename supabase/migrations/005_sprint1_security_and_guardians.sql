-- ============================================================================
-- CreaseGuard Sprint 1: Auth Role Security & Parent-Child Guardian Linking
-- Migration: 005_sprint1_security_and_guardians.sql
-- ============================================================================

-- 1. Harden handle_new_user() so public registration NEVER grants org_admin or platform_admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role TEXT;
  v_safe_role user_role;
BEGIN
  v_requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'bowler');

  -- Only bowler, parent, and coach may be chosen at public sign-up.
  -- org_admin and platform_admin must be assigned by an authorised admin.
  IF v_requested_role IN ('bowler', 'parent', 'coach') THEN
    v_safe_role := v_requested_role::user_role;
  ELSE
    v_safe_role := 'bowler';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    v_safe_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Harden profiles RLS to prevent self-escalation on INSERT or UPDATE
DROP POLICY IF EXISTS "profiles_insert_self" ON profiles;
CREATE POLICY "profiles_insert_self" ON profiles
  FOR INSERT WITH CHECK (
    id = auth.uid()
    AND role IN ('bowler', 'parent', 'coach')
  );

DROP POLICY IF EXISTS "profiles_update_self" ON profiles;
CREATE POLICY "profiles_update_self" ON profiles
  FOR UPDATE USING (id = auth.uid() OR is_platform_admin())
  WITH CHECK (
    is_platform_admin()
    OR (
      id = auth.uid()
      AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid())
    )
  );

-- 3. Parent-Child Guardian Link Requests table
CREATE TABLE IF NOT EXISTS guardian_link_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES player_passports(id) ON DELETE CASCADE,
  parent_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent',
  verification_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending_player'
    CHECK (status IN ('pending_player', 'approved', 'rejected', 'revoked')),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_guardian_request
  ON guardian_link_requests (player_id, parent_profile_id)
  WHERE status = 'pending_player';

ALTER TABLE guardian_link_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "guardian_requests_select" ON guardian_link_requests
  FOR SELECT USING (
    parent_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_platform_admin()
  );

CREATE POLICY "guardian_requests_update_player" ON guardian_link_requests
  FOR UPDATE USING (
    is_player_owner(player_id)
    OR is_platform_admin()
  );

-- Allow players or guardians to revoke an existing guardian link
DROP POLICY IF EXISTS "guardians_manage" ON guardians;
CREATE POLICY "guardians_delete_owner_or_guardian" ON guardians
  FOR DELETE USING (
    guardian_profile_id = auth.uid()
    OR is_player_owner(player_id)
    OR is_platform_admin()
  );

-- 4. Secure RPC: Parent requests link via Passport Code without exposing passport data
CREATE OR REPLACE FUNCTION request_guardian_link_by_passport_code(
  p_passport_code TEXT,
  p_relationship TEXT DEFAULT 'Parent',
  p_verification_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id UUID;
  v_player_profile_id UUID;
  v_parent_role user_role;
  v_request_id UUID;
BEGIN
  SELECT role INTO v_parent_role FROM profiles WHERE id = auth.uid();
  IF v_parent_role IS DISTINCT FROM 'parent' AND NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Only parent accounts can request a guardian link.';
  END IF;

  SELECT id, profile_id INTO v_player_id, v_player_profile_id
  FROM player_passports
  WHERE LOWER(passport_code) = LOWER(TRIM(p_passport_code));

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'No Bowling Passport found for that Passport Code.';
  END IF;

  IF v_player_profile_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot link as guardian to your own bowler account.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM guardians
    WHERE player_id = v_player_id AND guardian_profile_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You are already linked as a guardian for this player.';
  END IF;

  INSERT INTO guardian_link_requests (
    player_id, parent_profile_id, relationship, verification_note, status
  )
  VALUES (
    v_player_id, auth.uid(), COALESCE(NULLIF(TRIM(p_relationship), ''), 'Parent'),
    p_verification_note, 'pending_player'
  )
  RETURNING id INTO v_request_id;

  INSERT INTO notifications (
    recipient_profile_id, player_id, event_type, title, body, payload
  )
  VALUES (
    v_player_profile_id,
    v_player_id,
    'access_request',
    'Parent / Guardian Link Request',
    'A parent or guardian has requested to link with your Bowling Passport.',
    jsonb_build_object('guardian_request_id', v_request_id)
  );

  RETURN v_request_id;
END;
$$;

-- 5. Secure RPC: Bowler approves or rejects guardian link request
CREATE OR REPLACE FUNCTION respond_to_guardian_link_request(
  p_request_id UUID,
  p_approve BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req guardian_link_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM guardian_link_requests WHERE id = p_request_id;
  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Guardian link request not found.';
  END IF;

  IF NOT is_player_owner(v_req.player_id) AND NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Only the bowler can respond to this guardian link request.';
  END IF;

  IF v_req.status <> 'pending_player' THEN
    RAISE EXCEPTION 'This guardian link request has already been processed.';
  END IF;

  IF p_approve THEN
    UPDATE guardian_link_requests
    SET status = 'approved', decided_at = NOW()
    WHERE id = p_request_id;

    INSERT INTO guardians (player_id, guardian_profile_id, relationship, is_primary)
    VALUES (v_req.player_id, v_req.parent_profile_id, v_req.relationship, TRUE)
    ON CONFLICT (player_id, guardian_profile_id) DO NOTHING;

    INSERT INTO audit_logs (actor_profile_id, entity_type, entity_id, action, metadata)
    VALUES (
      auth.uid(), 'guardian_link', p_request_id, 'guardian_approved',
      jsonb_build_object('player_id', v_req.player_id, 'parent_profile_id', v_req.parent_profile_id)
    );

    INSERT INTO notifications (
      recipient_profile_id, player_id, event_type, title, body
    )
    VALUES (
      v_req.parent_profile_id,
      v_req.player_id,
      'access_approved',
      'Guardian Link Approved',
      'Your parent/guardian link to the bowler passport has been approved.'
    );
  ELSE
    UPDATE guardian_link_requests
    SET status = 'rejected', decided_at = NOW()
    WHERE id = p_request_id;
  END IF;
END;
$$;
