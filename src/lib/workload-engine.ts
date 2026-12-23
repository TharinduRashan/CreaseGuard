import { addDays, deriveAgeGroup, toIsoDate } from '@/lib/utils';
import { DEFAULT_GUIDELINE_PACKS, resolveGuidelineRule } from '@/lib/guidelines';
import type {
  BowlingSession,
  CheckIn,
  GuidelinePack,
  PlayerPassport,
  ReadinessAlert,
  ReadinessStatus,
  WorkloadCalculationResult,
} from '@/types/domain';

export interface WorkloadEngineInput {
  passport: Pick<PlayerPassport, 'id' | 'dateOfBirth' | 'guidelinePackCode'>;
  sessions: BowlingSession[];
  checkIns: CheckIn[];
  alerts?: ReadinessAlert[];
  guidelinePacks?: GuidelinePack[];
  referenceDate?: string; // YYYY-MM-DD
}

const ACWR_DISCLAIMER =
  'Monitoring reference only — ACWR is not a scientifically definitive injury predictor.';

export function calculateWorkloadAndReadiness(
  input: WorkloadEngineInput
): WorkloadCalculationResult {
  const referenceDate = input.referenceDate ?? toIsoDate();
  const ageGroup = deriveAgeGroup(input.passport.dateOfBirth, new Date(`${referenceDate}T00:00:00Z`));
  const packs = input.guidelinePacks ?? DEFAULT_GUIDELINE_PACKS;
  const { pack, rule } = resolveGuidelineRule(packs, input.passport.guidelinePackCode, ageGroup);

  // Exclude rejected sessions; include confirmed, corrected, and provisional (awaiting_coach_confirmation)
  // so unconfirmed sessions never disappear from injury-prevention awareness.
  const playerSessions = input.sessions.filter(
    (s) =>
      s.playerId === input.passport.id &&
      s.sessionDate <= referenceDate &&
      s.status !== 'rejected'
  );

  // Group deliveries by date (combined + verified vs provisional)
  const ballsByDate = new Map<string, number>();
  const confirmedByDate = new Map<string, number>();
  const pendingByDate = new Map<string, number>();

  for (const s of playerSessions) {
    ballsByDate.set(s.sessionDate, (ballsByDate.get(s.sessionDate) ?? 0) + s.deliveries);
    if (s.status === 'awaiting_coach_confirmation') {
      pendingByDate.set(s.sessionDate, (pendingByDate.get(s.sessionDate) ?? 0) + s.deliveries);
    } else {
      confirmedByDate.set(
        s.sessionDate,
        (confirmedByDate.get(s.sessionDate) ?? 0) + s.deliveries
      );
    }
  }

  // 1. Daily delivery totals
  const dailyBalls = ballsByDate.get(referenceDate) ?? 0;
  const confirmedDailyBalls = confirmedByDate.get(referenceDate) ?? 0;
  const pendingDailyBalls = pendingByDate.get(referenceDate) ?? 0;

  // 2. Rolling 7-day delivery totals & 3. Bowling days in rolling week
  const weekStart = addDays(referenceDate, -6);
  let rolling7DayBalls = 0;
  let confirmedRolling7DayBalls = 0;
  let pendingRolling7DayBalls = 0;
  let rolling7DayBowlingDays = 0;

  for (let i = 0; i < 7; i += 1) {
    const d = addDays(weekStart, i);
    const balls = ballsByDate.get(d) ?? 0;
    rolling7DayBalls += balls;
    confirmedRolling7DayBalls += confirmedByDate.get(d) ?? 0;
    pendingRolling7DayBalls += pendingByDate.get(d) ?? 0;
    if (balls > 0) rolling7DayBowlingDays += 1;
  }

  const includesProvisionalSessions = pendingRolling7DayBalls > 0 || pendingDailyBalls > 0;
  const workloadPolicyNote = includesProvisionalSessions
    ? `Includes ${pendingRolling7DayBalls} provisional balls awaiting coach confirmation (${confirmedRolling7DayBalls} confirmed in 7d). Rejected sessions are excluded.`
    : 'All counted deliveries are coach-confirmed. Rejected sessions are excluded.';

  // 4. Consecutive bowling days ending on referenceDate
  let consecutiveBowlingDays = 0;
  let cursor = referenceDate;
  while ((ballsByDate.get(cursor) ?? 0) > 0 && consecutiveBowlingDays < 30) {
    consecutiveBowlingDays += 1;
    cursor = addDays(cursor, -1);
  }

  // 5. Four-week workload history (4 x 7-day blocks ending on referenceDate)
  const fourWeekHistory: WorkloadCalculationResult['fourWeekHistory'] = [];
  let rolling28DayBalls = 0;
  for (let w = 3; w >= 0; w -= 1) {
    const blockEnd = addDays(referenceDate, -(w * 7));
    const blockStart = addDays(blockEnd, -6);
    let totalBalls = 0;
    let bowlingDays = 0;
    for (let d = 0; d < 7; d += 1) {
      const dateStr = addDays(blockStart, d);
      const balls = ballsByDate.get(dateStr) ?? 0;
      totalBalls += balls;
      if (balls > 0) bowlingDays += 1;
    }
    rolling28DayBalls += totalBalls;
    fourWeekHistory.push({
      weekLabel: w === 0 ? 'Current 7d' : `Week -${w}`,
      startDate: blockStart,
      endDate: blockEnd,
      totalBalls,
      bowlingDays,
    });
  }

  // 6. Acute-to-Chronic Workload Ratio (only when sufficient historical data exists)
  const earliestSessionDate = playerSessions.reduce<string | null>(
    (min, s) => (min === null || s.sessionDate < min ? s.sessionDate : min),
    null
  );
  const windowStart28 = addDays(referenceDate, -27);
  let daysWithDataInWindow = 0;
  for (const [dateStr, balls] of ballsByDate.entries()) {
    if (dateStr >= windowStart28 && dateStr <= referenceDate && balls > 0) {
      daysWithDataInWindow += 1;
    }
  }

  const historySpanDays = earliestSessionDate
    ? Math.floor(
        (Date.parse(`${referenceDate}T00:00:00Z`) - Date.parse(`${earliestSessionDate}T00:00:00Z`)) /
          86_400_000
      ) + 1
    : 0;

  const chronicWeeklyAvg = rolling28DayBalls / 4;
  const isInsufficientHistory = historySpanDays < 21 || chronicWeeklyAvg <= 0;
  const acwrSufficientData = !isInsufficientHistory;
  const acwrRatio = acwrSufficientData
    ? Number((rolling7DayBalls / chronicWeeklyAvg).toFixed(2))
    : null;
  const acwrLimitationNote = acwrSufficientData
    ? ACWR_DISCLAIMER
    : 'Insufficient historical data (minimum 21 days of workload history required). Displaying workload totals without a misleading ACWR score.';

  // 7. Check recent pain & fatigue check-ins (last 48 hours relative to referenceDate)
  const twoDaysAgo = addDays(referenceDate, -2);
  const recentCheckIns = input.checkIns
    .filter((c) => c.playerId === input.passport.id && c.recordedAt.slice(0, 10) >= twoDaysAgo)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const latestCheckIn = recentCheckIns[0];

  const unacknowledgedMedicalAlert = (input.alerts ?? []).some(
    (a) => a.playerId === input.passport.id && a.isMedicalRedFlag && !a.acknowledgedAt
  );

  const hasBackPainRedFlag =
    unacknowledgedMedicalAlert ||
    (latestCheckIn !== undefined &&
      ((latestCheckIn.lowerBackPain !== 'none' && latestCheckIn.whileBowling) ||
        latestCheckIn.lowerBackPain === 'moderate' ||
        latestCheckIn.lowerBackPain === 'severe'));

  // 8. Determine Readiness Status (GREEN / AMBER / RED)
  let readinessStatus: ReadinessStatus = 'green';
  const reasons: string[] = [];

  if (hasBackPainRedFlag) {
    readinessStatus = 'red';
    reasons.push(
      'Lower-back pain reported. STOP BOWLING. Do not continue this session. Please speak with a qualified sports doctor or physiotherapist.'
    );
  }

  if (rule) {
    if (dailyBalls > rule.maxBallsPerDay) {
      readinessStatus = 'red';
      reasons.push(
        `Daily workload (${dailyBalls} balls) exceeds ${pack?.code ?? 'guideline'} ${ageGroup} daily limit of ${rule.maxBallsPerDay} balls (${rule.maxOversPerDay} overs).`
      );
    } else if (
      dailyBalls >= Math.round((rule.maxBallsPerDay * rule.amberThresholdPct) / 100) &&
      dailyBalls > 0
    ) {
      if (readinessStatus === 'green') readinessStatus = 'amber';
      reasons.push(
        `Daily workload (${dailyBalls} balls) has reached ${rule.amberThresholdPct}%+ of the ${rule.maxBallsPerDay}-ball daily limit.`
      );
    }

    if (rolling7DayBowlingDays > rule.maxBowlingDaysPerWeek) {
      readinessStatus = 'red';
      reasons.push(
        `Rolling 7-day bowling frequency (${rolling7DayBowlingDays} days) exceeds the ${ageGroup} limit of ${rule.maxBowlingDaysPerWeek} days/week.`
      );
    } else if (rolling7DayBowlingDays === rule.maxBowlingDaysPerWeek) {
      if (readinessStatus === 'green') readinessStatus = 'amber';
      reasons.push(
        `Reached maximum recommended ${rule.maxBowlingDaysPerWeek} bowling days in the rolling 7-day window.`
      );
    }
  }

  if (consecutiveBowlingDays >= 4 && (ageGroup === 'U13' || ageGroup === 'U15')) {
    readinessStatus = 'red';
    reasons.push(
      `${consecutiveBowlingDays} consecutive bowling days without a rest day for ${ageGroup} bowler.`
    );
  } else if (consecutiveBowlingDays >= 3) {
    if (readinessStatus === 'green') readinessStatus = 'amber';
    reasons.push(`${consecutiveBowlingDays} consecutive bowling days logged; recovery day advised.`);
  }

  if (latestCheckIn) {
    if (latestCheckIn.lowerBackPain === 'mild' && !latestCheckIn.whileBowling) {
      if (readinessStatus === 'green') readinessStatus = 'amber';
      reasons.push('Mild lower-back discomfort reported on latest pre-session check-in.');
    }
    if (
      latestCheckIn.muscleSoreness === 'severe' ||
      (latestCheckIn.sleepQuality === 'poor' && latestCheckIn.muscleSoreness === 'moderate')
    ) {
      if (readinessStatus === 'green') readinessStatus = 'amber';
      reasons.push('Elevated muscle soreness / poor sleep recovery reported.');
    }
  }

  if (reasons.length === 0) {
    reasons.push(
      rule
        ? `Within ${pack?.name ?? 'configured'} (${ageGroup}) workload limits with no reported red flags.`
        : 'No configured workload thresholds breached and no reported red flags.'
    );
  }

  let suggestedNextAction = 'Normal training permitted within age-group spell and daily limits.';
  if (readinessStatus === 'red') {
    suggestedNextAction = hasBackPainRedFlag
      ? 'STOP BOWLING immediately and consult a qualified sports doctor or physiotherapist.'
      : 'Mandatory rest day. Do not bowl additional deliveries today.';
  } else if (readinessStatus === 'amber') {
    suggestedNextAction =
      'Monitor closely, cap spell length, and schedule at least 1 recovery day before the next high-intensity session.';
  }

  let suggestedMaxAdditionalBallsToday: number | null = null;
  if (readinessStatus === 'red') {
    suggestedMaxAdditionalBallsToday = 0;
  } else if (rule) {
    suggestedMaxAdditionalBallsToday = Math.max(0, rule.maxBallsPerDay - dailyBalls);
  }

  return {
    referenceDate,
    ageGroup,
    guidelinePackName: pack?.name ?? 'No active guideline pack',
    dailyBalls,
    confirmedDailyBalls,
    pendingDailyBalls,
    rolling7DayBalls,
    confirmedRolling7DayBalls,
    pendingRolling7DayBalls,
    includesProvisionalSessions,
    workloadPolicyNote,
    rolling7DayBowlingDays,
    consecutiveBowlingDays,
    fourWeekHistory,
    rolling28DayBalls,
    daysWithDataInWindow,
    acwrRatio,
    acwrSufficientData,
    acwrLimitationNote,
    readinessStatus,
    readinessReasons: reasons,
    suggestedNextAction,
    suggestedMaxAdditionalBallsToday,
    appliedRule: rule,
    hasMedicalRedFlag: hasBackPainRedFlag,
    isInsufficientHistory,
  };
}
