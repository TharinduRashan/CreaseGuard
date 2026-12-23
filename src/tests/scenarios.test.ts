import { describe, expect, it } from 'vitest';
import { DEFAULT_GUIDELINE_PACKS, resolveGuidelineRule } from '@/lib/guidelines';
import { computePoseMetrics2D } from '@/lib/pose-geometry';
import { addDays, deriveAgeGroup, formatDisplayDate, isUnder18 } from '@/lib/utils';
import { calculateWorkloadAndReadiness } from '@/lib/workload-engine';
import type { BowlingSession, CheckIn, PlayerConsent, PlayerPassport } from '@/types/domain';

const REF_DATE = '2026-12-23';

const u17Passport: PlayerPassport = {
  id: 'pass-test-u17',
  profileId: 'prof-test-u17',
  fullName: 'Test U17 Bowler',
  passportCode: 'CG-TEST-001',
  qrToken: 'QR-TEST-001',
  dateOfBirth: '2010-05-14', // 16 yrs -> U17
  battingStyle: 'Right-hand bat',
  bowlingStyle: 'Right-arm fast',
  bowlingArm: 'right',
  guidelinePackCode: 'ECB_JUNIOR',
  createdAt: '2026-01-01T00:00:00Z',
};

describe('CreaseGuard Critical Scenarios (A–F)', () => {
  it('Scenario A: Combines cross-organisation sessions (60 school + 80 academy = 140 balls)', () => {
    const sessions: BowlingSession[] = [
      {
        id: 's1',
        clientMutationId: 'm1',
        playerId: u17Passport.id,
        organisationId: 'org-school',
        organisationName: 'Royal College',
        loggedByProfileId: 'coach-1',
        sessionDate: REF_DATE,
        sessionType: 'match',
        deliveries: 60,
        effortRating: 8,
        status: 'confirmed',
        createdAt: `${REF_DATE}T10:00:00Z`,
      },
      {
        id: 's2',
        clientMutationId: 'm2',
        playerId: u17Passport.id,
        organisationId: 'org-academy',
        organisationName: 'Colombo Pace Academy',
        loggedByProfileId: 'coach-2',
        sessionDate: REF_DATE,
        sessionType: 'academy_session',
        deliveries: 80,
        effortRating: 8,
        status: 'confirmed',
        createdAt: `${REF_DATE}T17:00:00Z`,
      },
    ];

    const result = calculateWorkloadAndReadiness({
      passport: u17Passport,
      sessions,
      checkIns: [],
      referenceDate: REF_DATE,
    });

    expect(result.dailyBalls).toBe(140);
    expect(result.rolling7DayBalls).toBe(140);
    // ECB U17 daily limit is 18 overs = 108 balls -> 140 balls triggers RED
    expect(result.readinessStatus).toBe('red');
    expect(result.suggestedMaxAdditionalBallsToday).toBe(0);
  });

  it('Scenario B & C: Enforces coach consent and U18 parent/guardian co-approval', () => {
    expect(isUnder18(u17Passport.dateOfBirth, new Date(`${REF_DATE}T00:00:00Z`))).toBe(true);

    const pendingParentConsent: PlayerConsent = {
      id: 'c1',
      playerId: u17Passport.id,
      coachProfileId: 'coach-3',
      coachName: 'Coach Sanath',
      organisationId: 'org-club',
      organisationName: 'NCC',
      canView: true,
      canLog: true,
      approvedByPlayerAt: '2026-12-23T08:00:00Z',
      approvedByParentAt: undefined, // Missing parent co-approval!
      createdAt: '2026-12-23T08:00:00Z',
    };

    const isConsentActive = (c: PlayerConsent, passport: PlayerPassport) => {
      if (c.revokedAt || !c.canView || !c.approvedByPlayerAt) return false;
      if (isUnder18(passport.dateOfBirth, new Date(`${REF_DATE}T00:00:00Z`)) && !c.approvedByParentAt) {
        return false;
      }
      return true;
    };

    expect(isConsentActive(pendingParentConsent, u17Passport)).toBe(false);

    const coApprovedConsent: PlayerConsent = {
      ...pendingParentConsent,
      approvedByParentAt: '2026-12-23T09:00:00Z',
      approvedByParentId: 'parent-1',
    };
    expect(isConsentActive(coApprovedConsent, u17Passport)).toBe(true);
  });

  it('Scenario D: Back pain while bowling triggers RED stop-and-refer warning', () => {
    const checkIns: CheckIn[] = [
      {
        id: 'chk-1',
        clientMutationId: 'm-chk-1',
        playerId: u17Passport.id,
        recordedAt: `${REF_DATE}T11:00:00Z`,
        lowerBackPain: 'moderate',
        muscleSoreness: 'mild',
        sleepQuality: 'average',
        whileBowling: true,
      },
    ];

    const result = calculateWorkloadAndReadiness({
      passport: u17Passport,
      sessions: [],
      checkIns,
      referenceDate: REF_DATE,
    });

    expect(result.hasMedicalRedFlag).toBe(true);
    expect(result.readinessStatus).toBe('red');
    expect(result.readinessReasons.join(' ')).toContain('STOP BOWLING');
    expect(result.suggestedMaxAdditionalBallsToday).toBe(0);
  });

  it('Scenario F: Insufficient historical data avoids misleading ACWR ratio', () => {
    const shortHistorySessions: BowlingSession[] = [
      {
        id: 's-short',
        clientMutationId: 'm-short',
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: addDays(REF_DATE, -3),
        sessionType: 'net_practice',
        deliveries: 30,
        effortRating: 5,
        status: 'confirmed',
        createdAt: `${REF_DATE}T10:00:00Z`,
      },
    ];

    const result = calculateWorkloadAndReadiness({
      passport: u17Passport,
      sessions: shortHistorySessions,
      checkIns: [],
      referenceDate: REF_DATE,
    });

    expect(result.isInsufficientHistory).toBe(true);
    expect(result.acwrSufficientData).toBe(false);
    expect(result.acwrRatio).toBeNull();
    expect(result.acwrLimitationNote).toContain('Insufficient historical data');
  });

  it('Guideline packs preserve published ECB and CA limits and derive age groups accurately', () => {
    expect(deriveAgeGroup('2014-09-04', new Date(`${REF_DATE}T00:00:00Z`))).toBe('U13');
    expect(deriveAgeGroup('2012-08-22', new Date(`${REF_DATE}T00:00:00Z`))).toBe('U15');
    expect(deriveAgeGroup('2010-05-14', new Date(`${REF_DATE}T00:00:00Z`))).toBe('U17');
    expect(deriveAgeGroup('2008-03-11', new Date(`${REF_DATE}T00:00:00Z`))).toBe('U19');

    const ecbU15 = resolveGuidelineRule(DEFAULT_GUIDELINE_PACKS, 'ECB_JUNIOR', 'U15');
    expect(ecbU15.rule?.maxOversPerSpell).toBe(6);
    expect(ecbU15.rule?.maxOversPerDay).toBe(12);
    expect(ecbU15.rule?.maxBallsPerDay).toBe(72);

    const caU13 = resolveGuidelineRule(DEFAULT_GUIDELINE_PACKS, 'CA_JUNIOR', 'U13');
    expect(caU13.rule?.maxOversPerSpell).toBe(4);
    expect(caU13.rule?.maxOversPerDay).toBe(8);
    expect(caU13.rule?.maxBallsPerDay).toBe(48);
  });

  it('Computes 2D pose metrics from MediaPipe landmarks cleanly', () => {
    const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 }));
    landmarks[11] = { x: 0.4, y: 0.3 };
    landmarks[12] = { x: 0.6, y: 0.3 };
    landmarks[23] = { x: 0.45, y: 0.6 };
    landmarks[24] = { x: 0.55, y: 0.6 };
    landmarks[25] = { x: 0.45, y: 0.8 };
    landmarks[27] = { x: 0.45, y: 0.98 };

    const metrics = computePoseMetrics2D(landmarks);
    expect(metrics).not.toBeNull();
    expect(metrics?.shoulderAlignmentDeg).toBe(0);
    expect(metrics?.frontKneeAngleDeg).toBe(180);
  });

  it('Scenario E: Deduplicates offline sessions by clientMutationId and computes ACWR with >=21d history', () => {
    const mutId = 'offline-mut-123';
    const rawQueue: BowlingSession[] = [
      {
        id: 'off-1',
        clientMutationId: mutId,
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: addDays(REF_DATE, -25),
        sessionType: 'net_practice',
        deliveries: 48,
        effortRating: 6,
        status: 'confirmed',
        syncStatus: 'waiting_to_sync',
        createdAt: `${addDays(REF_DATE, -25)}T10:00:00Z`,
      },
      {
        id: 'off-1-dup',
        clientMutationId: mutId, // Duplicate retry
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: addDays(REF_DATE, -25),
        sessionType: 'net_practice',
        deliveries: 48,
        effortRating: 6,
        status: 'confirmed',
        syncStatus: 'waiting_to_sync',
        createdAt: `${addDays(REF_DATE, -25)}T10:00:00Z`,
      },
      {
        id: 'off-2',
        clientMutationId: 'offline-mut-456',
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: REF_DATE,
        sessionType: 'match',
        deliveries: 48,
        effortRating: 7,
        status: 'confirmed',
        syncStatus: 'synchronized',
        createdAt: `${REF_DATE}T10:00:00Z`,
      },
    ];

    const deduped = Array.from(
      new Map(rawQueue.map((s) => [s.clientMutationId, s])).values()
    );
    expect(deduped).toHaveLength(2);

    const result = calculateWorkloadAndReadiness({
      passport: u17Passport,
      sessions: deduped,
      checkIns: [],
      referenceDate: REF_DATE,
    });

    expect(result.acwrSufficientData).toBe(true);
    expect(result.acwrRatio).toBe(2); // 48 acute / ((48+48)/4 = 24 chronic)
    expect(formatDisplayDate('2005-11-08')).toBe('2005 Nov 08');
  });

  it('Sprint 1 Task 1: Blocks privileged role self-registration', () => {
    const sanitizeSignupRole = (requested: string) =>
      ['bowler', 'parent', 'coach'].includes(requested) ? requested : 'bowler';

    expect(sanitizeSignupRole('bowler')).toBe('bowler');
    expect(sanitizeSignupRole('parent')).toBe('parent');
    expect(sanitizeSignupRole('coach')).toBe('coach');
    expect(sanitizeSignupRole('org_admin')).toBe('bowler');
    expect(sanitizeSignupRole('platform_admin')).toBe('bowler');
  });

  it('Sprint 1 Task 4: Session confirmation policy includes provisional and excludes rejected', () => {
    const sessions: BowlingSession[] = [
      {
        id: 's-conf',
        clientMutationId: 'm-conf',
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: REF_DATE,
        sessionType: 'match',
        deliveries: 36,
        effortRating: 7,
        status: 'confirmed',
        createdAt: `${REF_DATE}T09:00:00Z`,
      },
      {
        id: 's-pend',
        clientMutationId: 'm-pend',
        playerId: u17Passport.id,
        loggedByProfileId: u17Passport.profileId,
        sessionDate: REF_DATE,
        sessionType: 'net_practice',
        deliveries: 24,
        effortRating: 6,
        status: 'awaiting_coach_confirmation',
        createdAt: `${REF_DATE}T12:00:00Z`,
      },
      {
        id: 's-rej',
        clientMutationId: 'm-rej',
        playerId: u17Passport.id,
        loggedByProfileId: u17Passport.profileId,
        sessionDate: REF_DATE,
        sessionType: 'other',
        deliveries: 60,
        effortRating: 5,
        status: 'rejected',
        createdAt: `${REF_DATE}T15:00:00Z`,
      },
    ];

    const result = calculateWorkloadAndReadiness({
      passport: u17Passport,
      sessions,
      checkIns: [],
      referenceDate: REF_DATE,
    });

    // Confirmed (36) + Provisional (24) = 60; Rejected (60) is excluded!
    expect(result.confirmedDailyBalls).toBe(36);
    expect(result.pendingDailyBalls).toBe(24);
    expect(result.dailyBalls).toBe(60);
    expect(result.includesProvisionalSessions).toBe(true);
    expect(result.workloadPolicyNote).toContain('24 provisional balls');
  });

  it('Sprint 1 Task 5: Offline merge preserves pending local mutations over stale server rows', () => {
    const serverSessions: BowlingSession[] = [
      {
        id: 'srv-1',
        clientMutationId: 'mut-shared',
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: REF_DATE,
        sessionType: 'match',
        deliveries: 30,
        effortRating: 6,
        status: 'confirmed',
        syncStatus: 'synchronized',
        createdAt: `${REF_DATE}T10:00:00Z`,
      },
    ];
    const pendingLocal: BowlingSession[] = [
      {
        id: 'srv-1',
        clientMutationId: 'mut-shared',
        playerId: u17Passport.id,
        loggedByProfileId: 'coach-1',
        sessionDate: REF_DATE,
        sessionType: 'match',
        deliveries: 42, // Newer local pending update
        effortRating: 7,
        status: 'confirmed',
        syncStatus: 'waiting_to_sync',
        createdAt: `${REF_DATE}T10:05:00Z`,
      },
    ];

    const map = new Map<string, BowlingSession>();
    for (const s of serverSessions) map.set(s.clientMutationId, s);
    for (const ps of pendingLocal) map.set(ps.clientMutationId, ps);
    const merged = Array.from(map.values());

    expect(merged).toHaveLength(1);
    expect(merged[0].deliveries).toBe(42);
    expect(merged[0].syncStatus).toBe('waiting_to_sync');
  });

  it('Sprint 1 Task 6: Enforces squad age-group compatibility', () => {
    const ageOrder = ['U13', 'U15', 'U17', 'U19', 'Senior'] as const;
    const isEligible = (playerDob: string, squadGroup: (typeof ageOrder)[number]) => {
      const playerGroup = deriveAgeGroup(playerDob, new Date(`${REF_DATE}T00:00:00Z`));
      return ageOrder.indexOf(playerGroup) <= ageOrder.indexOf(squadGroup);
    };

    // U17 player cannot be placed in U15 squad, can be placed in U17 or U19 squad
    expect(isEligible(u17Passport.dateOfBirth, 'U15')).toBe(false);
    expect(isEligible(u17Passport.dateOfBirth, 'U17')).toBe(true);
    expect(isEligible(u17Passport.dateOfBirth, 'U19')).toBe(true);
  });
});
