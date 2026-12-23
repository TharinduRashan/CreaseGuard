import type { AgeGroup, GuidelinePack, GuidelineRule } from '@/types/domain';

export const DEFAULT_GUIDELINE_PACKS: GuidelinePack[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    code: 'ECB_JUNIOR',
    name: 'ECB Junior Fast Bowling Directives',
    source: 'England and Wales Cricket Board (ECB)',
    version: '2024.1',
    effectiveDate: '2024-01-01',
    isActive: true,
    notes:
      'Published ECB junior fast bowling match/session directives. Original units in overs (6 legal deliveries per over).',
    rules: [
      {
        id: 'ecb-u13',
        packId: '11111111-1111-4111-8111-111111111101',
        ageGroup: 'U13',
        maxOversPerSpell: 5,
        maxOversPerDay: 10,
        maxBallsPerDay: 60,
        maxBowlingDaysPerWeek: 3,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'Max 5 overs per spell, 10 overs per day. Minimum 1 rest day between high-volume bowling days; max 3 bowling days/week.',
        amberThresholdPct: 80,
      },
      {
        id: 'ecb-u15',
        packId: '11111111-1111-4111-8111-111111111101',
        ageGroup: 'U15',
        maxOversPerSpell: 6,
        maxOversPerDay: 12,
        maxBallsPerDay: 72,
        maxBowlingDaysPerWeek: 3,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'Max 6 overs per spell, 12 overs per day. Minimum 1 rest day between high-volume bowling days; max 3 bowling days/week.',
        amberThresholdPct: 80,
      },
      {
        id: 'ecb-u17',
        packId: '11111111-1111-4111-8111-111111111101',
        ageGroup: 'U17',
        maxOversPerSpell: 7,
        maxOversPerDay: 18,
        maxBallsPerDay: 108,
        maxBowlingDaysPerWeek: 4,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'Max 7 overs per spell, 18 overs per day. Avoid consecutive high-intensity match days; max 4 bowling days/week.',
        amberThresholdPct: 80,
      },
      {
        id: 'ecb-u19',
        packId: '11111111-1111-4111-8111-111111111101',
        ageGroup: 'U19',
        maxOversPerSpell: 7,
        maxOversPerDay: 18,
        maxBallsPerDay: 108,
        maxBowlingDaysPerWeek: 4,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'Max 7 overs per spell, 18 overs per day (ECB U19 directive). Schedule recovery days after match spells.',
        amberThresholdPct: 80,
      },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    code: 'CA_JUNIOR',
    name: 'Cricket Australia Junior Fast Bowling Guidelines',
    source: 'Cricket Australia (CA)',
    version: '2024.1',
    effectiveDate: '2024-01-01',
    isActive: true,
    notes:
      'Published Cricket Australia junior pace bowling workload recommendations. Original units in overs.',
    rules: [
      {
        id: 'ca-u13',
        packId: '11111111-1111-4111-8111-111111111102',
        ageGroup: 'U13',
        maxOversPerSpell: 4,
        maxOversPerDay: 8,
        maxBallsPerDay: 48,
        maxBowlingDaysPerWeek: 3,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'CA U13: Max 4 overs per spell, 8 overs per day, max 3 bowling days/week with rest day between sessions.',
        amberThresholdPct: 80,
      },
      {
        id: 'ca-u15',
        packId: '11111111-1111-4111-8111-111111111102',
        ageGroup: 'U15',
        maxOversPerSpell: 5,
        maxOversPerDay: 10,
        maxBallsPerDay: 60,
        maxBowlingDaysPerWeek: 3,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'CA U15: Max 5 overs per spell, 10 overs per day, max 3 bowling days/week with recovery between heavy days.',
        amberThresholdPct: 80,
      },
      {
        id: 'ca-u17',
        packId: '11111111-1111-4111-8111-111111111102',
        ageGroup: 'U17',
        maxOversPerSpell: 6,
        maxOversPerDay: 14,
        maxBallsPerDay: 84,
        maxBowlingDaysPerWeek: 4,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'CA U17: Max 6 overs per spell, 14 overs per day, max 4 bowling days/week.',
        amberThresholdPct: 80,
      },
      {
        id: 'ca-u19',
        packId: '11111111-1111-4111-8111-111111111102',
        ageGroup: 'U19',
        maxOversPerSpell: 8,
        maxOversPerDay: 16,
        maxBallsPerDay: 96,
        maxBowlingDaysPerWeek: 4,
        minRestDaysAfterSpell: 1,
        restRequirements:
          'CA U19: Max 8 overs per spell, 16 overs per day, max 4 bowling days/week.',
        amberThresholdPct: 80,
      },
    ],
  },
];

export function resolveGuidelineRule(
  packs: GuidelinePack[],
  packCode: string,
  ageGroup: AgeGroup
): { pack: GuidelinePack | null; rule: GuidelineRule | null } {
  const pack = packs.find((p) => p.code === packCode && p.isActive) ?? packs[0] ?? null;
  if (!pack) return { pack: null, rule: null };
  // For Senior players, do not invent junior limits unless explicitly configured
  const rule = pack.rules.find((r) => r.ageGroup === ageGroup) ?? null;
  return { pack, rule };
}
