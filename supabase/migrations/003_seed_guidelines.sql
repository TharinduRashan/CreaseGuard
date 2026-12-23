-- ============================================================================
-- CreaseGuard: Seed Published Junior Fast Bowling Guideline Packs
-- Migration: 003_seed_guidelines.sql
-- Preserves original units (overs per spell, overs per day, bowling days/week)
-- ============================================================================

INSERT INTO guideline_packs (id, code, name, source, version, effective_date, is_active, notes)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'ECB_JUNIOR',
    'ECB Junior Fast Bowling Directives',
    'England and Wales Cricket Board (ECB)',
    '2024.1',
    '2024-01-01',
    TRUE,
    'Published ECB junior fast bowling match/session directives. Original units in overs (6 balls/over).'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'CA_JUNIOR',
    'Cricket Australia Junior Fast Bowling Guidelines',
    'Cricket Australia (CA)',
    '2024.1',
    '2024-01-01',
    TRUE,
    'Published Cricket Australia junior pace bowling workload recommendations. Original units in overs.'
  )
ON CONFLICT (code) DO NOTHING;

-- ECB Junior Fast Bowling Directives
INSERT INTO guideline_rules (
  pack_id, age_group, max_overs_per_spell, max_overs_per_day, max_balls_per_day,
  max_bowling_days_per_week, min_rest_days_after_spell, rest_requirements, amber_threshold_pct
)
VALUES
  (
    '11111111-1111-4111-8111-111111111101', 'U13',
    5, 10, 60, 3, 1,
    'Maximum 5 overs per spell, 10 overs per day. Minimum 1 rest day between high-volume bowling days; max 3 bowling days/week recommended.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111101', 'U15',
    6, 12, 72, 3, 1,
    'Maximum 6 overs per spell, 12 overs per day. Minimum 1 rest day between high-volume bowling days; max 3 bowling days/week recommended.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111101', 'U17',
    7, 18, 108, 4, 1,
    'Maximum 7 overs per spell, 18 overs per day. Avoid consecutive high-intensity match days; max 4 bowling days/week.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111101', 'U19',
    7, 18, 108, 4, 1,
    'Maximum 7 overs per spell, 18 overs per day (ECB U19 directive). Schedule recovery days after match spells.',
    80
  ),
  -- Cricket Australia Junior Bowling Guidelines
  (
    '11111111-1111-4111-8111-111111111102', 'U13',
    4, 8, 48, 3, 1,
    'CA U13: Max 4 overs per spell, 8 overs per day, max 3 bowling days/week with rest day between sessions.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111102', 'U15',
    5, 10, 60, 3, 1,
    'CA U15: Max 5 overs per spell, 10 overs per day, max 3 bowling days/week with recovery between heavy days.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111102', 'U17',
    6, 14, 84, 4, 1,
    'CA U17: Max 6 overs per spell, 14 overs per day, max 4 bowling days/week.',
    80
  ),
  (
    '11111111-1111-4111-8111-111111111102', 'U19',
    8, 16, 96, 4, 1,
    'CA U19: Max 8 overs per spell, 16 overs per day, max 4 bowling days/week.',
    80
  )
ON CONFLICT (pack_id, age_group) DO NOTHING;
