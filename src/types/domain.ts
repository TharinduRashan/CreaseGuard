export type UserRole =
  | 'bowler'
  | 'parent'
  | 'coach'
  | 'org_admin'
  | 'platform_admin';

export type LanguageCode = 'en' | 'si' | 'ta';

export type AgeGroup = 'U13' | 'U15' | 'U17' | 'U19' | 'Senior';

export type BowlingArm = 'right' | 'left';

export type OrganisationType = 'school' | 'academy' | 'club' | 'district' | 'national';

export type SessionType =
  | 'match'
  | 'net_practice'
  | 'training'
  | 'academy_session'
  | 'other';

export type SessionStatus =
  | 'confirmed'
  | 'awaiting_coach_confirmation'
  | 'corrected'
  | 'rejected';

export type PainLevel = 'none' | 'mild' | 'moderate' | 'severe';

export type SleepQuality = 'good' | 'average' | 'poor';

export type ReadinessStatus = 'green' | 'amber' | 'red';

export type AccessRequestStatus =
  | 'pending_player'
  | 'pending_parent'
  | 'approved'
  | 'rejected'
  | 'revoked';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type SyncStatus =
  | 'saved_locally'
  | 'waiting_to_sync'
  | 'synchronized'
  | 'sync_failed';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  preferredLanguage: LanguageCode;
  avatarUrl?: string;
  createdAt: string;
}

export interface Organisation {
  id: string;
  name: string;
  type: OrganisationType;
  district?: string;
  province?: string;
  country: string;
  contactEmail?: string;
  subscriptionTier: 'community' | 'school' | 'academy_pro';
}

export interface OrganisationMember {
  id: string;
  organisationId: string;
  profileId: string;
  memberRole: 'admin' | 'coach' | 'staff';
  status: 'invited' | 'active' | 'suspended';
  joinedAt: string;
}

export interface PlayerPassport {
  id: string;
  profileId: string;
  fullName: string;
  avatarUrl?: string;
  passportCode: string;
  qrToken: string;
  dateOfBirth: string;
  battingStyle: string;
  bowlingStyle: string;
  bowlingArm: BowlingArm;
  primaryOrganisationId?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  guidelinePackCode: string;
  createdAt: string;
}

export interface GuardianLink {
  id: string;
  playerId: string;
  guardianProfileId: string;
  guardianName: string;
  guardianEmail: string;
  relationship: string;
  isPrimary: boolean;
}

export interface GuardianLinkRequest {
  id: string;
  playerId: string;
  parentProfileId: string;
  parentName: string;
  parentEmail: string;
  relationship: string;
  verificationNote?: string;
  status: 'pending_player' | 'approved' | 'rejected' | 'revoked';
  decidedAt?: string;
  createdAt: string;
}

export interface CoachAccessRequest {
  id: string;
  playerId: string;
  coachProfileId: string;
  coachName: string;
  organisationId: string;
  organisationName: string;
  requestedView: boolean;
  requestedLog: boolean;
  status: AccessRequestStatus;
  playerDecisionAt?: string;
  parentDecisionAt?: string;
  parentProfileId?: string;
  notes?: string;
  createdAt: string;
}

export interface PlayerConsent {
  id: string;
  playerId: string;
  coachProfileId: string;
  coachName: string;
  organisationId: string;
  organisationName: string;
  canView: boolean;
  canLog: boolean;
  approvedByPlayerAt?: string;
  approvedByParentAt?: string;
  approvedByParentId?: string;
  revokedAt?: string;
  revokedBy?: string;
  createdAt: string;
}

export interface BowlingSession {
  id: string;
  clientMutationId: string;
  playerId: string;
  organisationId?: string;
  organisationName?: string;
  loggedByProfileId: string;
  loggedByName?: string;
  sessionDate: string; // YYYY-MM-DD
  sessionType: SessionType;
  deliveries: number;
  effortRating: number; // 1-10
  notes?: string;
  status: SessionStatus;
  confirmedByProfileId?: string;
  confirmedAt?: string;
  originalDeliveries?: number;
  syncStatus?: SyncStatus;
  createdAt: string;
}

export interface CheckIn {
  id: string;
  clientMutationId: string;
  playerId: string;
  sessionId?: string;
  recordedAt: string;
  lowerBackPain: PainLevel;
  muscleSoreness: PainLevel;
  sleepQuality: SleepQuality;
  fatigueLevel?: number;
  whileBowling: boolean;
  syncStatus?: SyncStatus;
}

export interface GuidelineRule {
  id: string;
  packId: string;
  ageGroup: AgeGroup;
  maxOversPerSpell: number;
  maxOversPerDay: number;
  maxBallsPerDay: number;
  maxBowlingDaysPerWeek: number;
  minRestDaysAfterSpell: number;
  restRequirements: string;
  amberThresholdPct: number;
}

export interface GuidelinePack {
  id: string;
  code: string;
  name: string;
  source: string;
  version: string;
  effectiveDate: string;
  isActive: boolean;
  notes?: string;
  rules: GuidelineRule[];
}

export interface WorkloadCalculationResult {
  referenceDate: string;
  ageGroup: AgeGroup;
  guidelinePackName: string;
  dailyBalls: number;
  confirmedDailyBalls: number;
  pendingDailyBalls: number;
  rolling7DayBalls: number;
  confirmedRolling7DayBalls: number;
  pendingRolling7DayBalls: number;
  includesProvisionalSessions: boolean;
  workloadPolicyNote: string;
  rolling7DayBowlingDays: number;
  consecutiveBowlingDays: number;
  fourWeekHistory: Array<{
    weekLabel: string;
    startDate: string;
    endDate: string;
    totalBalls: number;
    bowlingDays: number;
  }>;
  rolling28DayBalls: number;
  daysWithDataInWindow: number;
  acwrRatio: number | null;
  acwrSufficientData: boolean;
  acwrLimitationNote: string;
  readinessStatus: ReadinessStatus;
  readinessReasons: string[];
  suggestedNextAction: string;
  suggestedMaxAdditionalBallsToday: number | null;
  appliedRule: GuidelineRule | null;
  hasMedicalRedFlag: boolean;
  isInsufficientHistory: boolean;
}

export interface ReadinessAlert {
  id: string;
  playerId: string;
  alertType: 'back_pain_stop' | 'workload_red' | 'workload_amber' | 'rest_required';
  severity: AlertSeverity;
  title: string;
  message: string;
  isMedicalRedFlag: boolean;
  triggeredByCheckInId?: string;
  triggeredBySessionId?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  createdAt: string;
}

export interface Squad {
  id: string;
  organisationId: string;
  name: string;
  ageGroup: AgeGroup;
  season: string;
  coachProfileId?: string;
  playerIds: string[];
}

export interface ActionAnalysis {
  id: string;
  playerId: string;
  coachProfileId?: string;
  recordedDate: string;
  fps?: number;
  backFootContactMs?: number;
  frontFootContactMs?: number;
  ballReleaseMs?: number;
  phaseDetectionSource: 'estimated' | 'coach_confirmed';
  shoulderAlignmentDeg?: number;
  hipAlignmentDeg?: number;
  frontKneeAngleDeg?: number;
  trunkLeanDeg?: number;
  observations: string;
  coachConfirmed: boolean;
  videoSharedExplicitly: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  recipientProfileId: string;
  playerId?: string;
  eventType:
    | 'access_request'
    | 'access_approved'
    | 'access_revoked'
    | 'critical_back_pain'
    | 'workload_warning'
    | 'weekly_summary';
  title: string;
  body: string;
  readAt?: string;
  deliveryChannel: 'in_app' | 'web_push' | 'email';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorProfileId?: string;
  actorName?: string;
  entityType: string;
  entityId: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface OfflineQueueItem {
  id: string;
  clientMutationId: string;
  kind: 'session' | 'check_in';
  payload: BowlingSession | CheckIn;
  status: SyncStatus;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}
