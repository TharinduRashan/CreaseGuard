import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ActionAnalysis,
  AppNotification,
  AuditLogEntry,
  BowlingSession,
  CheckIn,
  CoachAccessRequest,
  GuidelinePack,
  GuardianLink,
  GuardianLinkRequest,
  Organisation,
  OrganisationMember,
  PlayerConsent,
  PlayerPassport,
  Profile,
  ReadinessAlert,
  Squad,
} from '@/types/domain';

export interface SupabaseHydrationPayload {
  profile: Profile | null;
  organisations: Organisation[];
  orgMembers: OrganisationMember[];
  passports: PlayerPassport[];
  guardians: GuardianLink[];
  guardianRequests: GuardianLinkRequest[];
  accessRequests: CoachAccessRequest[];
  consents: PlayerConsent[];
  sessions: BowlingSession[];
  checkIns: CheckIn[];
  alerts: ReadinessAlert[];
  squads: Squad[];
  guidelinePacks: GuidelinePack[];
  actionAnalyses: ActionAnalysis[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
}

export async function fetchSupabaseWorkspace(
  supabase: SupabaseClient,
  userId: string
): Promise<SupabaseHydrationPayload> {
  const [
    profileRes,
    orgsRes,
    orgMembersRes,
    passportsRes,
    guardiansRes,
    guardianReqsRes,
    requestsRes,
    consentsRes,
    sessionsRes,
    checkInsRes,
    alertsRes,
    squadsRes,
    packsRes,
    rulesRes,
    analysesRes,
    notificationsRes,
    auditRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('organisations').select('*').order('name'),
    supabase.from('organisation_members').select('*'),
    supabase.from('player_passports').select('*, profiles(full_name, avatar_url)'),
    supabase.from('guardians').select('*, profiles(full_name, email)'),
    supabase
      .from('guardian_link_requests')
      .select('*, profiles!guardian_link_requests_parent_profile_id_fkey(full_name, email)')
      .order('created_at', { ascending: false }),
    supabase
      .from('coach_access_requests')
      .select('*, organisations(name), profiles!coach_access_requests_coach_profile_id_fkey(full_name)')
      .order('created_at', { ascending: false }),
    supabase
      .from('player_consents')
      .select('*, organisations(name), profiles!player_consents_coach_profile_id_fkey(full_name)')
      .order('created_at', { ascending: false }),
    supabase
      .from('sessions')
      .select('*, organisations(name)')
      .order('session_date', { ascending: false }),
    supabase.from('check_ins').select('*').order('recorded_at', { ascending: false }),
    supabase.from('readiness_alerts').select('*').order('created_at', { ascending: false }),
    supabase.from('squads').select('*, squad_players(player_id)'),
    supabase.from('guideline_packs').select('*').order('code'),
    supabase.from('guideline_rules').select('*'),
    supabase.from('action_analyses').select('*').order('created_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('*')
      .eq('recipient_profile_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  const pRow = profileRes.data;
  const profile: Profile | null = pRow
    ? {
        id: pRow.id,
        email: pRow.email,
        fullName: pRow.full_name,
        phone: pRow.phone ?? undefined,
        role: pRow.role,
        preferredLanguage: pRow.preferred_language ?? 'en',
        avatarUrl: pRow.avatar_url ?? undefined,
        createdAt: pRow.created_at,
      }
    : null;

  const organisations: Organisation[] = (orgsRes.data ?? []).map((o) => ({
    id: o.id,
    name: o.name,
    type: o.type,
    district: o.district ?? undefined,
    province: o.province ?? undefined,
    country: o.country,
    contactEmail: o.contact_email ?? undefined,
    subscriptionTier: o.subscription_tier,
  }));

  const orgMembers: OrganisationMember[] = (orgMembersRes.data ?? []).map((m) => ({
    id: m.id,
    organisationId: m.organisation_id,
    profileId: m.profile_id,
    memberRole: m.member_role,
    status: m.status,
    joinedAt: m.joined_at,
  }));

  const passports: PlayerPassport[] = (passportsRes.data ?? []).map((p) => {
    const prof = p.profiles as { full_name?: string; avatar_url?: string } | null;
    return {
      id: p.id,
      profileId: p.profile_id,
      fullName: prof?.full_name ?? 'Bowler',
      avatarUrl: prof?.avatar_url ?? undefined,
      passportCode: p.passport_code,
      qrToken: p.qr_token,
      dateOfBirth: p.date_of_birth,
      battingStyle: p.batting_style ?? 'Right-hand bat',
      bowlingStyle: p.bowling_style ?? 'Fast',
      bowlingArm: p.bowling_arm,
      primaryOrganisationId: p.primary_organisation_id ?? undefined,
      emergencyContactName: p.emergency_contact_name ?? undefined,
      emergencyContactPhone: p.emergency_contact_phone ?? undefined,
      guidelinePackCode: p.guideline_pack_code,
      createdAt: p.created_at,
    };
  });

  const guardians: GuardianLink[] = (guardiansRes.data ?? []).map((g) => {
    const prof = g.profiles as { full_name?: string; email?: string } | null;
    return {
      id: g.id,
      playerId: g.player_id,
      guardianProfileId: g.guardian_profile_id,
      guardianName: prof?.full_name ?? 'Guardian',
      guardianEmail: prof?.email ?? '',
      relationship: g.relationship,
      isPrimary: g.is_primary,
    };
  });

  const guardianRequests: GuardianLinkRequest[] = (guardianReqsRes.data ?? []).map((gr) => {
    const prof = gr.profiles as { full_name?: string; email?: string } | null;
    return {
      id: gr.id,
      playerId: gr.player_id,
      parentProfileId: gr.parent_profile_id,
      parentName: prof?.full_name ?? 'Parent / Guardian',
      parentEmail: prof?.email ?? '',
      relationship: gr.relationship,
      verificationNote: gr.verification_note ?? undefined,
      status: gr.status,
      decidedAt: gr.decided_at ?? undefined,
      createdAt: gr.created_at,
    };
  });

  const accessRequests: CoachAccessRequest[] = (requestsRes.data ?? []).map((r) => {
    const org = r.organisations as { name?: string } | null;
    const coach = r.profiles as { full_name?: string } | null;
    return {
      id: r.id,
      playerId: r.player_id,
      coachProfileId: r.coach_profile_id,
      coachName: coach?.full_name ?? 'Coach',
      organisationId: r.organisation_id,
      organisationName: org?.name ?? 'Organisation',
      requestedView: r.requested_view,
      requestedLog: r.requested_log,
      status: r.status,
      playerDecisionAt: r.player_decision_at ?? undefined,
      parentDecisionAt: r.parent_decision_at ?? undefined,
      parentProfileId: r.parent_profile_id ?? undefined,
      notes: r.notes ?? undefined,
      createdAt: r.created_at,
    };
  });

  const consents: PlayerConsent[] = (consentsRes.data ?? []).map((c) => {
    const org = c.organisations as { name?: string } | null;
    const coach = c.profiles as { full_name?: string } | null;
    return {
      id: c.id,
      playerId: c.player_id,
      coachProfileId: c.coach_profile_id,
      coachName: coach?.full_name ?? 'Coach',
      organisationId: c.organisation_id,
      organisationName: org?.name ?? 'Organisation',
      canView: c.can_view,
      canLog: c.can_log,
      approvedByPlayerAt: c.approved_by_player_at ?? undefined,
      approvedByParentAt: c.approved_by_parent_at ?? undefined,
      approvedByParentId: c.approved_by_parent_id ?? undefined,
      revokedAt: c.revoked_at ?? undefined,
      revokedBy: c.revoked_by ?? undefined,
      createdAt: c.created_at,
    };
  });

  const sessions: BowlingSession[] = (sessionsRes.data ?? []).map((s) => {
    const org = s.organisations as { name?: string } | null;
    return {
      id: s.id,
      clientMutationId: s.client_mutation_id,
      playerId: s.player_id,
      organisationId: s.organisation_id ?? undefined,
      organisationName: org?.name ?? 'Self-logged',
      loggedByProfileId: s.logged_by_profile_id,
      sessionDate: s.session_date,
      sessionType: s.session_type,
      deliveries: s.deliveries,
      effortRating: s.effort_rating,
      notes: s.notes ?? undefined,
      status: s.status,
      confirmedByProfileId: s.confirmed_by_profile_id ?? undefined,
      confirmedAt: s.confirmed_at ?? undefined,
      originalDeliveries: s.original_deliveries ?? undefined,
      syncStatus: 'synchronized',
      createdAt: s.created_at,
    };
  });

  const checkIns: CheckIn[] = (checkInsRes.data ?? []).map((c) => ({
    id: c.id,
    clientMutationId: c.client_mutation_id,
    playerId: c.player_id,
    sessionId: c.session_id ?? undefined,
    recordedAt: c.recorded_at,
    lowerBackPain: c.lower_back_pain,
    muscleSoreness: c.muscle_soreness,
    sleepQuality: c.sleep_quality,
    fatigueLevel: c.fatigue_level ?? undefined,
    whileBowling: c.while_bowling,
    syncStatus: 'synchronized',
  }));

  const alerts: ReadinessAlert[] = (alertsRes.data ?? []).map((a) => ({
    id: a.id,
    playerId: a.player_id,
    alertType: a.alert_type,
    severity: a.severity,
    title: a.title,
    message: a.message,
    isMedicalRedFlag: a.is_medical_red_flag,
    triggeredByCheckInId: a.triggered_by_check_in_id ?? undefined,
    triggeredBySessionId: a.triggered_by_session_id ?? undefined,
    acknowledgedBy: a.acknowledged_by ?? undefined,
    acknowledgedAt: a.acknowledged_at ?? undefined,
    createdAt: a.created_at,
  }));

  const squads: Squad[] = (squadsRes.data ?? []).map((sq) => ({
    id: sq.id,
    organisationId: sq.organisation_id,
    name: sq.name,
    ageGroup: sq.age_group,
    season: sq.season,
    coachProfileId: sq.coach_profile_id ?? undefined,
    playerIds: ((sq.squad_players as Array<{ player_id: string }>) ?? []).map(
      (sp) => sp.player_id
    ),
  }));

  const rulesByPack = new Map<string, GuidelinePack['rules']>();
  for (const r of rulesRes.data ?? []) {
    const arr = rulesByPack.get(r.pack_id) ?? [];
    arr.push({
      id: r.id,
      packId: r.pack_id,
      ageGroup: r.age_group,
      maxOversPerSpell: r.max_overs_per_spell,
      maxOversPerDay: r.max_overs_per_day,
      maxBallsPerDay: r.max_balls_per_day,
      maxBowlingDaysPerWeek: r.max_bowling_days_per_week,
      minRestDaysAfterSpell: r.min_rest_days_after_spell,
      restRequirements: r.rest_requirements,
      amberThresholdPct: r.amber_threshold_pct,
    });
    rulesByPack.set(r.pack_id, arr);
  }

  const guidelinePacks: GuidelinePack[] = (packsRes.data ?? []).map((pk) => ({
    id: pk.id,
    code: pk.code,
    name: pk.name,
    source: pk.source,
    version: pk.version,
    effectiveDate: pk.effective_date,
    isActive: pk.is_active,
    notes: pk.notes ?? undefined,
    rules: rulesByPack.get(pk.id) ?? [],
  }));

  const actionAnalyses: ActionAnalysis[] = (analysesRes.data ?? []).map((a) => ({
    id: a.id,
    playerId: a.player_id,
    coachProfileId: a.coach_profile_id ?? undefined,
    recordedDate: a.recorded_date,
    fps: a.fps ? Number(a.fps) : undefined,
    backFootContactMs: a.back_foot_contact_ms ?? undefined,
    frontFootContactMs: a.front_foot_contact_ms ?? undefined,
    ballReleaseMs: a.ball_release_ms ?? undefined,
    phaseDetectionSource: a.phase_detection_source,
    shoulderAlignmentDeg: a.shoulder_alignment_deg ? Number(a.shoulder_alignment_deg) : undefined,
    hipAlignmentDeg: a.hip_alignment_deg ? Number(a.hip_alignment_deg) : undefined,
    frontKneeAngleDeg: a.front_knee_angle_deg ? Number(a.front_knee_angle_deg) : undefined,
    trunkLeanDeg: a.trunk_lean_deg ? Number(a.trunk_lean_deg) : undefined,
    observations: a.observations ?? '',
    coachConfirmed: a.coach_confirmed,
    videoSharedExplicitly: a.video_shared_explicitly,
    createdAt: a.created_at,
  }));

  const notifications: AppNotification[] = (notificationsRes.data ?? []).map((n) => ({
    id: n.id,
    recipientProfileId: n.recipient_profile_id,
    playerId: n.player_id ?? undefined,
    eventType: n.event_type,
    title: n.title,
    body: n.body,
    readAt: n.read_at ?? undefined,
    deliveryChannel: n.delivery_channel,
    createdAt: n.created_at,
  }));

  const auditLogs: AuditLogEntry[] = (auditRes.data ?? []).map((l) => ({
    id: l.id,
    actorProfileId: l.actor_profile_id ?? undefined,
    entityType: l.entity_type,
    entityId: l.entity_id,
    action: l.action,
    metadata: (l.metadata as Record<string, unknown>) ?? {},
    createdAt: l.created_at,
  }));

  return {
    profile,
    organisations,
    orgMembers,
    passports,
    guardians,
    guardianRequests,
    accessRequests,
    consents,
    sessions,
    checkIns,
    alerts,
    squads,
    guidelinePacks,
    actionAnalyses,
    notifications,
    auditLogs,
  };
}
