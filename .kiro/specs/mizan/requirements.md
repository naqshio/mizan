# MIZAN Requirements

Product: MIZAN, a public verification and research platform by NAQSHIO. Founder and Super Admin: Hamza Mehraz.
Format: EARS ("WHEN / WHILE / IF ... THE SYSTEM SHALL ..."). Feature IDs (A01, F03, N04 ...) come from the product specification.

## 0. Glossary

| Term | Meaning |
|---|---|
| Claim | A normalized statement, quote, or narrative circulating online that can be verified. |
| Verified Claim | A claim with a scholar-approved verdict, citations, and `status = published`. |
| Fingerprint | SHA-256 of the normalized claim text. Used for exact match. |
| Muttafiqa | Category A. Matter of consensus across Sunni, Deobandi, Barelvi, Ahle Hadith, and Shia scholarship. |
| Ikhtilafi | Category B. Legitimate jurisprudential difference. Shown as Common Ground, then side-by-side school perspectives. |
| Scanner | The GitHub Actions worker in `/workers/scanner`. |
| Scholar | A provisioned, private-account user with role `scholar`. |
| Super Admin | Hamza Mehraz, role `super_admin`. |

## 1. Global non-functional requirements (NFR)

- NFR-1 THE SYSTEM SHALL run at Rs 0 recurring cost using Vercel Hobby, Supabase Free, GitHub Actions free minutes, and free-tier AI quotas.
- NFR-2 THE SYSTEM SHALL display only data read from PostgreSQL. WHEN a table has no rows THE SYSTEM SHALL display `0` or an explanatory empty state. No hardcoded metrics, mock claims, or placeholder testimonials are permitted.
- NFR-3 THE SYSTEM SHALL enable and force RLS on every `public` table, with default deny.
- NFR-4 THE SYSTEM SHALL meet WCAG 2.2 AA, including full keyboard operation and `prefers-reduced-motion` support.
- NFR-5 THE SYSTEM SHALL meet LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 on mobile 4G, and keep animation at 60 fps by animating only `transform` and `opacity`.
- NFR-6 THE SYSTEM SHALL validate every API request and response with Zod and return RFC 9457 problem+json errors.
- NFR-7 THE SYSTEM SHALL compile under TypeScript `strict` with zero errors.
- NFR-8 THE SYSTEM SHALL never expose service-role keys, AI keys, or platform tokens to the browser.
- NFR-9 THE SYSTEM SHALL rate limit public endpoints per IP (hashed) using a PostgreSQL-backed limiter.
- NFR-10 THE SYSTEM SHALL record privileged actions (provisioning, publishing, approving) in an append-only `audit_log`.
- NFR-11 THE SYSTEM SHALL serve all user-facing text through an i18n layer supporting EN, UR, AR, FR, ID, TR, with RTL for UR and AR.

## 2. Act I: Scrollytelling "The Missing Line"

- R1.1 WHEN a visitor opens `/` THE SYSTEM SHALL render six scenes in order: 01 The Forward, 02 The Echo, 03 The Missing Line, 04 The Human Cost, 05 The Evidence, 06 Your Turn.
- R1.2 THE SYSTEM SHALL use Obsidian `#0B1010`, Warm Gold `#D6B46E`, Deep Emerald `#075C49`, an editorial serif for display text, and a geometric sans for UI text.
- R1.3 THE SYSTEM SHALL render a persistent floating "Skip to Workspace" pill that moves keyboard focus to the Act II landmark.
- R1.4 WHILE `prefers-reduced-motion: reduce` is set THE SYSTEM SHALL replace 3D and scroll-driven motion with static, fully readable scene panels.
- R1.5 IF WebGL is unavailable or the device reports low memory THE SYSTEM SHALL fall back to the static panels.
- R1.6 THE SYSTEM SHALL lazy-load Three.js only after first paint and only for viewports that can run it.
- R1.7 Scene 05 "The Evidence" SHALL display counts read from the database (published claims, citations, scholars). WHEN counts are zero THE SYSTEM SHALL display `0`.
- R1.8 THE SYSTEM SHALL provide scene narration as real text in the DOM (not canvas-only) for screen readers.

## 3. Act II: Verification and Research Workspace

### 3.1 Claim Verifier and Fake Quote Detector (A06, F03, F02)

- R2.1 WHEN a user submits pasted text (max 4,000 chars) or a supported social URL THE SYSTEM SHALL normalize it, compute the fingerprint, and look up `verified_claims`.
- R2.2 IF no exact match exists THE SYSTEM SHALL compute an embedding (with `ai_cache` lookup first) and run a vector search, returning candidates with similarity scores.
- R2.3 WHEN the best candidate similarity is >= 0.90 THE SYSTEM SHALL return it as a "Matched" verdict. WHEN between 0.75 and 0.90 THE SYSTEM SHALL return "Possible match, scholar review recommended". Below 0.75 THE SYSTEM SHALL return "Not yet verified" and create a deduplicated `scholar_alerts` row.
- R2.4 THE SYSTEM SHALL never display an AI-generated verdict as scholar-verified. Every verdict shown carries the approving scholar and publication date.
- R2.5 WHEN the input is a quote attributed to a person THE SYSTEM SHALL check it against the `quote_attributions` index and return one of: Authentic, Misattributed, Fabricated, Out of context, Unverified.
- R2.6 THE SYSTEM SHALL show a Confidence Audit listing: match method (exact / semantic), similarity score, number of primary citations, number of scholars who approved, and last review date.
- R2.7 WHEN a social URL is submitted THE SYSTEM SHALL fetch only public oEmbed or API metadata and SHALL NOT scrape private content.

### 3.2 Missing Context Visual Diff (N04)

- R2.8 WHEN a verdict has a `source_passage` THE SYSTEM SHALL render a split pane: viral fragment on the left with the cut-out highlighted in crimson, complete source on the right with surrounding text highlighted in emerald and gold.
- R2.9 THE SYSTEM SHALL compute the highlight ranges from stored character offsets, not by runtime guessing.
- R2.10 THE SYSTEM SHALL convey highlight meaning by text label and pattern as well as color.

### 3.3 Ijma vs. Ikhtilaf Engine (N03)

- R2.11 THE SYSTEM SHALL require every verified claim to be classified `muttafiqa` or `ikhtilafi`.
- R2.12 WHEN `muttafiqa` THE SYSTEM SHALL show one unified verdict with the schools in agreement listed.
- R2.13 WHEN `ikhtilafi` THE SYSTEM SHALL show "Common Ground" first, then neutral side-by-side perspectives, each with at least one classical citation, in a fixed school order that does not rank any school.
- R2.14 THE SYSTEM SHALL reject publication of an `ikhtilafi` claim with fewer than two perspectives or any perspective lacking a citation (database constraint plus API validation).
- R2.15 THE SYSTEM SHALL NOT permit perspective text flagged by the moderation check as attacking a group or school.

### 3.4 Evidence Cards and Badges (A02, F05, F17)

- R2.16 WHEN a user requests `/api/og/card/[slug]` THE SYSTEM SHALL render a 1200x630 PNG (and 1080x1350 via `?format=portrait`, SVG via `?format=svg`) with verdict, short citation, scholar name, title, and a verification hash.
- R2.17 THE verification hash SHALL be `HMAC-SHA256(card_secret, slug | verdict_hash | published_at)` truncated to 16 hex characters, verifiable at `/verify/[hash]`.
- R2.18 THE SYSTEM SHALL cache card responses at the CDN with `stale-while-revalidate` and an ETag derived from `content_hash`.
- R2.19 IF the slug is unknown or unpublished THE SYSTEM SHALL return 404 and not render a card.
- R2.20 Scholar badges SHALL show credentials only from the scholar's profile fields.

### 3.5 Primary Sources and Tafsir (A03, F10, A09, F01)

- R2.21 THE SYSTEM SHALL store Quran ayat, hadith (collection, number, grade, chain, matn), and historical sources as structured rows in `primary_sources`.
- R2.22 THE SYSTEM SHALL show Asbab al-Nuzul where available and parallel classical tafsir columns chosen by the user (up to 3).
- R2.23 THE SYSTEM SHALL show each hadith with grading and grader attribution. IF no grading is recorded THE SYSTEM SHALL say "Grading not recorded".
- R2.24 Quran text and tafsir content SHALL come from licensed or public-domain sources recorded in `sources.license`. IF a license is missing THE SYSTEM SHALL NOT publish the text.

### 3.6 Narrative and Educational Suite

- R2.25 (A04) THE SYSTEM SHALL present a "Individual vs. Religion" panel that separates an individual's act from the religion's teaching, with citations, for claims tagged `individual_act`.
- R2.26 (A05) THE SYSTEM SHALL offer a Respectful Counter-Narrative that uses universal human logic and primary sources, contains no insult of any religion, and is scholar-approved before display.
- R2.27 (F07) THE SYSTEM SHALL display a Historical Context Timeline from `timeline_events`, filterable by claim.
- R2.28 (F08) THE SYSTEM SHALL provide a searchable Misconception Library of published claims flagged `is_misconception`.
- R2.29 (A07, F04) THE SYSTEM SHALL provide published translations in EN, UR, AR, FR, ID, TR. Machine translations SHALL be labelled "Machine translated, pending review" until a scholar or reviewer marks them reviewed.
- R2.30 (F06) THE SYSTEM SHALL generate a short video script (hook, 3 beats, source line, CTA) from a published claim, in any published language, with 15/30/60 s variants.
- R2.31 (F11) THE SYSTEM SHALL accept a transcript or caption file (.txt, .srt, .vtt, max 200 KB), split it into candidate claims, and run the verifier on each with timestamps.
- R2.32 (F18) THE SYSTEM SHALL provide a Low-Bandwidth mode (toggle and `Save-Data` header detection) that serves text-first pages with no 3D, no web fonts beyond system fallback, and no images, with page weight <= 50 KB.
- R2.33 (F16) THE SYSTEM SHALL let any visitor submit a report (URL, description, category) to a moderated queue, with honeypot and rate limiting. Reports SHALL NOT be public.
- R2.34 (F13) THE SYSTEM SHALL provide a Student Research Portal with citation export (BibTeX, RIS, APA, Chicago), dataset export (CSV/JSON, aggregates only), and a stable citation permalink per claim.
- R2.35 (F14) THE SYSTEM SHALL generate a Weekly Digest from the prior 7 days of published claims and resolved alerts, as printable HTML/PDF and as plain text. WHEN there is no content THE SYSTEM SHALL say so.
- R2.36 (F19) THE SYSTEM SHALL provide micro-courses (courses, lessons, quiz questions) authored by scholars, with progress stored locally for anonymous visitors.
- R2.37 (F09) THE SYSTEM SHALL ship a Manifest V3 extension in `/extension` that looks up selected text through `/api/v1/verify` and shows the verdict and card link, requesting only `activeTab`, `contextMenus`, and `storage` permissions.
- R2.38 (F15) THE SYSTEM SHALL expose `POST /api/v1/verify` and `GET /api/v1/claims/[slug]` with optional API keys (hashed in DB), documented OpenAPI 3.1, and an embeddable `<script>` citation widget rendered in a Shadow DOM.

## 4. Act III: Analytics

- R3.1 (A01, A08, F12, F20) THE SYSTEM SHALL render "Global Narrative and Misinformation Radar" with: time-series of scanned events by narrative category, platform distribution, a regional heatmap, verified debunk counts, and trending spikes.
- R3.2 THE SYSTEM SHALL render "Islamophobia and Ummah Pulse" with: active anti-Islam narrative categories, counts detected, auto-replied, and resolved, per platform.
- R3.3 THE SYSTEM SHALL feed all charts from `SECURITY DEFINER` RPCs returning aggregates only, with a minimum bucket size of 5 (smaller buckets are merged into "Other").
- R3.4 THE SYSTEM SHALL update charts via Supabase Realtime on aggregate-refresh events, with a polling fallback every 60 s.
- R3.5 THE SYSTEM SHALL provide a table alternative and text summary for every chart.
- R3.6 THE SYSTEM SHALL show the region only when it can be derived from public, platform-provided signals (declared language or public location field), and label unknown as "Unattributed".
- R3.7 WHEN no events exist THE SYSTEM SHALL show zeros and an empty-state message stating that the scanner has not recorded events yet.

## 5. Act IV: NAQSHIO Showcase

- R4.1 THE SYSTEM SHALL show "Engineered by NAQSHIO" in the global footer, linking to `/engineering`.
- R4.2 `/engineering` SHALL document the RAG pipeline, RLS model, and worker telemetry, with worker telemetry read live from `worker_runs`.
- R4.3 THE SYSTEM SHALL provide a "Commission NAQSHIO" form (name, email, organization, budget band, message) that validates with Zod, is rate limited, includes a honeypot, and inserts into `project_inquiries`.
- R4.4 `project_inquiries` SHALL be insertable by anonymous users and readable only by the Super Admin.

## 6. Autonomous Worker and Learning Loop (N01, N02)

- R5.1 THE SYSTEM SHALL run the scanner through `.github/workflows/autonomous-scanner.yml` on `cron: "*/30 * * * *"` plus `workflow_dispatch`, with a `concurrency` group preventing overlapping runs.
- R5.2 THE Scanner SHALL read active `scan_targets` (queries, hashtags, per platform) from the database.
- R5.3 THE Scanner SHALL use official APIs for YouTube (Data API v3), Reddit (OAuth API), and Bluesky (AT Protocol), and Playwright for X, Instagram Reels, and TikTok with randomized human-like pacing, per-platform rate budgets, and backoff.
- R5.4 THE Scanner SHALL respect each platform's terms, robots signals, and rate limits, and SHALL stop a platform for the run on HTTP 429, a CAPTCHA, or a login wall.
- R5.5 THE Scanner SHALL insert every scanned item into `scanned_events`, unique on `(platform, external_id)`, so reruns are idempotent.
- R5.6 WHEN an item matches a published claim with `auto_reply_enabled = true` (exact fingerprint, or similarity >= 0.90 and scholar-approved for semantic auto-reply) THE Scanner SHALL post a concise primary-source reply with the Evidence Card link under `@MizanVerified` and record the live URL in `auto_replies`.
- R5.7 THE Scanner SHALL post at most one reply per target item, at most N replies per platform per hour (configurable, default 6), and SHALL NOT reply to the same author more than once per 24 h.
- R5.8 IF an item is unknown THE Scanner SHALL NOT post any AI-generated guess and SHALL upsert a `scholar_alerts` row keyed by claim fingerprint, incrementing `occurrence_count` for duplicates.
- R5.9 WHEN a scholar resolves an alert THE SYSTEM SHALL create or update a published claim and embedding, close the alert, and let the next scan reply to matching posts without creating new alerts.
- R5.10 THE Scanner SHALL write a `worker_runs` row per run (start, end, per-platform counts, errors) and fail the workflow on unexpected errors.
- R5.11 THE Scanner SHALL support `DRY_RUN=true`, which logs intended replies without posting.
- R5.12 THE Scanner SHALL store only the minimum public data needed (excerpt up to 500 chars, public URL, hashed author id) and SHALL purge raw excerpts older than 90 days.
- R5.13 Platform session cookies for Playwright SHALL be stored only as encrypted GitHub secrets.

## 7. Super Admin Console (A10)

- R6.1 THE `/admin` route SHALL be accessible only to users with role `super_admin`, enforced in middleware, in server actions, and by RLS.
- R6.2 WHEN the Super Admin submits the provisioning form (full name, title, specialization, school of thought, institution, email, temporary password) THE SYSTEM SHALL create the user via Supabase Admin Auth API with `email_confirm: true`, insert `profiles` and `scholars` rows in one transaction-like flow, and roll back the auth user on failure.
- R6.3 THE SYSTEM SHALL enforce a temporary password policy (>= 14 chars, generated option) and require a password change at first login.
- R6.4 THE SYSTEM SHALL let the Super Admin deactivate, reactivate, and reset passwords for scholars, and review community reports and project inquiries.
- R6.5 Public signup SHALL be disabled in Supabase Auth settings, and a CI check SHALL assert `enable_signup = false` in `supabase/config.toml`.
- R6.6 THE SYSTEM SHALL bootstrap the Super Admin from `SUPER_ADMIN_EMAIL` via a one-time script, not through any public route.

## 8. Scholar Dashboard (N06)

- R7.1 THE `/scholar/dashboard` route SHALL require role `scholar` or `super_admin` and an active account.
- R7.2 THE SYSTEM SHALL provide window filters: Last 1 Hour, 24 Hours, 7 Days, 30 Days, All Time, applied to every aggregate through a validated `window` parameter.
- R7.3 THE dashboard SHALL show: total posts, reels, and comments scanned; auto-replies sent with live comment links and reply text; the pending unknown-alerts queue; the scholar's own verified contributions; and downstream impact (replies sent that used the scholar's claims).
- R7.4 THE "Resolve Alert and Train AI" Studio SHALL show the flagged item, accept the verified response text, attach Quran, Hadith, and historical citations from `primary_sources`, require a Muttafiqa or Multi-Perspective Fiqh classification, and on publish update the knowledge base, generate the embedding, and close the alert in one database transaction (RPC).
- R7.5 IF another scholar has already claimed an alert THE SYSTEM SHALL lock it for 30 minutes (soft lock) to avoid duplicate work.
- R7.6 A scholar SHALL see only their own contribution statistics but SHALL see the shared alert queue and shared scan totals.
- R7.7 Claims published by a scholar with `ikhtilafi` classification SHALL require at least two perspectives, and a second scholar approval SHALL be required for `muttafiqa` claims with a `high_sensitivity` flag.

## 9. AI Layer and Caching

- R8.1 THE SYSTEM SHALL check `ai_cache` by exact key (SHA-256 of task, model, normalized input) before any model call, then by semantic nearest neighbor (similarity >= 0.95) for retrieval tasks.
- R8.2 THE SYSTEM SHALL call Gemini first and fall back to Groq on quota errors, tracking daily token budgets in `ai_usage`.
- R8.3 WHEN the daily budget is exhausted THE SYSTEM SHALL serve DB-only results and show "AI assistance paused, showing verified database results".
- R8.4 THE AI layer SHALL be used for: embeddings, translation drafts, script drafts, transcript claim splitting, and counter-narrative drafts. Every draft SHALL be persisted as `draft` and invisible to the public until scholar approval, except the transient verifier similarity search.
- R8.5 AI prompts SHALL instruct: cite only retrieved `primary_sources` ids, refuse if none, no insults, no fatwa issuance.

## 10. Out of scope

- Issuing fatwas. MIZAN displays scholar-approved verification, not new rulings.
- Posting from personal accounts, or any bypass of platform authentication.
- Paid infrastructure.
