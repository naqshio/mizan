# MIZAN Implementation Plan

Rules for every task:
- One task equals one commit, authored with `git commit --author="Hamza Mehraz <iamhamzamehraz@gmail.com>" -m "<message>"`. No `Co-authored-by` trailers.
- A task is done when its tests pass, `tsc --noEmit` and lint are clean, and the listed acceptance check holds.
- No hardcoded metrics or mock data in any task (see steering). Empty states render `0` or an explanation.
- Requirement IDs refer to `requirements.md`.

Phases:
1. Foundation and Data (T01 to T14)
2. Identity, Super Admin and Scholar Studio (T15 to T27)
3. Verification Engine, AI Layer and Public API (T28 to T41)
4. Public Experience: Acts I to IV (T42 to T65)
5. Autonomous Worker, Extension and Launch Hardening (T66 to T80)

---

## Phase 1: Foundation and Data

- [ ] T01 Scaffold pnpm monorepo (`apps/web`, `packages/shared`, `workers/scanner`, `extension`, `supabase`), root `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`.
  Commit: `chore(infra): scaffold pnpm monorepo with strict TypeScript base` | NFR-7
- [ ] T02 Initialize Next.js 15 App Router app with Tailwind CSS, ESLint, Prettier, and `import "server-only"` lint rule.
  Commit: `feat(web): initialize Next.js 15 app with Tailwind and lint rules` | NFR-7
- [ ] T03 Add design tokens (Obsidian `#0B1010`, Gold `#D6B46E`, Emerald `#075C49`), fonts (editorial serif, geometric sans) via `next/font`, and a contrast test that asserts every token pairing used for text is >= 4.5:1.
  Commit: `feat(web): add brand design tokens and contrast test` | R1.2, NFR-4
- [ ] T04 Add CI workflow: typecheck, lint, Vitest, build, gitleaks, `pnpm audit --prod`.
  Commit: `ci(infra): add typecheck, lint, test, build and secret scan workflow` | NFR-7, NFR-8
- [ ] T05 Initialize Supabase project config with `enable_signup = false`, plus a CI script asserting it.
  Commit: `chore(db): initialize Supabase config with public signup disabled` | R6.5
- [ ] T06 Migration 0001: extensions and enum types.
  Commit: `chore(db): add extensions and enum types` | design 2.1
- [ ] T07 Migration 0002: `profiles`, `scholars`, role helper functions, update guard trigger, identity RLS.
  Commit: `feat(db): add identity tables, role helpers and RLS` | NFR-3, R6.1
- [ ] T08 Migration 0003: knowledge base tables (`sources`, `primary_sources`, `narrative_categories`, `verified_claims`, citations, perspectives, embeddings, translations, quotes, timeline) with constraints, indexes, and `validate_publish` trigger.
  Commit: `feat(db): add knowledge base schema with publish validation` | R2.11 to R2.14, R2.21, R2.24
- [ ] T09 Migration 0004: knowledge base RLS policies (published-only public reads, no direct scholar writes).
  Commit: `feat(db): add knowledge base RLS policies` | NFR-3
- [ ] T10 Migration 0005: scanning tables (`scan_targets`, `scanned_events`, `auto_replies`, `scholar_alerts`, `worker_runs`, `platform_limits`) with dedupe indexes and RLS.
  Commit: `feat(db): add scanning, reply and alert schema with RLS` | R5.5, R5.8
- [ ] T11 Migration 0006: community, inquiries, courses, lessons, api keys, rate limits, AI cache/usage, append-only audit log, with RLS.
  Commit: `feat(db): add community, platform and audit tables with RLS` | R2.33, R4.4, NFR-10
- [ ] T12 Migration 0007: RPCs (`match_claims`, `upsert_scholar_alert`, `claim_alert`, `publish_claim`, `analytics_*`, `scholar_dashboard`, `engineering_telemetry`, `purge_old_excerpts`) with grants.
  Commit: `feat(db): add matching, publishing and analytics RPCs` | R2.2, R3.3, R5.8, R7.4
- [ ] T13 Structural seed only: narrative category taxonomy and `platform_limits` rows. Add a CI check that `seed.sql` contains no inserts into claims, events, scholars, or metrics tables.
  Commit: `chore(db): add structural seed and zero-dummy-data guard` | NFR-2
- [ ] T14 pgTAP suite for the RLS matrix and constraints (anon denied everywhere non-public, draft invisibility, role escalation blocked, direct claim insert blocked, ikhtilafi minimum perspectives, alert dedupe, audit immutability) and `scripts/check-rls.mjs` that fails when any `public` table lacks RLS. Wire into CI.
  Commit: `test(db): add pgTAP RLS matrix and RLS coverage check` | NFR-3

## Phase 2: Identity, Super Admin and Scholar Studio

- [ ] T15 Generate DB types into `packages/shared` and add the `generate:types` script, plus CI drift check.
  Commit: `chore(db): generate Supabase types and add drift check` | NFR-7
- [ ] T16 Shared Zod schemas (`Language`, `School`, `Verdict`, `VerifyRequest/Response`, `PublishClaimInput`, `ProvisionScholarInput`, `InquiryInput`, `DashboardWindow`) with unit tests.
  Commit: `feat(api): add shared Zod contracts with tests` | NFR-6
- [ ] T17 Supabase clients (`browser`, `server`, `admin` with `server-only`) and env validation with Zod.
  Commit: `feat(api): add typed Supabase clients and env validation` | NFR-8
- [ ] T18 `route()` handler wrapper: Zod parse, auth guard, rate limit hook, RFC 9457 problem+json, response validation. Unit tests.
  Commit: `feat(api): add validated route wrapper with problem+json errors` | NFR-6
- [ ] T19 PostgreSQL-backed rate limiter (hashed IP, fixed window) via `rate_limits` and tests.
  Commit: `feat(api): add PostgreSQL rate limiter` | NFR-9
- [ ] T20 Auth middleware with `@supabase/ssr`: protect `/admin` and `/scholar/*`, enforce `is_active`, redirect on `must_change_password`.
  Commit: `feat(web): add role-aware auth middleware` | R6.1, R7.1
- [ ] T21 Login page and forced password change page (accessible forms, no signup link, no signup endpoint).
  Commit: `feat(web): add login and forced password change flow` | R6.3
- [ ] T22 Super Admin bootstrap script (`SUPER_ADMIN_EMAIL`, idempotent, never exposed as a route).
  Commit: `chore(admin): add one-time Super Admin bootstrap script` | R6.6
- [ ] T23 `/admin` shell, super-admin-only layout, and scholar list from real `scholars` and `profiles` rows.
  Commit: `feat(admin): add super admin console shell and scholar list` | R6.1
- [ ] T24 Scholar provisioning server action (Admin Auth API, profile and scholar rows, rollback on failure, audit log) and form with generated temporary password. Integration test for rollback.
  Commit: `feat(admin): provision scholar accounts via Admin Auth API` | R6.2, R6.3, NFR-10
- [ ] T25 Scholar lifecycle actions: deactivate, reactivate, password reset. Deactivation revokes sessions.
  Commit: `feat(admin): add scholar deactivate, reactivate and reset actions` | R6.4
- [ ] T26 Scholar dashboard shell at `/scholar/dashboard` with `1h/24h/7d/30d/all` window filter bound to URL state and `scholar_dashboard` RPC; real counts, zero-state UI.
  Commit: `feat(scholar): add dashboard with time-window aggregates` | R7.1 to R7.3, R7.6
- [ ] T27 Scholar content tools: add `sources` and `primary_sources` (with license required) and a citation picker component with search by reference.
  Commit: `feat(scholar): add primary source management and citation picker` | R2.21, R2.24

## Phase 3: Verification Engine, AI Layer and Public API

- [ ] T28 Text normalization and fingerprint library (NFKC, whitespace, Arabic diacritic folding for match key) with property tests.
  Commit: `feat(api): add claim normalization and fingerprinting` | R2.1
- [ ] T29 AI provider abstraction: Gemini embeddings and generation, Groq fallback, per-day budget tracking in `ai_usage`, paused mode.
  Commit: `feat(ai): add Gemini/Groq provider layer with budget tracking` | R8.2, R8.3
- [ ] T30 DB-first `ai_cache`: exact key lookup, semantic nearest neighbor (>= 0.95), hit counters, tests proving zero provider calls on repeat input.
  Commit: `feat(ai): add exact and semantic AI cache` | R8.1
- [ ] T31 Claim matching service: exact fingerprint, then embedding plus `match_claims`, thresholds 0.90 and 0.75, trigram fallback in paused mode.
  Commit: `feat(api): add exact and semantic claim matching service` | R2.2, R2.3
- [ ] T32 Alert creation from the public verifier via `upsert_scholar_alert` (rate-limited, deduped).
  Commit: `feat(api): queue unmatched claims as deduplicated scholar alerts` | R2.3
- [ ] T33 `POST /api/v1/verify` route with Zod, optional API key check, and confidence audit assembly.
  Commit: `feat(api): add public verify endpoint` | R2.1 to R2.6, R2.38
- [ ] T34 Fake Quote Detector: `quote_attributions` lookup and verdict mapping (Authentic, Misattributed, Fabricated, Out of context, Unverified).
  Commit: `feat(api): add fake quote detection` | R2.5
- [ ] T35 Social URL resolver using official oEmbed/API metadata only (YouTube, Reddit, Bluesky, X oEmbed, TikTok oEmbed, Instagram oEmbed where available), SSRF-safe fetch (allowlist, no private IPs, timeouts).
  Commit: `feat(api): add SSRF-safe social URL metadata resolver` | R2.7, NFR-8
- [ ] T36 `GET /api/v1/claims/[slug]` and `GET /api/v1/claims` (search, cursor pagination) with problem+json.
  Commit: `feat(api): add claim read and search endpoints` | R2.38
- [ ] T37 `publish_claim` server route: Zod, alert lock check, embedding generation (via cache), RPC call, content hash. Integration test through the RPC.
  Commit: `feat(scholar): add atomic publish route with embedding generation` | R7.4, R8.4
- [ ] T38 Alert queue API: list, claim (soft lock 30 min), release; realtime refresh.
  Commit: `feat(scholar): add alert queue with soft locking` | R7.5
- [ ] T39 API keys: admin issue/revoke, hashed storage, daily limits enforced.
  Commit: `feat(api): add hashed API keys with daily limits` | R2.38, NFR-9
- [ ] T40 OpenAPI 3.1 generation from Zod and `GET /api/v1/openapi.json`.
  Commit: `feat(api): publish OpenAPI 3.1 spec generated from Zod` | R2.38
- [ ] T41 Translation, script, transcript-split, and counter-narrative draft generators, all persisting `draft` outputs only, with prompts restricting citations to retrieved source ids and refusing otherwise.
  Commit: `feat(ai): add draft generators with citation-restricted prompts` | R2.26, R2.30, R2.31, R8.4, R8.5

## Phase 4: Public Experience (Acts I to IV)

### Act I: Scrollytelling
- [ ] T42 App shell, global layout, i18n (`next-intl`, 6 locales, RTL for UR and AR), skip links, and footer with "Engineered by NAQSHIO".
  Commit: `feat(web): add app shell, i18n with RTL and NAQSHIO footer` | NFR-11, R4.1
- [ ] T43 Scroll engine: single scroll-progress source, scene registry, `StaticStory` reduced-motion renderer, WebGL/low-memory detection.
  Commit: `feat(web): add scroll engine and reduced-motion static story` | R1.4, R1.5
- [ ] T44 Persistent "Skip to Workspace" pill (focus management to Act II landmark, 24px target, visible focus).
  Commit: `feat(web): add Skip to Workspace pill` | R1.3, NFR-4
- [ ] T45 Scene 01 "The Forward" (DOM narration plus lazy R3F layer, documented draw-call budget).
  Commit: `feat(web): add Scene 01 The Forward` | R1.1, R1.8
- [ ] T46 Scene 02 "The Echo".
  Commit: `feat(web): add Scene 02 The Echo` | R1.1
- [ ] T47 Scene 03 "The Missing Line" (animates the viral fragment and source passage of a real published claim read from `verified_claims`; shows an explanatory empty state when none is published).
  Commit: `feat(web): add Scene 03 The Missing Line` | R1.1
- [ ] T48 Scene 04 "The Human Cost" (text and imagery only, no fabricated figures).
  Commit: `feat(web): add Scene 04 The Human Cost` | R1.1
- [ ] T49 Scene 05 "The Evidence" with live counts from `analytics_overview`, `0` when empty.
  Commit: `feat(web): add Scene 05 The Evidence with live database counts` | R1.7, NFR-2
- [ ] T50 Scene 06 "Your Turn" with CTA into the workspace and performance pass (profile at 60 fps, lazy chunk, JS budget check in CI).
  Commit: `feat(web): add Scene 06 Your Turn and story performance budget` | R1.1, R1.6, NFR-5

### Act II: Workspace
- [ ] T51 Workspace layout and Claim Verifier UI (text and URL input, states for matched, possible, not yet verified, paused), Confidence Audit panel.
  Commit: `feat(web): add claim verifier workspace UI` | R2.1 to R2.6
- [ ] T52 Missing Context Visual Diff component using stored offsets, crimson vs emerald/gold with text labels and patterns.
  Commit: `feat(web): add Missing Context visual diff` | R2.8 to R2.10
- [ ] T53 Ijma vs. Ikhtilaf renderer: Muttafiqa unified view; Ikhtilafi with Common Ground first, then side-by-side perspectives in fixed school order.
  Commit: `feat(web): add Muttafiqa and Ikhtilafi perspective renderer` | R2.11 to R2.13
- [ ] T54 Evidence Card route `/api/og/card/[slug]` (PNG, portrait, SVG), HMAC hash, caching headers, 404 for unpublished, Arabic/Urdu font shaping test.
  Commit: `feat(og): add on-the-fly evidence card generation` | R2.16 to R2.19
- [ ] T55 Scholar badge component and `/verify/[hash]` verification page.
  Commit: `feat(og): add scholar badges and hash verification page` | R2.17, R2.20
- [ ] T56 Primary source viewer: hadith chain/matn/grading, Quran with Asbab al-Nuzul, parallel tafsir (up to 3 columns).
  Commit: `feat(web): add primary source and side-by-side tafsir explorer` | R2.21 to R2.23
- [ ] T57 Individual vs. Religion panel and Respectful Counter-Narrative display (approved content only).
  Commit: `feat(web): add individual-vs-religion and counter-narrative panels` | R2.25, R2.26
- [ ] T58 Historical Timeline viewer and Misconception Library with search.
  Commit: `feat(web): add historical timeline and misconception library` | R2.27, R2.28
- [ ] T59 Multilingual pack: language switcher, machine-translated labelling, scholar translation review action.
  Commit: `feat(web): add multilingual response pack with review labelling` | R2.29
- [ ] T60 Reel Script generator UI (15/30/60 s) and Transcript Analyzer UI (.txt, .srt, .vtt with timestamps).
  Commit: `feat(web): add reel script generator and transcript analyzer` | R2.30, R2.31
- [ ] T61 Low-Bandwidth mode: toggle, `Save-Data` detection, text-first layout under 50 KB, test asserting no 3D or font payload.
  Commit: `feat(web): add low-bandwidth text-first mode` | R2.32
- [ ] T62 Community report form and `POST /api/v1/reports` (honeypot, rate limit, service-role insert) plus admin triage view.
  Commit: `feat(api): add community reporting with triage queue` | R2.33
- [ ] T63 Student Research Portal (citation export BibTeX/RIS/APA/Chicago, aggregate dataset export, permalinks), Weekly Digest page with print stylesheet, and Micro-Courses (scholar authoring plus public learner view, local progress).
  Commit: `feat(web): add research portal, weekly digest and micro-courses` | R2.34 to R2.36

### Acts III and IV
- [ ] T64 Act III analytics: Misinformation Radar and Ummah Pulse (SVG charts, regional heatmap, table fallbacks, text summaries, Realtime plus 60 s polling, zero-state).
  Commit: `feat(web): add Misinformation Radar and Ummah Pulse analytics` | R3.1 to R3.7
- [ ] T65 `/engineering` deep-dive (RAG pipeline, RLS model, live worker telemetry) and "Commission NAQSHIO" form with `POST /api/v1/inquiries`, plus admin inquiry view.
  Commit: `feat(web): add engineering showcase and Commission NAQSHIO inquiry flow` | R4.2 to R4.4

## Phase 5: Autonomous Worker, Extension and Launch Hardening

- [ ] T66 Scholar "Resolve Alert and Train AI" Studio UI: flagged item view, response editor, citation attachment, Muttafiqa/Multi-Perspective toggle with perspective editor, preview card, publish.
  Commit: `feat(scholar): add Resolve Alert and Train AI studio` | R7.4, R7.7
- [ ] T67 Scholar dashboard sections: auto-replies list with live links and reply text, pending alerts queue, personal contributions and downstream impact.
  Commit: `feat(scholar): add replies, alerts and impact sections to dashboard` | R7.3
- [ ] T68 Scanner package skeleton: config, Zod env, logger, DB client, `worker_runs` lifecycle, `DRY_RUN`, adapter interface.
  Commit: `feat(worker): scaffold scanner with run lifecycle and adapter contract` | R5.10, R5.11
- [ ] T69 Match-and-decide engine (shared with web): fingerprint, exact and semantic match, outcome decision (reply, alert, skip) with unit tests for every branch.
  Commit: `feat(worker): add match-and-decide engine` | R5.6, R5.8
- [ ] T70 Reply guards and deterministic reply templating (hourly cap, per-author 24 h, age limit, self-reply block, approved text only, per-language).
  Commit: `feat(worker): add reply guards and deterministic templates` | R5.6, R5.7
- [ ] T71 YouTube adapter (Data API v3: search, comments, reply).
  Commit: `feat(worker): add YouTube adapter` | R5.3
- [ ] T72 Reddit adapter (OAuth API: search, comments, reply).
  Commit: `feat(worker): add Reddit adapter` | R5.3
- [ ] T73 Bluesky adapter (AT Protocol: search, reply).
  Commit: `feat(worker): add Bluesky adapter` | R5.3
- [ ] T74 Playwright base: persistent context from encrypted session secret, human-like pacing, block detection (429, CAPTCHA, login wall), per-platform budgets.
  Commit: `feat(worker): add Playwright base with pacing and block detection` | R5.3, R5.4, R5.13
- [ ] T75 X adapter on Playwright base.
  Commit: `feat(worker): add X adapter` | R5.3
- [ ] T76 Instagram Reels adapter on Playwright base.
  Commit: `feat(worker): add Instagram Reels adapter` | R5.3
- [ ] T77 TikTok adapter on Playwright base.
  Commit: `feat(worker): add TikTok adapter` | R5.3
- [ ] T78 `autonomous-scanner.yml` workflow (30 min cron, concurrency, dispatch with dry-run, timeout), retention purge, and telemetry write. Scheduled runs stay in `DRY_RUN` until the `SCANNER_DRY_RUN` repository variable is set to `false`; the first real dry run happens once secrets are configured.
  Commit: `ci(worker): add 30-minute autonomous scanner workflow` | R5.1, R5.10, R5.12
- [ ] T79 Chrome/Edge MV3 extension (`/extension`): manifest, context-menu lookup, popup, build script, privacy notes, and embeddable Shadow DOM citation widget with docs.
  Commit: `feat(ext): add MV3 quick-lookup extension and citation widget` | R2.37, R2.38
- [ ] T80 Launch hardening: security headers and CSP, axe sweep across pages and locales, Lighthouse CI budgets, Playwright E2E for verify, admin provisioning, and scholar resolve flows, README with architecture, runbook, and a content authoring guide.
  Commit: `chore(infra): harden security headers, a11y, performance and docs for launch` | NFR-4, NFR-5, NFR-8

---

## Requirement coverage

| Area | Tasks |
|---|---|
| Act I (R1.x) | T03, T42 to T50 |
| Act II (R2.x) | T27 to T41, T51 to T63, T79 |
| Act III (R3.x) | T12, T64 |
| Act IV (R4.x) | T42, T65 |
| Worker (R5.x) | T10, T68 to T78 |
| Admin (R6.x) | T05, T20 to T25 |
| Scholar (R7.x) | T26, T27, T37, T38, T66, T67 |
| AI (R8.x) | T29 to T31, T37, T41 |
| NFR | T01 to T04, T11, T14, T18, T19, T80 |

## Assumptions to confirm

1. The repository stays public so GitHub Actions minutes are free.
2. Playwright automation of X, Instagram, and TikTok depends on each platform's terms, which restrict automation and automated replies. The design stops on any block and keeps these adapters behind per-platform `paused` flags so they can be switched off without a deploy. You should review the terms for each before enabling them in production.
3. `@MizanVerified` accounts on each platform are created by you, and credentials are stored only as GitHub secrets.
4. Quran, hadith, and tafsir texts come from licensed or public-domain sources chosen by scholars. No text is bundled in this repo until a license is recorded.
5. Scene 03 reads a scholar-published claim from the database, so no example is invented in code.
