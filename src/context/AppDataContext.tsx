import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEMO_ACCESS_REQUESTS,
  DEMO_ACTION_ANALYSES,
  DEMO_ALERTS,
  DEMO_AUDIT_LOGS,
  DEMO_CHECK_INS,
  DEMO_CONSENTS,
  DEMO_GUARDIANS,
  DEMO_NOTIFICATIONS,
  DEMO_ORGANISATIONS,
  DEMO_ORG_MEMBERS,
  DEMO_PASSPORTS,
  DEMO_PROFILES,
  DEMO_SESSIONS,
  DEMO_SQUADS,
} from '@/data/demo-data';
import { DEFAULT_GUIDELINE_PACKS } from '@/lib/guidelines';
import {
  cacheCheckInsLocally,
  cacheSessionsLocally,
  enqueueOfflineMutation,
  getOfflineQueue,
  updateOfflineQueueItem,
} from '@/lib/offline-db';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { fetchSupabaseWorkspace } from '@/lib/supabase-repo';
import { generateUuid, isUnder18, toIsoDate } from '@/lib/utils';
import { calculateWorkloadAndReadiness } from '@/lib/workload-engine';
import type {
  ActionAnalysis,
  AppNotification,
  AuditLogEntry,
  BowlingArm,
  BowlingSession,
  CheckIn,
  CoachAccessRequest,
  GuidelinePack,
  GuardianLink,
  LanguageCode,
  OfflineQueueItem,
  Organisation,
  OrganisationMember,
  PainLevel,
  PlayerConsent,
  PlayerPassport,
  Profile,
  ReadinessAlert,
  SessionType,
  SleepQuality,
  Squad,
  WorkloadCalculationResult,
} from '@/types/domain';

interface AppDataContextValue {
  mode: 'demo' | 'supabase';
  supabaseConfigured: boolean;
  isOnline: boolean;
  isLoadingWorkspace: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  currentUser: Profile | null;
  allProfiles: Profile[];
  organisations: Organisation[];
  orgMembers: OrganisationMember[];
  passports: PlayerPassport[];
  authorizedPassports: PlayerPassport[];
  guardians: GuardianLink[];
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
  offlineQueue: OfflineQueueItem[];
  isSyncing: boolean;

  // Auth / Demo actions
  switchDemoUser: (profileId: string) => void;
  signOutDemo: () => void;
  signInSupabase: (email: string, password: string) => Promise<string | null>;
  signUpSupabase: (
    email: string,
    password: string,
    fullName: string,
    role: Profile['role']
  ) => Promise<string | null>;
  signOutSupabase: () => Promise<void>;

  // Passport onboarding
  createMyPassport: (params: {
    dateOfBirth: string;
    battingStyle: string;
    bowlingStyle: string;
    bowlingArm: BowlingArm;
    primaryOrganisationId?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    guidelinePackCode: string;
  }) => Promise<{ ok: boolean; message: string }>;

  // Workload helper
  getPlayerWorkload: (playerId: string) => WorkloadCalculationResult | null;

  // Consent & QR workflow
  requestCoachAccessByQr: (params: {
    qrToken: string;
    organisationId: string;
    requestedView: boolean;
    requestedLog: boolean;
    notes?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  respondToAccessRequest: (
    requestId: string,
    actor: 'player' | 'parent',
    approve: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  revokeConsent: (consentId: string) => Promise<void>;

  // Session & Check-in (offline-first)
  logSession: (params: {
    playerId: string;
    organisationId?: string;
    sessionDate: string;
    sessionType: SessionType;
    deliveries: number;
    effortRating: number;
    notes?: string;
    awaitingCoachConfirmation?: boolean;
  }) => Promise<{ ok: boolean; message: string }>;
  confirmSession: (sessionId: string) => Promise<void>;
  correctSession: (sessionId: string, newDeliveries: number, notes?: string) => Promise<void>;
  recordCheckIn: (params: {
    playerId: string;
    lowerBackPain: PainLevel;
    muscleSoreness: PainLevel;
    sleepQuality: SleepQuality;
    fatigueLevel?: number;
    whileBowling: boolean;
  }) => Promise<{ ok: boolean; criticalStop: boolean }>;

  // Alerts & Notifications
  acknowledgeAlert: (alertId: string) => Promise<{ ok: boolean; message: string }>;
  markNotificationRead: (notificationId: string) => Promise<void>;

  // Action Analysis
  saveActionAnalysis: (analysis: Omit<ActionAnalysis, 'id' | 'createdAt'>) => Promise<void>;

  // Offline Sync
  syncOfflineQueue: () => Promise<void>;

  // Admin actions
  updateGuidelinePackRule: (
    packId: string,
    ruleId: string,
    patch: { maxOversPerSpell?: number; maxOversPerDay?: number; maxBowlingDaysPerWeek?: number }
  ) => void;
  createOrganisation: (name: string, type: Organisation['type'], district: string) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabaseConfigured = isSupabaseConfigured();
  const [mode, setMode] = useState<'demo' | 'supabase'>('demo');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [currentUser, setCurrentUser] = useState<Profile | null>(DEMO_PROFILES[0]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>(DEMO_PROFILES);
  const [organisations, setOrganisations] = useState<Organisation[]>(DEMO_ORGANISATIONS);
  const [orgMembers, setOrgMembers] = useState<OrganisationMember[]>(DEMO_ORG_MEMBERS);
  const [passports, setPassports] = useState<PlayerPassport[]>(DEMO_PASSPORTS);
  const [guardians, setGuardians] = useState<GuardianLink[]>(DEMO_GUARDIANS);
  const [accessRequests, setAccessRequests] = useState<CoachAccessRequest[]>(DEMO_ACCESS_REQUESTS);
  const [consents, setConsents] = useState<PlayerConsent[]>(DEMO_CONSENTS);
  const [sessions, setSessions] = useState<BowlingSession[]>(DEMO_SESSIONS);
  const [checkIns, setCheckIns] = useState<CheckIn[]>(DEMO_CHECK_INS);
  const [alerts, setAlerts] = useState<ReadinessAlert[]>(DEMO_ALERTS);
  const [squads, setSquads] = useState<Squad[]>(DEMO_SQUADS);
  const [guidelinePacks, setGuidelinePacks] = useState<GuidelinePack[]>(DEFAULT_GUIDELINE_PACKS);
  const [actionAnalyses, setActionAnalyses] = useState<ActionAnalysis[]>(DEMO_ACTION_ANALYSES);
  const [notifications, setNotifications] = useState<AppNotification[]>(DEMO_NOTIFICATIONS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(DEMO_AUDIT_LOGS);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadDemoDataset = useCallback((profile: Profile | null) => {
    setMode('demo');
    setCurrentUser(profile);
    setAllProfiles(DEMO_PROFILES);
    setOrganisations(DEMO_ORGANISATIONS);
    setOrgMembers(DEMO_ORG_MEMBERS);
    setPassports(DEMO_PASSPORTS);
    setGuardians(DEMO_GUARDIANS);
    setAccessRequests(DEMO_ACCESS_REQUESTS);
    setConsents(DEMO_CONSENTS);
    setSessions(DEMO_SESSIONS);
    setCheckIns(DEMO_CHECK_INS);
    setAlerts(DEMO_ALERTS);
    setSquads(DEMO_SQUADS);
    setGuidelinePacks(DEFAULT_GUIDELINE_PACKS);
    setActionAnalyses(DEMO_ACTION_ANALYSES);
    setNotifications(DEMO_NOTIFICATIONS);
    setAuditLogs(DEMO_AUDIT_LOGS);
    if (profile) setLanguage(profile.preferredLanguage);
  }, []);

  const hydrateFromSupabase = useCallback(async (userId: string, fallbackEmail?: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setIsLoadingWorkspace(true);
    try {
      const data = await fetchSupabaseWorkspace(supabase, userId);
      setMode('supabase');
      const resolvedProfile: Profile = data.profile ?? {
        id: userId,
        email: fallbackEmail ?? '',
        fullName: fallbackEmail ?? 'CreaseGuard User',
        role: 'bowler',
        preferredLanguage: 'en',
        createdAt: new Date().toISOString(),
      };
      setCurrentUser(resolvedProfile);
      setLanguage(resolvedProfile.preferredLanguage);
      setAllProfiles([resolvedProfile]);
      setOrganisations(data.organisations);
      setOrgMembers(data.orgMembers);
      setPassports(data.passports);
      setGuardians(data.guardians);
      setAccessRequests(data.accessRequests);
      setConsents(data.consents);
      setSessions(data.sessions);
      setCheckIns(data.checkIns);
      setAlerts(data.alerts);
      setSquads(data.squads);
      setGuidelinePacks(
        data.guidelinePacks.length > 0 ? data.guidelinePacks : DEFAULT_GUIDELINE_PACKS
      );
      setActionAnalyses(data.actionAnalyses);
      setNotifications(data.notifications);
      setAuditLogs(data.auditLogs);
    } finally {
      setIsLoadingWorkspace(false);
    }
  }, []);

  // Restore active Supabase session if present
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        void hydrateFromSupabase(data.session.user.id, data.session.user.email);
      }
    });
  }, [hydrateFromSupabase]);

  const syncOfflineQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    setIsSyncing(true);
    try {
      const queue = await getOfflineQueue();
      const pending = queue.filter(
        (q) =>
          q.status === 'waiting_to_sync' ||
          q.status === 'saved_locally' ||
          q.status === 'sync_failed'
      );
      const supabase = getSupabaseClient();

      for (const item of pending) {
        try {
          if (supabase && mode === 'supabase') {
            if (item.kind === 'session') {
              const s = item.payload as BowlingSession;
              const { error } = await supabase.from('sessions').upsert(
                {
                  id: s.id,
                  client_mutation_id: s.clientMutationId,
                  player_id: s.playerId,
                  organisation_id: s.organisationId ?? null,
                  logged_by_profile_id: s.loggedByProfileId,
                  session_date: s.sessionDate,
                  session_type: s.sessionType,
                  deliveries: s.deliveries,
                  effort_rating: s.effortRating,
                  notes: s.notes ?? null,
                  status: s.status,
                },
                { onConflict: 'client_mutation_id' }
              );
              if (error) throw error;
            } else {
              const c = item.payload as CheckIn;
              const { error } = await supabase.from('check_ins').upsert(
                {
                  id: c.id,
                  client_mutation_id: c.clientMutationId,
                  player_id: c.playerId,
                  lower_back_pain: c.lowerBackPain,
                  muscle_soreness: c.muscleSoreness,
                  sleep_quality: c.sleepQuality,
                  fatigue_level: c.fatigueLevel ?? null,
                  while_bowling: c.whileBowling,
                  recorded_at: c.recordedAt,
                },
                { onConflict: 'client_mutation_id' }
              );
              if (error) throw error;
            }
          }

          await updateOfflineQueueItem(item.id, { status: 'synchronized', lastError: undefined });
          if (item.kind === 'session') {
            setSessions((prev) =>
              prev.map((s) =>
                s.clientMutationId === item.clientMutationId
                  ? { ...s, syncStatus: 'synchronized' }
                  : s
              )
            );
          } else {
            setCheckIns((prev) =>
              prev.map((c) =>
                c.clientMutationId === item.clientMutationId
                  ? { ...c, syncStatus: 'synchronized' }
                  : c
              )
            );
          }
        } catch (err) {
          await updateOfflineQueueItem(item.id, {
            status: 'sync_failed',
            attempts: item.attempts + 1,
            lastError: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      }
      setOfflineQueue(await getOfflineQueue());
    } finally {
      setIsSyncing(false);
    }
  }, [mode]);

  useEffect(() => {
    void getOfflineQueue().then(setOfflineQueue);
    const handleOnline = () => {
      setIsOnline(true);
      void syncOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineQueue]);

  const switchDemoUser = useCallback(
    (profileId: string) => {
      const found = DEMO_PROFILES.find((p) => p.id === profileId) ?? null;
      loadDemoDataset(found);
    },
    [loadDemoDataset]
  );

  const signOutDemo = useCallback(() => {
    setCurrentUser(null);
  }, []);

  const signInSupabase = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const supabase = getSupabaseClient();
      if (!supabase) return 'Supabase credentials are not configured in .env.';
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return error.message;
      if (data.user) {
        await hydrateFromSupabase(data.user.id, data.user.email);
      }
      return null;
    },
    [hydrateFromSupabase]
  );

  const signUpSupabase = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      role: Profile['role']
    ): Promise<string | null> => {
      const supabase = getSupabaseClient();
      if (!supabase) return 'Supabase credentials are not configured in .env.';
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role } },
      });
      if (error) return error.message;
      if (data.session && data.user) {
        await hydrateFromSupabase(data.user.id, data.user.email);
      }
      return null;
    },
    [hydrateFromSupabase]
  );

  const signOutSupabase = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    setCurrentUser(null);
    setMode('demo');
  }, []);

  const createMyPassport = useCallback(
    async (params: {
      dateOfBirth: string;
      battingStyle: string;
      bowlingStyle: string;
      bowlingArm: BowlingArm;
      primaryOrganisationId?: string;
      emergencyContactName?: string;
      emergencyContactPhone?: string;
      guidelinePackCode: string;
    }) => {
      if (!currentUser) return { ok: false, message: 'Not signed in.' };
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { data, error } = await supabase
          .from('player_passports')
          .insert({
            profile_id: currentUser.id,
            date_of_birth: params.dateOfBirth,
            batting_style: params.battingStyle,
            bowling_style: params.bowlingStyle,
            bowling_arm: params.bowlingArm,
            primary_organisation_id: params.primaryOrganisationId || null,
            emergency_contact_name: params.emergencyContactName || null,
            emergency_contact_phone: params.emergencyContactPhone || null,
            guideline_pack_code: params.guidelinePackCode,
          })
          .select('*')
          .single();
        if (error) return { ok: false, message: error.message };
        const created: PlayerPassport = {
          id: data.id,
          profileId: data.profile_id,
          fullName: currentUser.fullName,
          passportCode: data.passport_code,
          qrToken: data.qr_token,
          dateOfBirth: data.date_of_birth,
          battingStyle: data.batting_style ?? params.battingStyle,
          bowlingStyle: data.bowling_style ?? params.bowlingStyle,
          bowlingArm: data.bowling_arm,
          primaryOrganisationId: data.primary_organisation_id ?? undefined,
          emergencyContactName: data.emergency_contact_name ?? undefined,
          emergencyContactPhone: data.emergency_contact_phone ?? undefined,
          guidelinePackCode: data.guideline_pack_code,
          createdAt: data.created_at,
        };
        setPassports((prev) => [created, ...prev]);
        return { ok: true, message: 'Bowling Passport created.' };
      }
      return { ok: false, message: 'Passport creation is for live accounts.' };
    },
    [currentUser, mode]
  );

  const authorizedPassports = useMemo(() => {
    if (!currentUser) return [];
    if (mode === 'supabase') {
      // RLS already filters player_passports at the database level
      return passports;
    }
    if (currentUser.role === 'platform_admin') return passports;
    if (currentUser.role === 'bowler') {
      return passports.filter((p) => p.profileId === currentUser.id);
    }
    if (currentUser.role === 'parent') {
      const childIds = new Set(
        guardians.filter((g) => g.guardianProfileId === currentUser.id).map((g) => g.playerId)
      );
      return passports.filter((p) => childIds.has(p.id));
    }
    if (currentUser.role === 'coach') {
      const consentedIds = new Set(
        consents
          .filter((c) => {
            if (c.coachProfileId !== currentUser.id || c.revokedAt || !c.canView) return false;
            if (!c.approvedByPlayerAt) return false;
            const passport = passports.find((p) => p.id === c.playerId);
            if (!passport) return false;
            if (isUnder18(passport.dateOfBirth) && !c.approvedByParentAt) return false;
            return true;
          })
          .map((c) => c.playerId)
      );
      return passports.filter((p) => consentedIds.has(p.id));
    }
    if (currentUser.role === 'org_admin') {
      const myOrgIds = new Set(
        orgMembers
          .filter((m) => m.profileId === currentUser.id && m.status === 'active')
          .map((m) => m.organisationId)
      );
      const consentedIds = new Set(
        consents
          .filter((c) => myOrgIds.has(c.organisationId) && !c.revokedAt && c.canView)
          .map((c) => c.playerId)
      );
      return passports.filter((p) => consentedIds.has(p.id));
    }
    return [];
  }, [currentUser, mode, passports, guardians, consents, orgMembers]);

  const getPlayerWorkload = useCallback(
    (playerId: string): WorkloadCalculationResult | null => {
      const passport = passports.find((p) => p.id === playerId);
      if (!passport) return null;
      return calculateWorkloadAndReadiness({
        passport,
        sessions,
        checkIns,
        alerts,
        guidelinePacks,
      });
    },
    [passports, sessions, checkIns, alerts, guidelinePacks]
  );

  const requestCoachAccessByQr = useCallback(
    async (params: {
      qrToken: string;
      organisationId: string;
      requestedView: boolean;
      requestedLog: boolean;
      notes?: string;
    }) => {
      if (!currentUser || currentUser.role !== 'coach') {
        return { ok: false, message: 'Only coaches can submit QR access requests.' };
      }

      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase.rpc('request_access_by_qr', {
          p_qr_token: params.qrToken.trim(),
          p_organisation_id: params.organisationId,
          p_requested_view: params.requestedView,
          p_requested_log: params.requestedLog,
          p_notes: params.notes ?? null,
        });
        if (error) return { ok: false, message: error.message };
        await hydrateFromSupabase(currentUser.id, currentUser.email);
        return {
          ok: true,
          message: 'Access request submitted via QR. Waiting for player/parent approval.',
        };
      }

      const passport = passports.find(
        (p) =>
          p.qrToken.toLowerCase() === params.qrToken.trim().toLowerCase() ||
          p.passportCode.toLowerCase() === params.qrToken.trim().toLowerCase()
      );
      if (!passport) {
        return { ok: false, message: 'No Bowling Passport found for that QR token.' };
      }
      const org = organisations.find((o) => o.id === params.organisationId);
      if (!org) {
        return { ok: false, message: 'Please select a valid organisation.' };
      }
      const newReq: CoachAccessRequest = {
        id: generateUuid(),
        playerId: passport.id,
        coachProfileId: currentUser.id,
        coachName: currentUser.fullName,
        organisationId: org.id,
        organisationName: org.name,
        requestedView: params.requestedView,
        requestedLog: params.requestedLog,
        status: 'pending_player',
        notes: params.notes,
        createdAt: new Date().toISOString(),
      };
      setAccessRequests((prev) => [newReq, ...prev]);
      setNotifications((prev) => [
        {
          id: generateUuid(),
          recipientProfileId: passport.profileId,
          playerId: passport.id,
          eventType: 'access_request',
          title: 'New Coach Access Request',
          body: `${currentUser.fullName} (${org.name}) requested access to your Bowling Passport.`,
          deliveryChannel: 'in_app',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {
        ok: true,
        message: `Access request sent to ${passport.fullName}. Waiting for player${
          isUnder18(passport.dateOfBirth) ? ' and parent/guardian' : ''
        } approval.`,
      };
    },
    [currentUser, mode, passports, organisations, hydrateFromSupabase]
  );

  const respondToAccessRequest = useCallback(
    async (requestId: string, actor: 'player' | 'parent', approve: boolean) => {
      const req = accessRequests.find((r) => r.id === requestId);
      if (!req) return { ok: false, message: 'Request not found.' };
      const passport = passports.find((p) => p.id === req.playerId);
      if (!passport) return { ok: false, message: 'Player passport not found.' };
      const under18 = isUnder18(passport.dateOfBirth);
      const now = new Date().toISOString();
      const supabase = getSupabaseClient();

      if (!approve) {
        if (mode === 'supabase' && supabase) {
          await supabase
            .from('coach_access_requests')
            .update({ status: 'rejected' })
            .eq('id', requestId);
        }
        setAccessRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r))
        );
        return { ok: true, message: 'Access request rejected.' };
      }

      if (actor === 'player' && under18) {
        if (mode === 'supabase' && supabase) {
          await supabase
            .from('coach_access_requests')
            .update({ status: 'pending_parent', player_decision_at: now })
            .eq('id', requestId);
        }
        setAccessRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'pending_parent', playerDecisionAt: now } : r
          )
        );
        const linkedGuardians = guardians.filter((g) => g.playerId === passport.id);
        setNotifications((prev) => [
          ...linkedGuardians.map((g) => ({
            id: generateUuid(),
            recipientProfileId: g.guardianProfileId,
            playerId: passport.id,
            eventType: 'access_request' as const,
            title: `Parent Co-Approval Required: ${passport.fullName}`,
            body: `${req.coachName} (${req.organisationName}) was approved by ${passport.fullName} and requires your parent/guardian co-approval.`,
            deliveryChannel: 'in_app' as const,
            createdAt: now,
          })),
          ...prev,
        ]);
        return {
          ok: true,
          message: 'Approved by player. Now awaiting parent/guardian co-approval (under-18 rule).',
        };
      }

      const playerApprovedAt = req.playerDecisionAt ?? now;
      const parentApprovedAt = actor === 'parent' ? now : undefined;

      if (mode === 'supabase' && supabase) {
        const { error: reqErr } = await supabase
          .from('coach_access_requests')
          .update({
            status: 'approved',
            player_decision_at: playerApprovedAt,
            parent_decision_at: parentApprovedAt ?? null,
            parent_profile_id: actor === 'parent' ? currentUser?.id : null,
          })
          .eq('id', requestId);
        if (reqErr) return { ok: false, message: reqErr.message };

        const { error: consErr } = await supabase.from('player_consents').insert({
          player_id: passport.id,
          coach_profile_id: req.coachProfileId,
          organisation_id: req.organisationId,
          request_id: req.id,
          can_view: req.requestedView,
          can_log: req.requestedLog,
          approved_by_player_at: playerApprovedAt,
          approved_by_parent_at: parentApprovedAt ?? null,
          approved_by_parent_id: actor === 'parent' ? currentUser?.id : null,
        });
        if (consErr) return { ok: false, message: consErr.message };
        if (currentUser) await hydrateFromSupabase(currentUser.id, currentUser.email);
        return { ok: true, message: 'Coach access is now active.' };
      }

      setAccessRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'approved',
                playerDecisionAt: playerApprovedAt,
                parentDecisionAt: parentApprovedAt,
                parentProfileId: actor === 'parent' ? currentUser?.id : undefined,
              }
            : r
        )
      );

      const newConsent: PlayerConsent = {
        id: generateUuid(),
        playerId: passport.id,
        coachProfileId: req.coachProfileId,
        coachName: req.coachName,
        organisationId: req.organisationId,
        organisationName: req.organisationName,
        canView: req.requestedView,
        canLog: req.requestedLog,
        approvedByPlayerAt: playerApprovedAt,
        approvedByParentAt: parentApprovedAt,
        approvedByParentId: actor === 'parent' ? currentUser?.id : undefined,
        createdAt: now,
      };
      setConsents((prev) => [newConsent, ...prev]);
      setAuditLogs((prev) => [
        {
          id: generateUuid(),
          actorProfileId: currentUser?.id,
          actorName: currentUser?.fullName,
          entityType: 'player_consent',
          entityId: newConsent.id,
          action: actor === 'parent' ? 'parent_co_approved_consent' : 'player_approved_consent',
          metadata: {
            playerName: passport.fullName,
            coachName: req.coachName,
            organisation: req.organisationName,
          },
          createdAt: now,
        },
        ...prev,
      ]);
      setNotifications((prev) => [
        {
          id: generateUuid(),
          recipientProfileId: req.coachProfileId,
          playerId: passport.id,
          eventType: 'access_approved',
          title: 'Passport Access Approved',
          body: `You now have approved access to ${passport.fullName}'s Bowling Passport.`,
          deliveryChannel: 'in_app',
          createdAt: now,
        },
        ...prev,
      ]);
      return { ok: true, message: 'Coach access is now active.' };
    },
    [accessRequests, passports, guardians, currentUser, mode, hydrateFromSupabase]
  );

  const revokeConsent = useCallback(
    async (consentId: string) => {
      const now = new Date().toISOString();
      const target = consents.find((c) => c.id === consentId);
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase
          .from('player_consents')
          .update({ revoked_at: now, revoked_by: currentUser?.id ?? null })
          .eq('id', consentId);
      }
      setConsents((prev) =>
        prev.map((c) =>
          c.id === consentId ? { ...c, revokedAt: now, revokedBy: currentUser?.id } : c
        )
      );
      if (target) {
        setAuditLogs((prev) => [
          {
            id: generateUuid(),
            actorProfileId: currentUser?.id,
            actorName: currentUser?.fullName,
            entityType: 'player_consent',
            entityId: consentId,
            action: 'consent_revoked',
            metadata: { coachName: target.coachName, organisation: target.organisationName },
            createdAt: now,
          },
          ...prev,
        ]);
        setNotifications((prev) => [
          {
            id: generateUuid(),
            recipientProfileId: target.coachProfileId,
            playerId: target.playerId,
            eventType: 'access_revoked',
            title: 'Passport Access Revoked',
            body: `Access to ${
              passports.find((p) => p.id === target.playerId)?.fullName ?? 'player'
            }'s Bowling Passport was revoked.`,
            deliveryChannel: 'in_app',
            createdAt: now,
          },
          ...prev,
        ]);
      }
    },
    [consents, currentUser, passports, mode]
  );

  const logSession = useCallback(
    async (params: {
      playerId: string;
      organisationId?: string;
      sessionDate: string;
      sessionType: SessionType;
      deliveries: number;
      effortRating: number;
      notes?: string;
      awaitingCoachConfirmation?: boolean;
    }) => {
      if (!currentUser) return { ok: false, message: 'Not signed in.' };
      const org = organisations.find((o) => o.id === params.organisationId);
      const clientMutationId = generateUuid();
      const now = new Date().toISOString();
      const offline = !navigator.onLine;

      const newSession: BowlingSession = {
        id: generateUuid(),
        clientMutationId,
        playerId: params.playerId,
        organisationId: org?.id,
        organisationName: org?.name ?? 'Self-logged',
        loggedByProfileId: currentUser.id,
        loggedByName: currentUser.fullName,
        sessionDate: params.sessionDate,
        sessionType: params.sessionType,
        deliveries: params.deliveries,
        effortRating: params.effortRating,
        notes: params.notes,
        status: params.awaitingCoachConfirmation ? 'awaiting_coach_confirmation' : 'confirmed',
        syncStatus: offline ? 'waiting_to_sync' : 'synchronized',
        createdAt: now,
      };

      const supabase = getSupabaseClient();
      let syncFailedOnline = false;
      if (!offline && mode === 'supabase' && supabase) {
        const { error } = await supabase.from('sessions').upsert(
          {
            id: newSession.id,
            client_mutation_id: newSession.clientMutationId,
            player_id: newSession.playerId,
            organisation_id: newSession.organisationId ?? null,
            logged_by_profile_id: newSession.loggedByProfileId,
            session_date: newSession.sessionDate,
            session_type: newSession.sessionType,
            deliveries: newSession.deliveries,
            effort_rating: newSession.effortRating,
            notes: newSession.notes ?? null,
            status: newSession.status,
          },
          { onConflict: 'client_mutation_id' }
        );
        if (error) {
          syncFailedOnline = true;
          newSession.syncStatus = 'sync_failed';
        }
      }

      setSessions((prev) => {
        if (prev.some((s) => s.clientMutationId === clientMutationId)) return prev;
        const next = [newSession, ...prev];
        void cacheSessionsLocally(next);
        return next;
      });

      if (offline || syncFailedOnline) {
        const qItem: OfflineQueueItem = {
          id: generateUuid(),
          clientMutationId,
          kind: 'session',
          payload: newSession,
          status: offline ? 'waiting_to_sync' : 'sync_failed',
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        };
        await enqueueOfflineMutation(qItem);
        setOfflineQueue(await getOfflineQueue());
      }

      const passport = passports.find((p) => p.id === params.playerId);
      if (passport) {
        const nextSessions = [newSession, ...sessions];
        const calc = calculateWorkloadAndReadiness({
          passport,
          sessions: nextSessions,
          checkIns,
          alerts,
          guidelinePacks,
          referenceDate: params.sessionDate <= toIsoDate() ? toIsoDate() : params.sessionDate,
        });
        if (calc.readinessStatus === 'red' || calc.readinessStatus === 'amber') {
          const alert: ReadinessAlert = {
            id: generateUuid(),
            playerId: passport.id,
            alertType: calc.readinessStatus === 'red' ? 'workload_red' : 'workload_amber',
            severity: calc.readinessStatus === 'red' ? 'critical' : 'warning',
            title:
              calc.readinessStatus === 'red'
                ? `Workload Limit Breached — ${passport.fullName}`
                : `Workload Warning — ${passport.fullName}`,
            message: calc.readinessReasons[0] ?? calc.suggestedNextAction,
            isMedicalRedFlag: false,
            triggeredBySessionId: newSession.id,
            createdAt: now,
          };
          setAlerts((prev) => [alert, ...prev]);
        }
      }

      return {
        ok: true,
        message: offline
          ? 'Saved locally & queued for sync when connectivity returns.'
          : 'Session logged and workload recalculated.',
      };
    },
    [currentUser, mode, organisations, passports, sessions, checkIns, alerts, guidelinePacks]
  );

  const confirmSession = useCallback(
    async (sessionId: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase
          .from('sessions')
          .update({
            status: 'confirmed',
            confirmed_by_profile_id: currentUser.id,
            confirmed_at: now,
          })
          .eq('id', sessionId);
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                status: 'confirmed',
                confirmedByProfileId: currentUser.id,
                confirmedAt: now,
              }
            : s
        )
      );
    },
    [currentUser, mode]
  );

  const correctSession = useCallback(
    async (sessionId: string, newDeliveries: number, notes?: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const target = sessions.find((s) => s.id === sessionId);
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase && target) {
        await supabase
          .from('sessions')
          .update({
            original_deliveries: target.originalDeliveries ?? target.deliveries,
            deliveries: newDeliveries,
            notes: notes ?? target.notes ?? null,
            status: 'corrected',
            confirmed_by_profile_id: currentUser.id,
            confirmed_at: now,
          })
          .eq('id', sessionId);
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                originalDeliveries: s.originalDeliveries ?? s.deliveries,
                deliveries: newDeliveries,
                notes: notes ?? s.notes,
                status: 'corrected',
                confirmedByProfileId: currentUser.id,
                confirmedAt: now,
              }
            : s
        )
      );
      if (target) {
        setAuditLogs((prev) => [
          {
            id: generateUuid(),
            actorProfileId: currentUser.id,
            actorName: currentUser.fullName,
            entityType: 'session',
            entityId: sessionId,
            action: 'session_corrected',
            metadata: { oldDeliveries: target.deliveries, newDeliveries },
            createdAt: now,
          },
          ...prev,
        ]);
      }
    },
    [currentUser, sessions, mode]
  );

  const recordCheckIn = useCallback(
    async (params: {
      playerId: string;
      lowerBackPain: PainLevel;
      muscleSoreness: PainLevel;
      sleepQuality: SleepQuality;
      fatigueLevel?: number;
      whileBowling: boolean;
    }) => {
      const now = new Date().toISOString();
      const clientMutationId = generateUuid();
      const offline = !navigator.onLine;
      const newCheckIn: CheckIn = {
        id: generateUuid(),
        clientMutationId,
        playerId: params.playerId,
        recordedAt: now,
        lowerBackPain: params.lowerBackPain,
        muscleSoreness: params.muscleSoreness,
        sleepQuality: params.sleepQuality,
        fatigueLevel: params.fatigueLevel,
        whileBowling: params.whileBowling,
        syncStatus: offline ? 'waiting_to_sync' : 'synchronized',
      };

      const supabase = getSupabaseClient();
      if (!offline && mode === 'supabase' && supabase) {
        const { error } = await supabase.from('check_ins').upsert(
          {
            id: newCheckIn.id,
            client_mutation_id: newCheckIn.clientMutationId,
            player_id: newCheckIn.playerId,
            lower_back_pain: newCheckIn.lowerBackPain,
            muscle_soreness: newCheckIn.muscleSoreness,
            sleep_quality: newCheckIn.sleepQuality,
            fatigue_level: newCheckIn.fatigueLevel ?? null,
            while_bowling: newCheckIn.whileBowling,
            recorded_at: newCheckIn.recordedAt,
          },
          { onConflict: 'client_mutation_id' }
        );
        if (error) newCheckIn.syncStatus = 'sync_failed';
      }

      setCheckIns((prev) => {
        const next = [newCheckIn, ...prev];
        void cacheCheckInsLocally(next);
        return next;
      });

      if (offline || newCheckIn.syncStatus === 'sync_failed') {
        await enqueueOfflineMutation({
          id: generateUuid(),
          clientMutationId,
          kind: 'check_in',
          payload: newCheckIn,
          status: offline ? 'waiting_to_sync' : 'sync_failed',
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        });
        setOfflineQueue(await getOfflineQueue());
      }

      const criticalStop =
        (params.lowerBackPain !== 'none' && params.whileBowling) ||
        params.lowerBackPain === 'moderate' ||
        params.lowerBackPain === 'severe';

      if (criticalStop) {
        const passport = passports.find((p) => p.id === params.playerId);
        const alert: ReadinessAlert = {
          id: generateUuid(),
          playerId: params.playerId,
          alertType: 'back_pain_stop',
          severity: 'critical',
          title: `CRITICAL: Lower-Back Pain Reported — ${passport?.fullName ?? 'Bowler'}`,
          message:
            'STOP BOWLING. Do not continue this session. Please speak with a qualified sports doctor or physiotherapist.',
          isMedicalRedFlag: true,
          triggeredByCheckInId: newCheckIn.id,
          createdAt: now,
        };
        setAlerts((prev) => [alert, ...prev]);

        const recipientIds = new Set<string>();
        if (passport) recipientIds.add(passport.profileId);
        for (const g of guardians) {
          if (g.playerId === params.playerId) recipientIds.add(g.guardianProfileId);
        }
        for (const c of consents) {
          if (c.playerId === params.playerId && !c.revokedAt) {
            recipientIds.add(c.coachProfileId);
          }
        }
        setNotifications((prev) => [
          ...Array.from(recipientIds).map((rid) => ({
            id: generateUuid(),
            recipientProfileId: rid,
            playerId: params.playerId,
            eventType: 'critical_back_pain' as const,
            title: alert.title,
            body: alert.message,
            deliveryChannel: 'in_app' as const,
            createdAt: now,
          })),
          ...prev,
        ]);
      }

      return { ok: true, criticalStop };
    },
    [passports, guardians, consents, mode]
  );

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      if (!currentUser) return { ok: false, message: 'Not signed in.' };
      const alert = alerts.find((a) => a.id === alertId);
      if (!alert) return { ok: false, message: 'Alert not found.' };
      if (alert.isMedicalRedFlag && currentUser.role === 'coach') {
        return {
          ok: false,
          message:
            'Coaches cannot dismiss a critical medical red-flag alert on behalf of the player.',
        };
      }
      const now = new Date().toISOString();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase
          .from('readiness_alerts')
          .update({ acknowledged_by: currentUser.id, acknowledged_at: now })
          .eq('id', alertId);
        if (error) return { ok: false, message: error.message };
      }
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId ? { ...a, acknowledgedBy: currentUser.id, acknowledgedAt: now } : a
        )
      );
      return { ok: true, message: 'Alert acknowledged.' };
    },
    [currentUser, alerts, mode]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      const now = new Date().toISOString();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase.from('notifications').update({ read_at: now }).eq('id', notificationId);
      }
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, readAt: now } : n))
      );
    },
    [mode]
  );

  const saveActionAnalysis = useCallback(
    async (analysis: Omit<ActionAnalysis, 'id' | 'createdAt'>) => {
      const id = generateUuid();
      const now = new Date().toISOString();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase.from('action_analyses').insert({
          id,
          player_id: analysis.playerId,
          coach_profile_id: analysis.coachProfileId ?? null,
          recorded_date: analysis.recordedDate,
          fps: analysis.fps ?? null,
          back_foot_contact_ms: analysis.backFootContactMs ?? null,
          front_foot_contact_ms: analysis.frontFootContactMs ?? null,
          ball_release_ms: analysis.ballReleaseMs ?? null,
          phase_detection_source: analysis.phaseDetectionSource,
          shoulder_alignment_deg: analysis.shoulderAlignmentDeg ?? null,
          hip_alignment_deg: analysis.hipAlignmentDeg ?? null,
          front_knee_angle_deg: analysis.frontKneeAngleDeg ?? null,
          trunk_lean_deg: analysis.trunkLeanDeg ?? null,
          observations: analysis.observations,
          coach_confirmed: analysis.coachConfirmed,
          video_shared_explicitly: analysis.videoSharedExplicitly,
        });
      }
      setActionAnalyses((prev) => [{ ...analysis, id, createdAt: now }, ...prev]);
    },
    [mode]
  );

  const updateGuidelinePackRule = useCallback(
    (
      packId: string,
      ruleId: string,
      patch: { maxOversPerSpell?: number; maxOversPerDay?: number; maxBowlingDaysPerWeek?: number }
    ) => {
      setGuidelinePacks((prev) =>
        prev.map((pack) =>
          pack.id !== packId
            ? pack
            : {
                ...pack,
                rules: pack.rules.map((r) =>
                  r.id !== ruleId
                    ? r
                    : {
                        ...r,
                        ...patch,
                        maxBallsPerDay:
                          patch.maxOversPerDay !== undefined
                            ? patch.maxOversPerDay * 6
                            : r.maxBallsPerDay,
                      }
                ),
              }
        )
      );
    },
    []
  );

  const createOrganisation = useCallback(
    async (name: string, type: Organisation['type'], district: string) => {
      const id = generateUuid();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase && currentUser) {
        await supabase.from('organisations').insert({
          id,
          name,
          type,
          district,
          country: 'Sri Lanka',
          created_by: currentUser.id,
        });
      }
      setOrganisations((prev) => [
        ...prev,
        {
          id,
          name,
          type,
          district,
          country: 'Sri Lanka',
          subscriptionTier: 'community',
        },
      ]);
    },
    [mode, currentUser]
  );

  const value: AppDataContextValue = {
    mode,
    supabaseConfigured,
    isOnline,
    isLoadingWorkspace,
    language,
    setLanguage,
    currentUser,
    allProfiles,
    organisations,
    orgMembers,
    passports,
    authorizedPassports,
    guardians,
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
    offlineQueue,
    isSyncing,
    switchDemoUser,
    signOutDemo,
    signInSupabase,
    signUpSupabase,
    signOutSupabase,
    createMyPassport,
    getPlayerWorkload,
    requestCoachAccessByQr,
    respondToAccessRequest,
    revokeConsent,
    logSession,
    confirmSession,
    correctSession,
    recordCheckIn,
    acknowledgeAlert,
    markNotificationRead,
    saveActionAnalysis,
    syncOfflineQueue,
    updateGuidelinePackRule,
    createOrganisation,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
