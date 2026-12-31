# MIZAN runbook

## 1. Supabase (free tier)

1. Create a project. In **Authentication > Providers > Email**, disable "Allow new users to sign up"
   (this mirrors `supabase/config.toml`, which CI checks).
2. Apply migrations: `supabase link --project-ref <ref>` then `supabase db push`.
3. Run `supabase/seed.sql` in the SQL editor. It adds the category taxonomy and platform limits, and, once the matching accounts exist, scan targets (owned by the Super Admin) and the starter drafts (20 claims and 6 courses, including the 4-course MIZAN Academy curriculum, assigned to the first active scholar). It is idempotent, so run it again after `pnpm bootstrap:admin` and after provisioning the first scholar. Drafts are private and never auto-reply: a scholar reviews them under **Studio > Drafts awaiting review**, attaches licensed sources and publishes; courses are published from **Courses** by their assigned scholar.
4. Bootstrap the Super Admin once:

   ```bash
   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
   SUPER_ADMIN_EMAIL=iamhamzamehraz@gmail.com SUPER_ADMIN_NAME="Hamza Mehraz" \
   pnpm bootstrap:admin
   ```

   It prints a temporary password once. Sign in at `/login`; you are asked to change it.

## 2. Vercel (Hobby)

Root directory `apps/web`. `apps/web/vercel.json` pins functions to `sin1` (Singapore), next to a Supabase project in `ap-southeast-1`. If the database lives in another region, change `regions` to the matching Vercel region; a cross-region pair adds a full network round trip to every query.

Environment variables:

| Variable | Scope | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | From Supabase API settings |
| `NEXT_PUBLIC_SITE_URL` (or `NEXT_PUBLIC_APP_URL`) | public | Canonical https origin; used for card links and the sign-in link in welcome emails |
| `SUPABASE_SERVICE_ROLE_KEY` | server | Never prefix with `NEXT_PUBLIC_` |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | server | Free tiers; Groq is the generation fallback |
| `CARD_SECRET` | server | `openssl rand -hex 32`; rotating it invalidates printed card codes |
| `IP_HASH_SALT` | server | `openssl rand -hex 16` |
| `SUPABASE_JWT_SECRET` | server | Optional. Only for projects still on the legacy HS256 JWT secret: lets middleware and server components verify sessions locally. Prefer switching the project to asymmetric JWT signing keys, which needs no secret |
| `SMTP_USER`, `SMTP_PASS` | server | Optional. Gmail address and Google App Password; when both are set, welcome emails go out through SMTP first (any recipient, no custom domain). `SMTP_HOST`, `SMTP_PORT` (465 TLS or 587 STARTTLS) and `SMTP_FROM` override the Gmail defaults |
| `RESEND_API_KEY` | server | Optional, used when SMTP is not configured. Sends the scholar welcome email on provisioning and from "Send / Resend welcome email" in `/admin`. Without it the admin gets a "Copy credentials invite" button instead |
| `RESEND_FROM_EMAIL` | server | Optional sender, e.g. `NAQSHIO × MIZAN <mizan@your-domain.com>` on a domain verified in Resend. The default `onboarding@resend.dev` only delivers to the Resend account owner's own address, so scholars will not receive it until a domain is verified |
| `AI_DAILY_TOKEN_BUDGET` | server | Default 200000; above it MIZAN serves database-only results |

### Scholar invitations

Provisioning emails the welcome message (name, title, specialization, school, sign-in link, email and temporary password). Delivery order: SMTP when `SMTP_USER` and `SMTP_PASS` are set, otherwise Resend when `RESEND_API_KEY` is set, otherwise a copyable invite in `/admin`.

Gmail setup: on the sending Google account turn on 2-Step Verification, open myaccount.google.com/apppasswords, create an App Password named "MIZAN", and set `SMTP_USER` to the Gmail address and `SMTP_PASS` to the 16-character password (spaces are ignored). Gmail sends as that address (or a verified "Send mail as" alias in `SMTP_FROM`) and allows about 500 messages a day. A `535` error in `audit_log` means the App Password is wrong or was revoked. Revoke it from the same page if it leaks. Temporary passwords are never stored, so "Send / Resend welcome email" and "Copy credentials invite" both set a new temporary password and force a change at first sign-in. Every attempt is recorded in `audit_log` (`welcome_email_sent`, `welcome_email_failed`, `scholar_invite_reset`).

### Search and AI discovery

- `NEXT_PUBLIC_SITE_URL` must be the production https origin: canonical URLs, sitemaps, hreflang, JSON-LD and IndexNow all use it.
- Submit `https://<site>/sitemap.xml` in Google Search Console and Bing Webmaster Tools. Ownership: set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` and `NEXT_PUBLIC_BING_SITE_VERIFICATION` to the token from each meta-tag method and redeploy.
- `INDEXNOW_KEY` (optional): publishing or approving a verdict, reviewing a translation, or publishing a course pings IndexNow for every language URL of that page. Pings are skipped on localhost and `*.vercel.app` preview hosts. Google ignores IndexNow and relies on the sitemap.
- Each page has one URL per language (`?lang=ur`, …) plus the parameter-free x-default URL; `/claims/<slug>` is the canonical verdict URL and `/misconceptions/<slug>` permanently redirects to it.
- `/robots.txt` allows search and AI crawlers on public pages and blocks `/admin`, `/scholar`, `/account`, `/login` and `/api/` (except `/api/og/` images). `/llms.txt` and `/llms-full.txt` list published verdicts, sources and courses for AI assistants.

## 3. Scanner (GitHub Actions)

Secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTHOR_HASH_SALT`, `GEMINI_API_KEY`, and per platform:
`YOUTUBE_API_KEY` (+ `YOUTUBE_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN` for replies), `REDDIT_CLIENT_ID/SECRET/USERNAME/PASSWORD`,
`BLUESKY_HANDLE`, `BLUESKY_APP_PASSWORD`, `X_STORAGE_STATE`, `INSTAGRAM_STORAGE_STATE`, `TIKTOK_STORAGE_STATE`
(Playwright `storageState` JSON for the @MizanVerified accounts).

Exporting a browser session for X, Instagram or TikTok (run on your own computer, never in CI):

```bash
pnpm install
pnpm --filter @mizan/scanner exec playwright install chromium   # once
pnpm export:session x            # or instagram, tiktok
pnpm export:session x --out x-session.json && gh secret set X_STORAGE_STATE < x-session.json && rm x-session.json
```

A visible browser opens on the login page. Log in as @MizanVerified, wait for the home feed, then press Enter in the terminal. The script checks the session cookie, keeps only that platform's cookies and storage, and prints minified `storageState` JSON (or writes it with `0600` permissions). Paste it into `X_STORAGE_STATE`, `INSTAGRAM_STORAGE_STATE` or `TIKTOK_STORAGE_STATE`. The JSON is a live login credential: never commit or share it. Sessions expire; re-export when a run reports a login wall. Exporting a session does not enable the platform: it stays paused in `platform_limits` until you unpause it.

Variables: `MIZAN_SITE_URL`, `SELF_HANDLES` (default `MizanVerified`), `SCANNER_DRY_RUN`.

Safety switches, from least to most disruptive:

1. **Dry run.** Scheduled runs are dry runs until `SCANNER_DRY_RUN=false`. Dry runs record `auto_replies` rows
   with status `dry_run` so replies can be reviewed before going live.
2. **Per-platform pause.** `update platform_limits set paused = true, paused_reason = '...' where platform = 'x';`
   X, Instagram and TikTok start paused. Review each platform's terms on automation before unpausing.
3. **Reply rate.** `platform_limits.replies_per_hour` (default 6). The scanner also never replies twice to the
   same author within 24 hours or to posts older than 72 hours.
4. **Per-verdict clearance.** Only claims with `auto_reply_enabled = true` (set by the publishing scholar) are
   ever used in replies.
5. **Stop everything.** Disable the `autonomous-scanner` workflow in the Actions tab.

`supabase/seed.sql` ships 66 scan queries across five families (direct claims, verse references, partial quotes, collective blame, broad topics) in English, Urdu, Roman Urdu, Arabic, French, Indonesian and Turkish, on YouTube, Reddit, Bluesky and X. Queries phrase the claim, never the correction, so they avoid words like "myth" or "debunked". They are owned by the Super Admin, so run the seed again after `pnpm bootstrap:admin`. YouTube searches one target per run (`YOUTUBE_MAX_SEARCHES_PER_RUN`, default 1) to stay inside the 10,000-unit daily quota; targets rotate every run. Add more as the Super Admin:

```sql
insert into scan_targets (platform, query, category_id, created_by)
select 'reddit', 'islam sword', id, '<super-admin-uuid>' from narrative_categories where slug = 'forced-conversion-myth';
```

Telemetry: every run writes `worker_runs`; `/engineering` shows the last 30 days.

### Scanner V2

- **Query families** (`scan_targets.query_family`): `direct_claim`, `verse_reference`, `collective_blame`, `partial_quote`, `broad_topic`. Each run picks due targets per platform by family weight (3/2/2/1/1), then priority, then least recently run. `next_run_at` is set after each target; blocks back off 4 h, errors 90 min. Per-run caps: `TARGETS_PER_RUN_<PLATFORM>` (YouTube uses `YOUTUBE_MAX_SEARCHES_PER_RUN`).
- **Classification** (`workers/scanner/src/classification`): normalize, local lexical filter, local safety screen, then one strict-JSON model call for `stance` and `safety_category`. The model labels what the author is doing. It never rules on a claim, and any citation or ruling it invents downgrades the result to `UNCLEAR`. Model failure never produces a reply: the item waits for the next run, or goes to safety review if the local screen fired.
- **Decision gate** (`decisions/eligibility.ts`), first match wins: `SAFETY_REVIEW`, `SKIP_PUBLIC_REPLY` (72 h or older, or age unknown), `SKIP`, `QUESTION_QUEUE`, `SCHOLAR_ALERT`, `SCHOLAR_REVIEW` (ikhtilaf, high sensitivity, not cleared), `QUEUE_APPROVED_RESPONSE`.
- **Outbox**: `enqueue_response` (service role) refuses unless the claim is published, auto-reply cleared and its `content_hash` matches. The idempotency key makes re-runs safe. `mark_stale_outbox` cancels queued responses whose verdict changed.
- **Scholar patterns**: `claim_patterns` holds scholar-reviewed phrases, keyword sets and verse references. No regular expressions.
- **Live processing**: `processor.ts` runs every scanned item through the pipeline and gate and writes `scanned_events`, `classification_results` and, for `QUEUE_APPROVED_RESPONSE`, a `response_outbox` row. If a step fails after the event is stored, the event is removed so the item is retried whole. If the model is unavailable the item is left unrecorded and retried next run.
- **Shadow mode** (`SCANNER_SHADOW_MODE`, default **on** when unset): the full pipeline runs and intended responses are stored with status `shadow`. Nothing is claimed or posted. Plan for 7 days of shadow mode: review `/admin/scanner-intelligence`, give feedback on classifications, then set the repository variable `SCANNER_SHADOW_MODE` to `false` (or run the workflow manually with `shadow_mode` off). Shadow rows are never sent later; items seen after the switch get new live rows.
- **Outbox sender** (`decisions/outbox-sender.ts`, runs after scanning): claims due rows atomically (`claim_outbox`), then before posting checks `outbox_is_current` (verdict still published, still cleared for auto-reply, `content_hash` unchanged), the 72-hour age limit, the platform's pause and hourly cap, and one reply per author per 24 hours. Rows end as `sent`, `skipped`, `skipped_stale`, or `failed` (after 3 attempts). A response that was posted but could not be recorded stays `sending` and is never re-sent; check those by hand: `select * from response_outbox where status = 'sending' and created_at < now() - interval '1 hour'`.
- **YouTube** (`adapters/youtube.ts`): each run reads up to 10 videos newly found by `search.list` and up to 10 pooled videos from `discovery_sources` that are due again. Every video is read in three modes: `order=time` (always the newest page), `order=relevance` and `searchTerms` (the last two resume from `discovery_sources.page_tokens`). Daily caps are counted per Pacific day in `platform_quota_usage`: `YOUTUBE_DAILY_SEARCH_CAP` (search calls, default 80, 100 units each) and `YOUTUBE_DAILY_READ_UNIT_CAP` (comment-read units, default 4000). Reaching either stops YouTube for the day without an error, and its remaining targets stay due. At the default budget of one search per run, 48 runs use about 4,800 search units plus reads, under YouTube's 10,000-unit daily quota. Replies cost 50 units each and are not counted against these caps.
- **Dashboard**: `/admin/scanner-intelligence` (super admin) and `/scholar/scanner-intelligence` (scholars) show stance distribution, safety escalations, top skip reasons, query family performance, YouTube quota and shadow/live status. The Correct / False positive / Wrong claim / Missed context buttons write to `review_feedback`, one verdict per reviewer per item.
- Secrets: `GEMINI_API_KEY` (required for classification), `GROQ_API_KEY` (optional fallback).

## 4. Incidents

| Symptom | Check | Action |
|---|---|---|
| Wrong or harmful auto-reply | `auto_replies` for the URL | Pause the platform, set the claim's `auto_reply_enabled = false`, delete the reply on the platform, then correct the verdict |
| Platform blocked (`worker_runs.stats.<platform>.blocked`) | Actions log | Leave paused for 24 h; refresh the session secret only if the account is in good standing |
| AI paused banner on the site | `select * from ai_usage order by day desc` | Raise `AI_DAILY_TOKEN_BUDGET` or wait for the UTC day to roll over |
| Card verification fails for all cards | `CARD_SECRET` changed | Restore the previous secret |
| Leaked service role key | Supabase dashboard | Rotate the key, update Vercel and GitHub secrets, review `audit_log` |

## 5. CI

`ci.yml` runs typecheck, lint, unit tests, the Next.js build without secrets, the JS budget, gitleaks and a
dependency audit; a database job applies migrations and runs pgTAP; an e2e job runs Playwright with axe and
Lighthouse. `postcss` is pinned to `>=8.5.18` through a pnpm override, and the Zod advisory GHSA-mrhx-c7xc-m3w5 is ignored in `pnpm.auditConfig` until the Zod 4 migration (every schema caps collection sizes and bodies are size-limited before parsing). Once `pnpm-lock.yaml` is committed, switch installs to `--frozen-lockfile`.
