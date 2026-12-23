# CreaseGuard — Protect Every Spell, Preserve Every Fast Bowler

**Spirit X 2.0 Sports Technology Platform (University of Moratuwa)**

CreaseGuard is a mobile-first cricket workload management and injury-prevention platform built around one core principle:

> **THE PLAYER OWNS THE DATA. COACHES CONTRIBUTE WITH PERMISSION.**

Young fast bowlers (ages 13–19) often bowl at school, private academies, clubs, and district squads in the same week. CreaseGuard unifies their workload into a single player-owned **Bowling Passport** with parental co-approval for under-18s, offline-first PWA logging, configurable age-group guidelines, and on-device MediaPipe technique review.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, React Router
- **Backend & Security**: Supabase Auth, PostgreSQL, Row Level Security (RLS), Supabase Edge Functions
- **Offline-First PWA**: `vite-plugin-pwa` (Workbox) + IndexedDB (`idb`) mutation queue with `client_mutation_id` deduplication
- **On-Device Computer Vision**: `@mediapipe/tasks-vision` `PoseLandmarker` (runs locally in browser; video never leaves the device by default)
- **Multilingual**: English (`en`), Sinhala (`si`), Tamil (`ta`)

---

## Database & Supabase Setup

SQL migrations are located in `supabase/migrations/`:
1. `001_initial_schema.sql` — 18 normalized tables (`profiles`, `player_passports`, `guardians`, `organisations`, `organisation_members`, `squads`, `squad_players`, `coach_access_requests`, `player_consents`, `sessions`, `check_ins`, `guideline_packs`, `guideline_rules`, `workload_summaries`, `readiness_alerts`, `action_analyses`, `notifications`, `audit_logs`).
2. `002_rls_policies.sql` — Row Level Security policies enforcing player ownership, U18 parent co-approval, coach consent gating, and non-dismissible medical red flags.
3. `003_seed_guidelines.sql` — Published ECB Junior Fast Bowling Directives and Cricket Australia Junior Bowling Guidelines (preserving original overs/day/week units).
4. `004_consent_and_alert_triggers.sql` — Database triggers for U18 co-approval, consent/session audit logging, and `request_access_by_qr` RPC.

Edge Function for external notifications:
- `supabase/functions/dispatch-notification/index.ts`

### Environment Variables

Copy `.env.example` to `.env`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_VAPID_PUBLIC_KEY=
```
Never expose `SUPABASE_SERVICE_ROLE_KEY` in the frontend.

---

## Running Locally

```bash
npm install
npm run dev
```

### Verification Commands

```bash
npm run build   # TypeScript check (tsc -b) + Vite production & PWA build
npm test        # Vitest suite covering Scenarios A–F
```

---

## Competition Demo Walkthrough (Isolated Demo Mode)

When Supabase credentials are not configured, CreaseGuard runs in **Demo Mode** (clearly badged at the top, strictly isolated from live Supabase data):
- **Kavindu Perera (U17 Bowler)**: Demonstrates combined cross-organisation workload across **Royal College Colombo** (48 balls) and **Colombo Pace Academy** (48 balls) today, plus a pending QR access request from **Coach Sanath Jayasinghe (Nondescripts Cricket Club)**.
- **Priyantha Perera (Parent)**: Demonstrates under-18 parental co-approval after Kavindu approves a coach request.
- **Tharindu Silva (U19 Bowler)**: Demonstrates a **RED** critical lower-back pain stop-and-refer alert that coaches cannot dismiss.
- **Aarav Rajapaksa (U13 Bowler)**: Demonstrates explicit insufficient-history handling without a misleading ACWR score.
