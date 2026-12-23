import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_GUIDELINE_PACKS } from '@/lib/guidelines';
import {
  cacheCheckInsLocally,
  cachePassportsLocally,
  cacheSessionsLocally,
  enqueueOfflineMutation,
  getCachedCheckIns,
  getCachedPassports,
  getCachedSessions,
  getOfflineQueue,
  updateOfflineQueueItem,
} from '@/lib/offline-db';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { fetchSupabaseWorkspace } from '@/lib/supabase-repo';
import { deriveAgeGroup, generateUuid, isUnder18, toIsoDate } from '@/lib/utils';
import { calculateWorkloadAndReadiness } from '@/lib/workload-engine';
import type {
  ActionAnalysis,
  AgeGroup,
  AppNotification,
  AuditLogEntry,
  BowlingArm,
  BowlingSession,
  CheckIn,
  CoachAccessRequest,
  GuidelinePack,
  GuardianLink,
  GuardianLinkRequest,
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

  // Guardian linking
  requestGuardianLinkByPassportCode: (params: {
    passportCode: string;
    relationship: string;
    verificationNote?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  respondToGuardianRequest: (
    requestId: string,
    approve: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  revokeGuardianLink: (guardianId: string) => Promise<{ ok: boolean; message: string }>;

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
  rejectSession: (sessionId: string, reason?: string) => Promise<void>;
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
  createSquad: (params: {
    organisationId: string;
    name: string;
    ageGroup: AgeGroup;
    season: string;
  }) => Promise<{ ok: boolean; message: string }>;
  updateSquad: (params: {
    squadId: string;
    name: string;
    ageGroup: AgeGroup;
  }) => Promise<{ ok: boolean; message: string }>;
  assignPlayerToSquad: (
    squadId: string,
    playerId: string
  ) => Promise<{ ok: boolean; message: string }>;
  removePlayerFromSquad: (squadId: string, playerId: string) => Promise<void>;
  inviteOrgMember: (params: {
    organisationId: string;
    email: string;
    memberRole: 'admin' | 'coach' | 'staff';
  }) => Promise<{ ok: boolean; message: string }>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabaseConfigured = isSupabaseConfigured();
  const [mode, setMode] = useState<'demo' | 'supabase'>('supabase');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(true);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganisationMember[]>([]);
  const [passports, setPassports] = useState<PlayerPassport[]>([]);
  const [guardians, setGuardians] = useState<GuardianLink[]>([]);
  const [guardianRequests, setGuardianRequests] = useState<GuardianLinkRequest[]>([]);
  const [accessRequests, setAccessRequests] = useState<CoachAccessRequest[]>([]);
  const [consents, setConsents] = useState<PlayerConsent[]>([]);
  const [sessions, setSessions] = useState<BowlingSession[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [alerts, setAlerts] = useState<ReadinessAlert[]>([]);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [guidelinePacks, setGuidelinePacks] = useState<GuidelinePack[]>(DEFAULT_GUIDELINE_PACKS);
  const [actionAnalyses, setActionAnalyses] = useState<ActionAnalysis[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadDemoDataset = useCallback((_profile: Profile | null) => {
    // Demo mode disabled for real-world competition use
  }, []);

  const hydrateFromSupabase = useCallback(async (userId: string, fallbackEmail?: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setIsLoadingWorkspace(true);
    try {
      const [data, queue] = await Promise.all([
        fetchSupabaseWorkspace(supabase, userId),
        getOfflineQueue(),
      ]);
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
      setGuardianRequests(data.guardianRequests);
      setAccessRequests(data.accessRequests);
      setConsents(data.consents);

      // Merge pending offline mutations on top of server rows (never overwrite newer local data)
      const pendingItems = queue.filter((q) => q.status !== 'synchronized');
      const pendingSessions = pendingItems
        .filter((q) => q.kind === 'session')
        .map((q) => ({ ...(q.payload as BowlingSession), syncStatus: q.status }));
      const pendingCheckIns = pendingItems
        .filter((q) => q.kind === 'check_in')
        .map((q) => ({ ...(q.payload as CheckIn), syncStatus: q.status }));

      const sessionMap = new Map<string, BowlingSession>();
      for (const s of data.sessions) sessionMap.set(s.clientMutationId, s);
      for (const ps of pendingSessions) sessionMap.set(ps.clientMutationId, ps);
      const mergedSessions = Array.from(sessionMap.values()).sort((a, b) =>
        b.sessionDate.localeCompare(a.sessionDate)
      );

      const checkInMap = new Map<string, CheckIn>();
      for (const c of data.checkIns) checkInMap.set(c.clientMutationId, c);
      for (const pc of pendingCheckIns) checkInMap.set(pc.clientMutationId, pc);
      const mergedCheckIns = Array.from(checkInMap.values()).sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt)
      );

      setSessions(mergedSessions);
      setCheckIns(mergedCheckIns);
      setOfflineQueue(queue);
      void cachePassportsLocally(data.passports);
      void cacheSessionsLocally(mergedSessions);
      void cacheCheckInsLocally(mergedCheckIns);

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

  // Restore active Supabase session + IndexedDB offline cache on cold start
  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const [cachedPassports, cachedSessions, cachedCheckIns, queue] = await Promise.all([
        getCachedPassports(),
        getCachedSessions(),
        getCachedCheckIns(),
        getOfflineQueue(),
      ]);
      if (!active) return;

      if (cachedPassports.length > 0) setPassports(cachedPassports);
      if (cachedSessions.length > 0) setSessions(cachedSessions);
      if (cachedCheckIns.length > 0) setCheckIns(cachedCheckIns);
      if (queue.length > 0) setOfflineQueue(queue);

      const supabase = getSupabaseClient();
      if (!supabase) {
        setIsLoadingWorkspace(false);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (data.session?.user) {
        if (navigator.onLine) {
          await hydrateFromSupabase(data.session.user.id, data.session.user.email);
        } else {
          // Offline cold-start: restore user from persisted local session + IndexedDB cache
          const u = data.session.user;
          setCurrentUser({
            id: u.id,
            email: u.email ?? '',
            fullName: (u.user_metadata?.full_name as string) ?? u.email ?? 'Bowler',
            role: (u.user_metadata?.role as Profile['role']) ?? 'bowler',
            preferredLanguage: 'en',
            createdAt: u.created_at,
          });
          setIsLoadingWorkspace(false);
        }
      } else {
        setIsLoadingWorkspace(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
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
    (_profileId: string) => {
      loadDemoDataset(null);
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
    setPassports([]);
    setSessions([]);
    setCheckIns([]);
    setAlerts([]);
    setConsents([]);
    setAccessRequests([]);
    setNotifications([]);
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

      if (!offline && mode === 'supabase' && supabase && !syncFailedOnline) {
        await hydrateFromSupabase(currentUser.id, currentUser.email);
      }

      return {
        ok: true,
        message: offline
          ? 'Saved locally & queued for sync when connectivity returns.'
          : 'Session logged and workload recalculated.',
      };
    },
    [
      currentUser,
      mode,
      organisations,
      passports,
      sessions,
      checkIns,
      alerts,
      guidelinePacks,
      hydrateFromSupabase,
    ]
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

      if (!offline && mode === 'supabase' && supabase && currentUser && newCheckIn.syncStatus === 'synchronized') {
        await hydrateFromSupabase(currentUser.id, currentUser.email);
      }

      return { ok: true, criticalStop };
    },
    [passports, guardians, consents, mode, currentUser, hydrateFromSupabase]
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
      if (mode === 'supabase' && currentUser) {
        await hydrateFromSupabase(currentUser.id, currentUser.email);
      }
    },
    [mode, currentUser, hydrateFromSupabase]
  );

  const requestGuardianLinkByPassportCode = useCallback(
    async (params: {
      passportCode: string;
      relationship: string;
      verificationNote?: string;
    }) => {
      if (!currentUser || currentUser.role !== 'parent') {
        return { ok: false, message: 'Only parent/guardian accounts can request a link.' };
      }
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase.rpc('request_guardian_link_by_passport_code', {
          p_passport_code: params.passportCode.trim(),
          p_relationship: params.relationship.trim() || 'Parent',
          p_verification_note: params.verificationNote?.trim() || null,
        });
        if (error) return { ok: false, message: error.message };
        await hydrateFromSupabase(currentUser.id, currentUser.email);
        return {
          ok: true,
          message: 'Guardian link request sent. Waiting for bowler approval.',
        };
      }
      return { ok: false, message: 'Supabase is not configured.' };
    },
    [currentUser, mode, hydrateFromSupabase]
  );

  const respondToGuardianRequest = useCallback(
    async (requestId: string, approve: boolean) => {
      if (!currentUser) return { ok: false, message: 'Not signed in.' };
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase.rpc('respond_to_guardian_link_request', {
          p_request_id: requestId,
          p_approve: approve,
        });
        if (error) return { ok: false, message: error.message };
        await hydrateFromSupabase(currentUser.id, currentUser.email);
        return {
          ok: true,
          message: approve ? 'Parent/guardian linked.' : 'Guardian request declined.',
        };
      }
      return { ok: false, message: 'Supabase is not configured.' };
    },
    [currentUser, mode, hydrateFromSupabase]
  );

  const revokeGuardianLink = useCallback(
    async (guardianId: string) => {
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase.from('guardians').delete().eq('id', guardianId);
        if (error) return { ok: false, message: error.message };
      }
      setGuardians((prev) => prev.filter((g) => g.id !== guardianId));
      return { ok: true, message: 'Guardian link removed.' };
    },
    [mode]
  );

  const rejectSession = useCallback(
    async (sessionId: string, reason?: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const target = sessions.find((s) => s.id === sessionId);
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase
          .from('sessions')
          .update({
            status: 'rejected',
            notes: reason ? `[Rejected] ${reason}` : target?.notes ?? null,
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
                status: 'rejected',
                notes: reason ? `[Rejected] ${reason}` : s.notes,
                confirmedByProfileId: currentUser.id,
                confirmedAt: now,
              }
            : s
        )
      );
    },
    [currentUser, sessions, mode]
  );

  const createSquad = useCallback(
    async (params: {
      organisationId: string;
      name: string;
      ageGroup: AgeGroup;
      season: string;
    }) => {
      if (!currentUser) return { ok: false, message: 'Not signed in.' };
      const id = generateUuid();
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase.from('squads').insert({
          id,
          organisation_id: params.organisationId,
          name: params.name.trim(),
          age_group: params.ageGroup,
          season: params.season.trim() || '2026',
          coach_profile_id: currentUser.id,
        });
        if (error) return { ok: false, message: error.message };
      }
      setSquads((prev) => [
        ...prev,
        {
          id,
          organisationId: params.organisationId,
          name: params.name.trim(),
          ageGroup: params.ageGroup,
          season: params.season.trim() || '2026',
          coachProfileId: currentUser.id,
          playerIds: [],
        },
      ]);
      return { ok: true, message: `Squad "${params.name}" created.` };
    },
    [currentUser, mode]
  );

  const updateSquad = useCallback(
    async (params: { squadId: string; name: string; ageGroup: AgeGroup }) => {
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        const { error } = await supabase
          .from('squads')
          .update({ name: params.name.trim(), age_group: params.ageGroup })
          .eq('id', params.squadId);
        if (error) return { ok: false, message: error.message };
      }
      setSquads((prev) =>
        prev.map((s) =>
          s.id === params.squadId ? { ...s, name: params.name.trim(), ageGroup: params.ageGroup } : s
        )
      );
      return { ok: true, message: 'Squad updated.' };
    },
    [mode]
  );

  const assignPlayerToSquad = useCallback(
    async (squadId: string, playerId: string) => {
      const squad = squads.find((s) => s.id === squadId);
      const passport = passports.find((p) => p.id === playerId);
      if (!squad || !passport) return { ok: false, message: 'Squad or player not found.' };

      const playerGroup = deriveAgeGroup(passport.dateOfBirth);
      const order: AgeGroup[] = ['U13', 'U15', 'U17', 'U19', 'Senior'];
      if (order.indexOf(playerGroup) > order.indexOf(squad.ageGroup)) {
        return {
          ok: false,
          message: `Age-group mismatch: ${passport.fullName} (${playerGroup}) is over-age for ${squad.ageGroup} squad.`,
        };
      }
      if (squad.playerIds.includes(playerId)) {
        return { ok: false, message: `${passport.fullName} is already in this squad.` };
      }

      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase && currentUser) {
        const { error } = await supabase.from('squad_players').insert({
          squad_id: squadId,
          player_id: playerId,
          added_by: currentUser.id,
        });
        if (error) return { ok: false, message: error.message };
      }
      setSquads((prev) =>
        prev.map((s) =>
          s.id === squadId ? { ...s, playerIds: [...s.playerIds, playerId] } : s
        )
      );
      return { ok: true, message: `Added ${passport.fullName} to ${squad.name}.` };
    },
    [squads, passports, mode, currentUser]
  );

  const removePlayerFromSquad = useCallback(
    async (squadId: string, playerId: string) => {
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase) {
        await supabase
          .from('squad_players')
          .delete()
          .eq('squad_id', squadId)
          .eq('player_id', playerId);
      }
      setSquads((prev) =>
        prev.map((s) =>
          s.id === squadId
            ? { ...s, playerIds: s.playerIds.filter((pid) => pid !== playerId) }
            : s
        )
      );
    },
    [mode]
  );

  const inviteOrgMember = useCallback(
    async (params: {
      organisationId: string;
      email: string;
      memberRole: 'admin' | 'coach' | 'staff';
    }) => {
      const supabase = getSupabaseClient();
      if (mode === 'supabase' && supabase && currentUser) {
        const { error } = await supabase.rpc('invite_org_member_by_email', {
          p_organisation_id: params.organisationId,
          p_email: params.email.trim(),
          p_member_role: params.memberRole,
        });
        if (error) return { ok: false, message: error.message };
        await hydrateFromSupabase(currentUser.id, currentUser.email);
        return { ok: true, message: `Invited ${params.email} as ${params.memberRole}.` };
      }
      return { ok: false, message: 'Supabase is not configured.' };
    },
    [mode, currentUser, hydrateFromSupabase]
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
    requestGuardianLinkByPassportCode,
    respondToGuardianRequest,
    revokeGuardianLink,
    logSession,
    confirmSession,
    correctSession,
    rejectSession,
    recordCheckIn,
    acknowledgeAlert,
    markNotificationRead,
    saveActionAnalysis,
    syncOfflineQueue,
    updateGuidelinePackRule,
    createOrganisation,
    createSquad,
    updateSquad,
    assignPlayerToSquad,
    removePlayerFromSquad,
    inviteOrgMember,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
