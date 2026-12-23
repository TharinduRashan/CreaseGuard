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
import { generateUuid, isUnder18, toIsoDate } from '@/lib/utils';
import { calculateWorkloadAndReadiness } from '@/lib/workload-engine';
import type {
  ActionAnalysis,
  AppNotification,
  AuditLogEntry,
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

  // Workload helper
  getPlayerWorkload: (playerId: string) => WorkloadCalculationResult | null;

  // Consent & QR workflow
  requestCoachAccessByQr: (params: {
    qrToken: string;
    organisationId: string;
    requestedView: boolean;
    requestedLog: boolean;
    notes?: string;
  }) => { ok: boolean; message: string };
  respondToAccessRequest: (
    requestId: string,
    actor: 'player' | 'parent',
    approve: boolean
  ) => { ok: boolean; message: string };
  revokeConsent: (consentId: string) => void;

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
  confirmSession: (sessionId: string) => void;
  correctSession: (sessionId: string, newDeliveries: number, notes?: string) => void;
  recordCheckIn: (params: {
    playerId: string;
    lowerBackPain: PainLevel;
    muscleSoreness: PainLevel;
    sleepQuality: SleepQuality;
    fatigueLevel?: number;
    whileBowling: boolean;
  }) => Promise<{ ok: boolean; criticalStop: boolean }>;

  // Alerts & Notifications
  acknowledgeAlert: (alertId: string) => { ok: boolean; message: string };
  markNotificationRead: (notificationId: string) => void;

  // Action Analysis
  saveActionAnalysis: (analysis: Omit<ActionAnalysis, 'id' | 'createdAt'>) => void;

  // Offline Sync
  syncOfflineQueue: () => Promise<void>;

  // Admin actions
  updateGuidelinePackRule: (
    packId: string,
    ruleId: string,
    patch: { maxOversPerSpell?: number; maxOversPerDay?: number; maxBowlingDaysPerWeek?: number }
  ) => void;
  createOrganisation: (name: string, type: Organisation['type'], district: string) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabaseConfigured = isSupabaseConfigured();
  const [mode, setMode] = useState<'demo' | 'supabase'>('demo');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [currentUser, setCurrentUser] = useState<Profile | null>(DEMO_PROFILES[0]);
  const [allProfiles] = useState<Profile[]>(DEMO_PROFILES);
  const [organisations, setOrganisations] = useState<Organisation[]>(DEMO_ORGANISATIONS);
  const [orgMembers] = useState<OrganisationMember[]>(DEMO_ORG_MEMBERS);
  const [passports] = useState<PlayerPassport[]>(DEMO_PASSPORTS);
  const [guardians] = useState<GuardianLink[]>(DEMO_GUARDIANS);
  const [accessRequests, setAccessRequests] = useState<CoachAccessRequest[]>(DEMO_ACCESS_REQUESTS);
  const [consents, setConsents] = useState<PlayerConsent[]>(DEMO_CONSENTS);
  const [sessions, setSessions] = useState<BowlingSession[]>(DEMO_SESSIONS);
  const [checkIns, setCheckIns] = useState<CheckIn[]>(DEMO_CHECK_INS);
  const [alerts, setAlerts] = useState<ReadinessAlert[]>(DEMO_ALERTS);
  const [squads] = useState<Squad[]>(DEMO_SQUADS);
  const [guidelinePacks, setGuidelinePacks] = useState<GuidelinePack[]>(DEFAULT_GUIDELINE_PACKS);
  const [actionAnalyses, setActionAnalyses] = useState<ActionAnalysis[]>(DEMO_ACTION_ANALYSES);
  const [notifications, setNotifications] = useState<AppNotification[]>(DEMO_NOTIFICATIONS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(DEMO_AUDIT_LOGS);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const syncOfflineQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    setIsSyncing(true);
    try {
      const queue = await getOfflineQueue();
      const pending = queue.filter(
        (q) => q.status === 'waiting_to_sync' || q.status === 'saved_locally' || q.status === 'sync_failed'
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

  const switchDemoUser = useCallback((profileId: string) => {
    const found = DEMO_PROFILES.find((p) => p.id === profileId) ?? null;
    setMode('demo');
    setCurrentUser(found);
    if (found) setLanguage(found.preferredLanguage);
  }, []);

  const signOutDemo = useCallback(() => {
    setCurrentUser(null);
  }, []);

  const signInSupabase = useCallback(async (email: string, password: string): Promise<string | null> => {
    const supabase = getSupabaseClient();
    if (!supabase) return 'Supabase credentials are not configured in .env.';
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    if (data.user) {
      setMode('supabase');
      setCurrentUser({
        id: data.user.id,
        email: data.user.email ?? email,
        fullName: (data.user.user_metadata?.full_name as string) ?? email,
        role: ((data.user.user_metadata?.role as Profile['role']) ?? 'bowler'),
        preferredLanguage: 'en',
        createdAt: data.user.created_at,
      });
    }
    return null;
  }, []);

  const signUpSupabase = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      role: Profile['role']
    ): Promise<string | null> => {
      const supabase = getSupabaseClient();
      if (!supabase) return 'Supabase credentials are not configured in .env.';
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role } },
      });
      if (error) return error.message;
      return null;
    },
    []
  );

  const signOutSupabase = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    setCurrentUser(null);
    setMode('demo');
  }, []);

  const authorizedPassports = useMemo(() => {
    if (!currentUser) return [];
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
  }, [currentUser, passports, guardians, consents, orgMembers]);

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
    (params: {
      qrToken: string;
      organisationId: string;
      requestedView: boolean;
      requestedLog: boolean;
      notes?: string;
    }) => {
      if (!currentUser || currentUser.role !== 'coach') {
        return { ok: false, message: 'Only coaches can submit QR access requests.' };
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
    [currentUser, passports, organisations]
  );

  const respondToAccessRequest = useCallback(
    (requestId: string, actor: 'player' | 'parent', approve: boolean) => {
      const req = accessRequests.find((r) => r.id === requestId);
      if (!req) return { ok: false, message: 'Request not found.' };
      const passport = passports.find((p) => p.id === req.playerId);
      if (!passport) return { ok: false, message: 'Player passport not found.' };
      const under18 = isUnder18(passport.dateOfBirth);
      const now = new Date().toISOString();

      if (!approve) {
        setAccessRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r))
        );
        return { ok: true, message: 'Access request rejected.' };
      }

      if (actor === 'player') {
        if (under18) {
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
      }

      // Grant active consent (either >=18 player approval or U18 parent co-approval)
      const playerApprovedAt = req.playerDecisionAt ?? now;
      const parentApprovedAt = actor === 'parent' ? now : undefined;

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
    [accessRequests, passports, guardians, currentUser]
  );

  const revokeConsent = useCallback(
    (consentId: string) => {
      const now = new Date().toISOString();
      const target = consents.find((c) => c.id === consentId);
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
    [consents, currentUser, passports]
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

      // Deduplicate by clientMutationId
      setSessions((prev) => {
        if (prev.some((s) => s.clientMutationId === clientMutationId)) return prev;
        const next = [newSession, ...prev];
        void cacheSessionsLocally(next);
        return next;
      });

      if (offline) {
        const qItem: OfflineQueueItem = {
          id: generateUuid(),
          clientMutationId,
          kind: 'session',
          payload: newSession,
          status: 'waiting_to_sync',
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        };
        await enqueueOfflineMutation(qItem);
        setOfflineQueue(await getOfflineQueue());
      }

      // Recalculate workload & emit alerts if Amber/Red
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
    [currentUser, organisations, passports, sessions, checkIns, alerts, guidelinePacks]
  );

  const confirmSession = useCallback(
    (sessionId: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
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
    [currentUser]
  );

  const correctSession = useCallback(
    (sessionId: string, newDeliveries: number, notes?: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const target = sessions.find((s) => s.id === sessionId);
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
    [currentUser, sessions]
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

      setCheckIns((prev) => {
        const next = [newCheckIn, ...prev];
        void cacheCheckInsLocally(next);
        return next;
      });

      if (offline) {
        await enqueueOfflineMutation({
          id: generateUuid(),
          clientMutationId,
          kind: 'check_in',
          payload: newCheckIn,
          status: 'waiting_to_sync',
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

        // Notify Player + Guardian + Every linked authorised coach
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
    [passports, guardians, consents]
  );

  const acknowledgeAlert = useCallback(
    (alertId: string) => {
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
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId ? { ...a, acknowledgedBy: currentUser.id, acknowledgedAt: now } : a
        )
      );
      return { ok: true, message: 'Alert acknowledged.' };
    },
    [currentUser, alerts]
  );

  const markNotificationRead = useCallback((notificationId: string) => {
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: now } : n))
    );
  }, []);

  const saveActionAnalysis = useCallback((analysis: Omit<ActionAnalysis, 'id' | 'createdAt'>) => {
    setActionAnalyses((prev) => [
      {
        ...analysis,
        id: generateUuid(),
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  }, []);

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
    (name: string, type: Organisation['type'], district: string) => {
      setOrganisations((prev) => [
        ...prev,
        {
          id: generateUuid(),
          name,
          type,
          district,
          country: 'Sri Lanka',
          subscriptionTier: 'community',
        },
      ]);
    },
    []
  );

  const value: AppDataContextValue = {
    mode,
    supabaseConfigured,
    isOnline,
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
