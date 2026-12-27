# MIZAN Design

Traces to `requirements.md`. Requirement IDs appear in brackets.

## 1. Architecture

```mermaid
flowchart LR
  subgraph Client
    B[Browser: Next.js RSC + R3F] --- X[MV3 Extension]
    W[Embeddable Widget]
  end
  subgraph Vercel
    N[Next.js 15 App Router<br/>Route Handlers + Server Actions]
    OG[/api/og/card/slug<br/>Satori/]
  end
  subgraph Supabase
    PG[(PostgreSQL + pgvector)]
    AU[Auth: signup disabled]
    RT[Realtime]
  end
  subgraph GitHub Actions
    S[workers/scanner<br/>every 30 min]
  end
  AI[Gemini -> Groq fallback]
  B --> N
  X --> N
  W --> N
  N --> PG
  N --> AU
  N --> AI
  OG --> PG
  S --> PG
  S --> P[YouTube, Reddit, Bluesky APIs]
  S --> PW[Playwright: X, Instagram, TikTok]
  PG --> RT --> B
```

Decisions:

| Decision | Choice | Alternatives | Reason |
|---|---|---|---|
| Repo layout | pnpm monorepo | single Next app | Scanner, extension, and shared Zod schemas need one source of truth. |
| Vector store | pgvector in Supabase | external vector DB | Zero cost, one RLS model, one transaction for publish. |
| Analytics privacy | `SECURITY DEFINER` aggregate RPCs, k >= 5 | public views | Raw `scanned_events` holds author hashes and URLs. Views leak by default. |
| Alert dedupe | partial unique index on fingerprint | app-level check | Race-free across overlapping workers. |
| Publishing | single RPC `publish_claim` | multi-call client writes | Atomic: claim, citations, perspectives, embedding, alert closure. |
| Auto-reply gate | per-claim `auto_reply_enabled`, set by scholar | any published claim replies | A scholar chooses which verdicts are safe to post automatically. |
| Embeddings | Gemini `text-embedding-004`, 768 dims | local model | Free quota, no runtime cost on Vercel. |

### 1.1 Repository layout

```
mizan/
  apps/web/                  Next.js 15 (app/, components/, lib/)
  packages/shared/           Zod schemas, generated DB types, i18n keys
  workers/scanner/           Node + TS scanner, Playwright adapters
  extension/                 MV3 source (manifest.json, background, content, popup)
  supabase/
    config.toml              enable_signup = false
    migrations/              timestamped SQL
    tests/                   pgTAP RLS tests
  scripts/                   check-rls.mjs, bootstrap-super-admin.ts
  .github/workflows/         ci.yml, autonomous-scanner.yml
  .kiro/{steering,specs}/
```

## 2. Data model

> The SQL below is the design as specified. The migrations in `supabase/migrations/` are the source of truth and refine it: extensions live in the `extensions` schema and are schema-qualified, RLS is enabled but not forced (see the steering file), `scholars.display_name` holds the public name, and extra RPCs cover rate limiting, AI usage, trigram fallback, alert release/dismissal and second-scholar approval.

ER overview: `profiles 1-0..1 scholars`; `verified_claims 1-N claim_citations N-1 primary_sources`; `verified_claims 1-N claim_perspectives`; `verified_claims 1-1 claim_embeddings`; `scanned_events N-0..1 verified_claims`; `scanned_events 1-0..1 auto_replies`; `scholar_alerts N-0..1 verified_claims` (resolution).

### 2.1 Migration `0001_extensions_and_types.sql`

```sql
create extension if not exists pgcrypto;
create extension if not exists vector;
create extension if not exists pg_trgm;
create extension if not exists citext;

create type public.app_role      as enum ('super_admin', 'scholar');
create type public.platform      as enum ('youtube','reddit','bluesky','x','instagram','tiktok');
create type public.content_kind  as enum ('post','reel','video','comment');
create type public.claim_class   as enum ('muttafiqa','ikhtilafi');
create type public.claim_status  as enum ('draft','in_review','published','retired');
create type public.alert_status  as enum ('pending','claimed','resolved','dismissed');
create type public.reply_status  as enum ('queued','posted','failed','dry_run');
create type public.source_kind   as enum ('quran','hadith','tafsir','history','scholarly_work');
create type public.narrative_kind as enum ('misinformation','islamophobia');
create type public.school_of_thought as enum
  ('hanafi_deobandi','hanafi_barelvi','maliki','shafii','hanbali','ahle_hadith','jafari_shia','ibadi','other');
create type public.report_status as enum ('new','triaged','actioned','rejected');
create type public.inquiry_status as enum ('new','contacted','closed');
```

### 2.2 Migration `0002_core_identity.sql`

```sql
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        public.app_role not null,
  full_name   text not null check (char_length(full_name) between 2 and 120),
  is_active   boolean not null default true,
  must_change_password boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.scholars (
  id             uuid primary key references public.profiles(id) on delete cascade,
  title          text not null check (char_length(title) between 2 and 80),
  specialization text not null check (char_length(specialization) between 2 and 160),
  school         public.school_of_thought not null,
  institution    text not null check (char_length(institution) between 2 and 160),
  public_slug    text not null unique check (public_slug ~ '^[a-z0-9-]{3,60}$'),
  created_by     uuid not null references public.profiles(id),
  created_at     timestamptz not null default now()
);

-- Role helpers. SECURITY DEFINER with empty search_path to avoid RLS recursion and hijacking.
create function public.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and is_active
$$;
create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() = 'super_admin', false)
$$;
create function public.is_scholar() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() in ('scholar','super_admin'), false)
$$;
revoke all on function public.current_app_role(), public.is_super_admin(), public.is_scholar() from public;
grant execute on function public.current_app_role(), public.is_super_admin(), public.is_scholar() to anon, authenticated;

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Only super admin changes role/is_active; a user cannot self-escalate.
create function public.guard_profile_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() and auth.role() <> 'service_role' then
    if new.role <> old.role or new.is_active <> old.is_active or new.id <> old.id then
      raise exception 'forbidden field change' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

alter table public.profiles enable row level security;  alter table public.profiles force row level security;
alter table public.scholars enable row level security;  alter table public.scholars force row level security;

create policy profiles_self_read   on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_super_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or public.is_super_admin())
  with check (id = (select auth.uid()) or public.is_super_admin());
create policy profiles_admin_all   on public.profiles for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Scholar public credentials are shown on badges. Only active scholars, no email.
create policy scholars_public_read on public.scholars for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.id = scholars.id and p.is_active));
create policy scholars_admin_write on public.scholars for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
```

### 2.3 Migration `0003_knowledge_base.sql`

```sql
create table public.sources (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  url         text,
  license     text not null check (char_length(license) > 0),  -- R2.24
  created_at  timestamptz not null default now()
);

create table public.primary_sources (
  id           uuid primary key default gen_random_uuid(),
  kind         public.source_kind not null,
  source_id    uuid not null references public.sources(id),
  reference    text not null,                -- e.g. "Quran 5:32", "Sahih al-Bukhari 1"
  work_title   text not null,
  author       text,
  language     text not null default 'ar' check (language ~ '^[a-z]{2}$'),
  text_original text not null,
  text_translation jsonb not null default '{}'::jsonb,   -- {"en": "...", "ur": "..."}
  grading      text,                          -- hadith grade
  grader       text,                          -- who graded
  chain        text,                          -- isnad
  matn         text,
  asbab_al_nuzul text,
  surah        smallint check (surah between 1 and 114),
  ayah         smallint check (ayah > 0),
  era_year_ce  integer,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now(),
  unique (kind, reference, work_title),
  check (kind <> 'quran' or (surah is not null and ayah is not null))
);
create index primary_sources_ref_trgm on public.primary_sources using gin (reference gin_trgm_ops);
create index primary_sources_quran_idx on public.primary_sources (surah, ayah) where kind = 'quran';

create table public.narrative_categories (
  id     uuid primary key default gen_random_uuid(),
  slug   text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  kind   public.narrative_kind not null,
  label  jsonb not null,                     -- {"en":"...", "ur":"..."}
  created_at timestamptz not null default now()
);

create table public.verified_claims (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  fingerprint   text not null,                      -- sha256(normalized claim_text)
  claim_text    text not null check (char_length(claim_text) between 8 and 4000),
  claim_class   public.claim_class not null,
  status        public.claim_status not null default 'draft',
  verdict       text not null check (verdict in
                  ('authentic','misattributed','fabricated','out_of_context','distorted','sound','unsupported')),
  verdict_summary jsonb not null,                   -- {"en":"...", ...}
  common_ground jsonb,                              -- required for ikhtilafi
  counter_narrative jsonb,                          -- scholar-approved (A05)
  individual_vs_religion jsonb,                     -- A04
  viral_fragment text,                              -- N04
  source_passage text,
  fragment_start integer,
  fragment_end   integer,
  category_id   uuid references public.narrative_categories(id),
  is_misconception boolean not null default false,
  high_sensitivity boolean not null default false,
  auto_reply_enabled boolean not null default false,
  agreeing_schools public.school_of_thought[] not null default '{}',
  content_hash  text,                               -- set on publish
  author_id     uuid not null references public.scholars(id),
  approved_by   uuid references public.scholars(id),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint fragment_in_bounds check (
    (source_passage is null and fragment_start is null and fragment_end is null)
    or (fragment_start >= 0 and fragment_end > fragment_start and fragment_end <= char_length(source_passage))),
  constraint published_has_meta check (
    status <> 'published' or (published_at is not null and approved_by is not null and content_hash is not null)),
  constraint ikhtilafi_has_common_ground check (
    claim_class <> 'ikhtilafi' or status <> 'published' or common_ground is not null),
  constraint auto_reply_only_published check (not auto_reply_enabled or status = 'published')
);
create unique index verified_claims_fp_published on public.verified_claims (fingerprint) where status in ('published','in_review');
create index verified_claims_status_pub on public.verified_claims (status, published_at desc);
create index verified_claims_text_trgm on public.verified_claims using gin (claim_text gin_trgm_ops);
create index verified_claims_misconception on public.verified_claims (is_misconception) where status = 'published';
create trigger verified_claims_touch before update on public.verified_claims
  for each row execute function public.touch_updated_at();

create table public.claim_citations (
  claim_id   uuid not null references public.verified_claims(id) on delete cascade,
  source_id  uuid not null references public.primary_sources(id),
  position   smallint not null default 0,
  note       text,
  primary key (claim_id, source_id)
);
create index claim_citations_source on public.claim_citations (source_id);

create table public.claim_perspectives (
  id         uuid primary key default gen_random_uuid(),
  claim_id   uuid not null references public.verified_claims(id) on delete cascade,
  school     public.school_of_thought not null,
  position_text jsonb not null,                    -- {"en": "..."}
  citation_ids uuid[] not null check (cardinality(citation_ids) >= 1),  -- R2.14
  unique (claim_id, school)
);

create table public.claim_embeddings (
  claim_id  uuid primary key references public.verified_claims(id) on delete cascade,
  embedding vector(768) not null,
  model     text not null,
  created_at timestamptz not null default now()
);
create index claim_embeddings_hnsw on public.claim_embeddings using hnsw (embedding vector_cosine_ops);

create table public.claim_translations (
  claim_id  uuid not null references public.verified_claims(id) on delete cascade,
  lang      text not null check (lang in ('en','ur','ar','fr','id','tr')),
  summary   text not null,
  counter_narrative text,
  machine_translated boolean not null default true,
  reviewed_by uuid references public.scholars(id),
  reviewed_at timestamptz,
  primary key (claim_id, lang),
  check (machine_translated or reviewed_by is not null)
);

create table public.quote_attributions (
  id          uuid primary key default gen_random_uuid(),
  claim_id    uuid not null references public.verified_claims(id) on delete cascade,
  attributed_to text not null,
  quote_text  text not null,
  fingerprint text not null unique
);

create table public.timeline_events (
  id          uuid primary key default gen_random_uuid(),
  claim_id    uuid references public.verified_claims(id) on delete cascade,
  year_ce     integer not null,
  year_ah     integer,
  title       jsonb not null,
  body        jsonb not null,
  source_id   uuid not null references public.primary_sources(id)
);
create index timeline_events_year on public.timeline_events (year_ce);

-- Validate perspectives and citations before publication (R2.13, R2.14, R7.7)
create function public.validate_publish() returns trigger language plpgsql as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if (select count(*) from public.claim_citations where claim_id = new.id) < 1 then
      raise exception 'published claim needs >= 1 citation' using errcode = '23514';
    end if;
    if new.claim_class = 'ikhtilafi'
       and (select count(*) from public.claim_perspectives where claim_id = new.id) < 2 then
      raise exception 'ikhtilafi claim needs >= 2 perspectives' using errcode = '23514';
    end if;
    if new.high_sensitivity and new.claim_class = 'muttafiqa'
       and (new.approved_by is null or new.approved_by = new.author_id) then
      raise exception 'high sensitivity claim needs a second scholar approval' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger verified_claims_validate before insert or update on public.verified_claims
  for each row execute function public.validate_publish();
```

RLS for the knowledge base (`0004_knowledge_rls.sql`):

```sql
do $$
declare t text;
begin
  foreach t in array array['sources','primary_sources','narrative_categories','verified_claims',
    'claim_citations','claim_perspectives','claim_embeddings','claim_translations',
    'quote_attributions','timeline_events']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Public reads: published content only.
create policy claims_public_read on public.verified_claims for select to anon, authenticated
  using (status = 'published');
create policy claims_scholar_read on public.verified_claims for select to authenticated
  using (public.is_scholar());                       -- sees drafts for review
-- No direct insert/update/delete for scholars: writes go through publish_claim().
create policy claims_admin_write on public.verified_claims for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy citations_public_read on public.claim_citations for select to anon, authenticated
  using (exists (select 1 from public.verified_claims c where c.id = claim_id and c.status = 'published'));
create policy perspectives_public_read on public.claim_perspectives for select to anon, authenticated
  using (exists (select 1 from public.verified_claims c where c.id = claim_id and c.status = 'published'));
create policy translations_public_read on public.claim_translations for select to anon, authenticated
  using (exists (select 1 from public.verified_claims c where c.id = claim_id and c.status = 'published'));
create policy timeline_public_read on public.timeline_events for select to anon, authenticated
  using (claim_id is null or exists (select 1 from public.verified_claims c where c.id = claim_id and c.status = 'published'));
create policy quotes_public_read on public.quote_attributions for select to anon, authenticated
  using (exists (select 1 from public.verified_claims c where c.id = claim_id and c.status = 'published'));
create policy sources_public_read on public.sources for select to anon, authenticated using (true);
create policy primary_sources_public_read on public.primary_sources for select to anon, authenticated
  using (exists (select 1 from public.sources s where s.id = source_id and s.license <> ''));
create policy categories_public_read on public.narrative_categories for select to anon, authenticated using (true);

-- Scholars may add primary sources and read drafts' children. Embeddings are server-only.
create policy primary_sources_scholar_insert on public.primary_sources for insert to authenticated
  with check (public.is_scholar() and created_by = (select auth.uid()));
create policy children_scholar_read_c on public.claim_citations for select to authenticated using (public.is_scholar());
create policy children_scholar_read_p on public.claim_perspectives for select to authenticated using (public.is_scholar());
create policy sources_scholar_insert on public.sources for insert to authenticated with check (public.is_scholar());
create policy categories_admin_write on public.narrative_categories for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- claim_embeddings: no policies for anon/authenticated. Accessed only via match_claims() RPC and service role.
```

### 2.4 Migration `0005_scanning_and_alerts.sql`

```sql
create table public.scan_targets (
  id          uuid primary key default gen_random_uuid(),
  platform    public.platform not null,
  query       text not null check (char_length(query) between 2 and 200),
  is_hashtag  boolean not null default false,
  category_id uuid not null references public.narrative_categories(id),
  is_active   boolean not null default true,
  max_items_per_run smallint not null default 25 check (max_items_per_run between 1 and 100),
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now(),
  unique (platform, query)
);

create table public.scanned_events (
  id            uuid primary key default gen_random_uuid(),
  platform      public.platform not null,
  kind          public.content_kind not null,
  external_id   text not null,
  url           text not null,
  author_hash   text not null,                      -- sha256(salt || platform || author_id)
  excerpt       text check (char_length(excerpt) <= 500),
  lang          text,
  region_code   text check (region_code ~ '^[A-Z]{2}$'),
  fingerprint   text not null,
  target_id     uuid references public.scan_targets(id) on delete set null,
  category_id   uuid references public.narrative_categories(id),
  matched_claim_id uuid references public.verified_claims(id),
  match_method  text check (match_method in ('exact','semantic')),
  match_score   real check (match_score between 0 and 1),
  outcome       text not null check (outcome in ('replied','alerted','known_pending','skipped','dry_run')),
  scanned_at    timestamptz not null default now(),
  unique (platform, external_id)
);
create index scanned_events_time on public.scanned_events (scanned_at desc);
create index scanned_events_cat_time on public.scanned_events (category_id, scanned_at desc);
create index scanned_events_platform_time on public.scanned_events (platform, scanned_at desc);
create index scanned_events_fp on public.scanned_events (fingerprint);
create index scanned_events_author_recent on public.scanned_events (author_hash, scanned_at desc);

create table public.auto_replies (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null unique references public.scanned_events(id) on delete cascade,
  claim_id    uuid not null references public.verified_claims(id),
  platform    public.platform not null,
  reply_text  text not null check (char_length(reply_text) <= 1000),
  reply_url   text,                                  -- live URL once posted
  card_url    text not null,
  status      public.reply_status not null,
  error       text,
  posted_at   timestamptz,
  created_at  timestamptz not null default now(),
  check (status <> 'posted' or (reply_url is not null and posted_at is not null))
);
create index auto_replies_claim on public.auto_replies (claim_id, created_at desc);
create index auto_replies_platform_time on public.auto_replies (platform, posted_at desc);

create table public.scholar_alerts (
  id            uuid primary key default gen_random_uuid(),
  fingerprint   text not null,
  sample_text   text not null check (char_length(sample_text) <= 1000),
  platform      public.platform not null,
  first_event_id uuid not null references public.scanned_events(id),
  category_id   uuid references public.narrative_categories(id),
  occurrence_count integer not null default 1 check (occurrence_count >= 1),
  best_candidate_id uuid references public.verified_claims(id),
  best_score    real,
  status        public.alert_status not null default 'pending',
  claimed_by    uuid references public.scholars(id),
  claimed_until timestamptz,
  resolved_by   uuid references public.scholars(id),
  resolved_claim_id uuid references public.verified_claims(id),
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz,
  check (status <> 'resolved' or (resolved_by is not null and resolved_claim_id is not null))
);
-- One open alert per fingerprint (R5.8). Resolved ones do not block future ones.
create unique index scholar_alerts_open_fp on public.scholar_alerts (fingerprint)
  where status in ('pending','claimed');
create index scholar_alerts_queue on public.scholar_alerts (status, occurrence_count desc, created_at);

create table public.worker_runs (
  id          uuid primary key default gen_random_uuid(),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  git_sha     text,
  dry_run     boolean not null default false,
  stats       jsonb not null default '{}'::jsonb,   -- per-platform counts
  errors      jsonb not null default '[]'::jsonb,
  status      text not null default 'running' check (status in ('running','success','partial','failed'))
);
create index worker_runs_started on public.worker_runs (started_at desc);

create table public.platform_limits (
  platform public.platform primary key,
  replies_per_hour smallint not null default 6 check (replies_per_hour between 0 and 60),
  paused boolean not null default false,
  paused_reason text
);

-- RLS
do $$
declare t text;
begin
  foreach t in array array['scan_targets','scanned_events','auto_replies','scholar_alerts','worker_runs','platform_limits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Scholars read operational data. Writes are by service role (scanner) or RPCs.
create policy scan_targets_scholar_read on public.scan_targets for select to authenticated using (public.is_scholar());
create policy scan_targets_admin_write  on public.scan_targets for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy events_scholar_read  on public.scanned_events for select to authenticated using (public.is_scholar());
create policy replies_scholar_read on public.auto_replies    for select to authenticated using (public.is_scholar());
create policy alerts_scholar_read  on public.scholar_alerts   for select to authenticated using (public.is_scholar());
create policy limits_admin_all     on public.platform_limits  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- worker_runs: public telemetry is exposed through the engineering_telemetry() RPC only.
create policy runs_scholar_read on public.worker_runs for select to authenticated using (public.is_scholar());
```

### 2.5 Migration `0006_community_and_platform.sql`

```sql
create table public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  url         text check (url is null or url ~* '^https?://'),
  description text not null check (char_length(description) between 10 and 2000),
  category    text not null check (category in ('misinformation','islamophobia','fake_quote','other')),
  status      public.report_status not null default 'new',
  ip_hash     text not null,
  reviewed_by uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create table public.project_inquiries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  email       citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  organization text check (char_length(organization) <= 160),
  budget_band text not null check (budget_band in ('under_5k','5k_25k','25k_100k','over_100k','not_sure')),
  message     text not null check (char_length(message) between 20 and 4000),
  status      public.inquiry_status not null default 'new',
  ip_hash     text not null,
  created_at  timestamptz not null default now()
);
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title jsonb not null, summary jsonb not null,
  author_id uuid not null references public.scholars(id),
  status public.claim_status not null default 'draft',
  created_at timestamptz not null default now()
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  position smallint not null,
  title jsonb not null, body jsonb not null,
  quiz jsonb not null default '[]'::jsonb,
  claim_id uuid references public.verified_claims(id),
  unique (course_id, position)
);
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  owner_label text not null,
  key_prefix text not null unique,
  key_hash text not null,                         -- sha256 of full key
  daily_limit integer not null default 1000 check (daily_limit > 0),
  revoked_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.rate_limits (
  bucket text not null, window_start timestamptz not null, hits integer not null default 1,
  primary key (bucket, window_start)
);
create table public.ai_cache (
  cache_key text primary key,                      -- sha256(task|model|normalized input)
  task text not null check (task in ('embedding','translation','script','claim_split','counter_narrative')),
  model text not null,
  input_preview text not null,
  output jsonb not null,
  embedding vector(768),
  hit_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index ai_cache_hnsw on public.ai_cache using hnsw (embedding vector_cosine_ops) where embedding is not null;
create table public.ai_usage (
  day date not null, provider text not null check (provider in ('gemini','groq')),
  tokens bigint not null default 0, requests integer not null default 0,
  primary key (day, provider)
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null, entity text not null, entity_id text,
  meta jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
-- Append-only
create function public.audit_log_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

do $$
declare t text;
begin
  foreach t in array array['community_reports','project_inquiries','courses','lessons','api_keys',
                           'rate_limits','ai_cache','ai_usage','audit_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Anonymous insert only, constrained by ip_hash being server-supplied through the route (service role insert preferred).
-- Policies below are a defense-in-depth for direct PostgREST calls: anon cannot read or insert directly.
create policy reports_admin_all  on public.community_reports for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy reports_scholar_read on public.community_reports for select to authenticated using (public.is_scholar());
create policy inquiries_admin_all on public.project_inquiries for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy courses_public_read on public.courses for select to anon, authenticated using (status = 'published');
create policy lessons_public_read on public.lessons for select to anon, authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and c.status = 'published'));
create policy courses_scholar_write on public.courses for all to authenticated
  using (public.is_scholar() and author_id = (select auth.uid()))
  with check (public.is_scholar() and author_id = (select auth.uid()));
create policy lessons_scholar_write on public.lessons for all to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and c.author_id = (select auth.uid())))
  with check (exists (select 1 from public.courses c where c.id = course_id and c.author_id = (select auth.uid())));
create policy api_keys_admin_all on public.api_keys for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_super_admin());
-- rate_limits, ai_cache, ai_usage: no policies. Service role only.
```

Design note: `community_reports` and `project_inquiries` are written by the Next.js route handler using the service role after Zod validation, honeypot, and rate-limit checks. This keeps `ip_hash` trustworthy (the client cannot supply it). [R2.33, R4.3, R4.4]

### 2.6 Migration `0007_rpc.sql`: matching, publishing, analytics

```sql
-- Semantic match. SECURITY DEFINER because claim_embeddings has no public policy.
create function public.match_claims(q vector(768), k int default 5, min_sim real default 0.75)
returns table (claim_id uuid, slug text, similarity real)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, (1 - (e.embedding <=> q))::real as similarity
  from public.claim_embeddings e
  join public.verified_claims c on c.id = e.claim_id and c.status = 'published'
  where (1 - (e.embedding <=> q)) >= min_sim
  order by e.embedding <=> q
  limit least(k, 10)
$$;
revoke all on function public.match_claims(vector, int, real) from public;
grant execute on function public.match_claims(vector, int, real) to anon, authenticated, service_role;

-- Scanner upsert of alert (service role only). Increments count for open duplicates.
create function public.upsert_scholar_alert(
  p_fingerprint text, p_sample text, p_platform public.platform, p_event uuid,
  p_category uuid, p_best uuid, p_score real)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.scholar_alerts (fingerprint, sample_text, platform, first_event_id, category_id, best_candidate_id, best_score)
  values (p_fingerprint, left(p_sample, 1000), p_platform, p_event, p_category, p_best, p_score)
  on conflict (fingerprint) where status in ('pending','claimed')
  do update set occurrence_count = public.scholar_alerts.occurrence_count + 1
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.upsert_scholar_alert(text,text,public.platform,uuid,uuid,uuid,real) from public, anon, authenticated;
grant execute on function public.upsert_scholar_alert(text,text,public.platform,uuid,uuid,uuid,real) to service_role;

-- Soft lock (R7.5)
create function public.claim_alert(p_alert uuid) returns public.scholar_alerts
language plpgsql security definer set search_path = '' as $$
declare r public.scholar_alerts;
begin
  if not public.is_scholar() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.scholar_alerts
     set status = 'claimed', claimed_by = (select auth.uid()), claimed_until = now() + interval '30 minutes'
   where id = p_alert
     and (status = 'pending' or (status = 'claimed' and (claimed_until < now() or claimed_by = (select auth.uid()))))
  returning * into r;
  if r.id is null then raise exception 'alert unavailable' using errcode = 'P0001'; end if;
  return r;
end $$;
grant execute on function public.claim_alert(uuid) to authenticated;

-- Atomic publish (R7.4). Embedding is computed server-side and passed in.
create function public.publish_claim(p_alert uuid, p jsonb, p_embedding vector(768), p_model text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid()); v_cit jsonb; v_per jsonb; v_hash text;
begin
  if not public.is_scholar() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_alert is not null and not exists (
      select 1 from public.scholar_alerts a where a.id = p_alert and a.status = 'claimed'
        and a.claimed_by = v_uid and a.claimed_until > now()) then
    raise exception 'alert not held by caller' using errcode = '42501';
  end if;

  insert into public.verified_claims
    (slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, common_ground,
     counter_narrative, individual_vs_religion, viral_fragment, source_passage, fragment_start, fragment_end,
     category_id, is_misconception, high_sensitivity, auto_reply_enabled, agreeing_schools, author_id, status)
  values (p->>'slug', p->>'fingerprint', p->>'claim_text', (p->>'claim_class')::public.claim_class,
     p->>'verdict', p->'verdict_summary', p->'common_ground', p->'counter_narrative', p->'individual_vs_religion',
     p->>'viral_fragment', p->>'source_passage', (p->>'fragment_start')::int, (p->>'fragment_end')::int,
     nullif(p->>'category_id','')::uuid, coalesce((p->>'is_misconception')::boolean,false),
     coalesce((p->>'high_sensitivity')::boolean,false), false,
     coalesce(array(select jsonb_array_elements_text(p->'agreeing_schools'))::public.school_of_thought[], '{}'),
     v_uid, 'draft')
  returning id into v_id;

  for v_cit in select * from jsonb_array_elements(p->'citations') loop
    insert into public.claim_citations (claim_id, source_id, position, note)
    values (v_id, (v_cit->>'source_id')::uuid, coalesce((v_cit->>'position')::int, 0), v_cit->>'note');
  end loop;
  for v_per in select * from jsonb_array_elements(coalesce(p->'perspectives','[]'::jsonb)) loop
    insert into public.claim_perspectives (claim_id, school, position_text, citation_ids)
    values (v_id, (v_per->>'school')::public.school_of_thought, v_per->'position_text',
            array(select jsonb_array_elements_text(v_per->'citation_ids'))::uuid[]);
  end loop;

  v_hash := encode(digest(convert_to(p::text, 'utf8'), 'sha256'), 'hex');
  update public.verified_claims
     set status = 'published', published_at = now(), approved_by = v_uid, content_hash = v_hash,
         auto_reply_enabled = coalesce((p->>'auto_reply_enabled')::boolean, false)
   where id = v_id;                                    -- validate_publish() fires here

  insert into public.claim_embeddings (claim_id, embedding, model) values (v_id, p_embedding, p_model);

  if p_alert is not null then
    update public.scholar_alerts set status = 'resolved', resolved_by = v_uid,
           resolved_claim_id = v_id, resolved_at = now() where id = p_alert;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id) values (v_uid, 'publish_claim', 'verified_claims', v_id::text);
  return v_id;
end $$;
grant execute on function public.publish_claim(uuid, jsonb, vector, text) to authenticated;

-- Public analytics. Aggregates only, buckets < 5 merged into "other" (R3.3).
create function public.analytics_overview(p_from timestamptz default now() - interval '30 days', p_to timestamptz default now())
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'scanned',     (select count(*) from public.scanned_events where scanned_at between p_from and p_to),
    'replied',     (select count(*) from public.auto_replies where status = 'posted' and posted_at between p_from and p_to),
    'resolved',    (select count(*) from public.scholar_alerts where status = 'resolved' and resolved_at between p_from and p_to),
    'published_claims', (select count(*) from public.verified_claims where status = 'published'),
    'scholars',    (select count(*) from public.scholars s join public.profiles p on p.id = s.id and p.is_active),
    'citations',   (select count(*) from public.claim_citations cc join public.verified_claims c on c.id = cc.claim_id and c.status='published')
  )
$$;

create function public.analytics_series(p_kind public.narrative_kind, p_from timestamptz, p_to timestamptz, p_bucket text default 'day')
returns table (bucket timestamptz, category_slug text, platform public.platform, detected bigint, replied bigint, resolved bigint)
language sql stable security definer set search_path = '' as $$
  with base as (
    select date_trunc(case when p_bucket in ('hour','day','week') then p_bucket else 'day' end, e.scanned_at) b,
           coalesce(nc.slug, 'uncategorized') slug, e.platform,
           count(*) detected,
           count(*) filter (where e.outcome = 'replied') replied,
           count(*) filter (where e.outcome = 'known_pending' or e.matched_claim_id is not null) resolved
    from public.scanned_events e
    left join public.narrative_categories nc on nc.id = e.category_id
    where e.scanned_at between p_from and p_to and (nc.kind = p_kind or nc.id is null)
    group by 1,2,3)
  select b, case when detected < 5 then 'other' else slug end, platform,
         sum(detected)::bigint, sum(replied)::bigint, sum(resolved)::bigint
  from base group by 1,2,3 order by 1
$$;

create function public.analytics_regions(p_from timestamptz, p_to timestamptz)
returns table (region_code text, detected bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce(region_code, 'ZZ'), count(*)::bigint from public.scanned_events
  where scanned_at between p_from and p_to group by 1 having count(*) >= 5 order by 2 desc
$$;

create function public.engineering_telemetry() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'runs_30d', (select count(*) from public.worker_runs where started_at > now() - interval '30 days'),
    'success_30d', (select count(*) from public.worker_runs where status = 'success' and started_at > now() - interval '30 days'),
    'last_run', (select to_jsonb(r) - 'errors' from (select started_at, finished_at, status, stats from public.worker_runs order by started_at desc limit 1) r)
  )
$$;
grant execute on function public.analytics_overview(timestamptz,timestamptz),
  public.analytics_series(public.narrative_kind,timestamptz,timestamptz,text),
  public.analytics_regions(timestamptz,timestamptz), public.engineering_telemetry() to anon, authenticated;

-- Scholar dashboard (R7.2, R7.3). Window is validated by whitelist.
create function public.scholar_dashboard(p_window text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz; v_uid uuid := (select auth.uid());
begin
  if not public.is_scholar() then raise exception 'forbidden' using errcode = '42501'; end if;
  v_from := case p_window
    when '1h' then now() - interval '1 hour' when '24h' then now() - interval '24 hours'
    when '7d' then now() - interval '7 days' when '30d' then now() - interval '30 days'
    when 'all' then '-infinity'::timestamptz
    else null end;
  if v_from is null then raise exception 'invalid window' using errcode = '22023'; end if;
  return jsonb_build_object(
    'scanned_total',   (select count(*) from public.scanned_events where scanned_at >= v_from),
    'scanned_by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from
                          (select kind, count(*) n from public.scanned_events where scanned_at >= v_from group by kind) k),
    'auto_replies',    (select count(*) from public.auto_replies where status = 'posted' and posted_at >= v_from),
    'pending_alerts',  (select count(*) from public.scholar_alerts where status in ('pending','claimed')),
    'my_published',    (select count(*) from public.verified_claims where author_id = v_uid and status = 'published' and published_at >= v_from),
    'my_resolved',     (select count(*) from public.scholar_alerts where resolved_by = v_uid and resolved_at >= v_from),
    'my_downstream_replies', (select count(*) from public.auto_replies r join public.verified_claims c on c.id = r.claim_id
                              where c.author_id = v_uid and r.status = 'posted' and r.posted_at >= v_from)
  );
end $$;
grant execute on function public.scholar_dashboard(text) to authenticated;

-- Retention (R5.12): scheduled by the scanner at the end of each run.
create function public.purge_old_excerpts() returns integer language sql security definer set search_path = '' as $$
  with u as (update public.scanned_events set excerpt = null where excerpt is not null and scanned_at < now() - interval '90 days' returning 1)
  select count(*)::int from u
$$;
revoke all on function public.purge_old_excerpts() from public, anon, authenticated;
grant execute on function public.purge_old_excerpts() to service_role;
```

Seed policy: **no seed rows for claims, events, scholars, or metrics**. The only seeded rows are structural: `narrative_categories` (taxonomy), `platform_limits` (one row per platform), and `sources` entries created by scholars. `supabase/seed.sql` contains only these.

### 2.7 Shared TypeScript types and Zod (`packages/shared`)

Database types are generated into `packages/shared/src/db.types.ts`. Domain types and API contracts:

```ts
import { z } from "zod";

export const Language = z.enum(["en", "ur", "ar", "fr", "id", "tr"]);
export const ClaimClass = z.enum(["muttafiqa", "ikhtilafi"]);
export const Verdict = z.enum([
  "authentic", "misattributed", "fabricated", "out_of_context", "distorted", "sound", "unsupported",
]);
export const School = z.enum([
  "hanafi_deobandi", "hanafi_barelvi", "maliki", "shafii", "hanbali",
  "ahle_hadith", "jafari_shia", "ibadi", "other",
]);
export const Platform = z.enum(["youtube", "reddit", "bluesky", "x", "instagram", "tiktok"]);
export const DashboardWindow = z.enum(["1h", "24h", "7d", "30d", "all"]);

export const LocalizedText = z.record(Language, z.string().min(1)).refine((v) => "en" in v, "en is required");

export const VerifyRequest = z.object({
  text: z.string().trim().min(8).max(4000).optional(),
  url: z.string().url().max(2048).optional(),
  lang: Language.default("en"),
}).refine((v) => Boolean(v.text) !== Boolean(v.url), "provide exactly one of text or url");

export const MatchMethod = z.enum(["exact", "semantic", "none"]);
export const VerifyResponse = z.object({
  status: z.enum(["matched", "possible_match", "not_yet_verified", "paused"]),
  method: MatchMethod,
  similarity: z.number().min(0).max(1).nullable(),
  claim: z.object({
    slug: z.string(),
    verdict: Verdict,
    claimClass: ClaimClass,
    summary: z.string(),
    cardUrl: z.string().url(),
    publishedAt: z.string().datetime(),
    approvedBy: z.object({ name: z.string(), title: z.string(), institution: z.string() }),
    citations: z.array(z.object({ id: z.string().uuid(), reference: z.string(), kind: z.string() })),
  }).nullable(),
  audit: z.object({
    citationCount: z.number().int().nonnegative(),
    lastReviewedAt: z.string().datetime().nullable(),
    alertQueued: z.boolean(),
  }),
});

export const PublishClaimInput = z.object({
  alertId: z.string().uuid().nullable(),
  slug: z.string().regex(/^[a-z0-9-]{3,90}$/),
  claimText: z.string().min(8).max(4000),
  claimClass: ClaimClass,
  verdict: Verdict,
  verdictSummary: LocalizedText,
  commonGround: LocalizedText.optional(),
  viralFragment: z.string().optional(),
  sourcePassage: z.string().optional(),
  fragmentStart: z.number().int().nonnegative().optional(),
  fragmentEnd: z.number().int().positive().optional(),
  categoryId: z.string().uuid().optional(),
  citations: z.array(z.object({ sourceId: z.string().uuid(), note: z.string().optional() })).min(1),
  perspectives: z.array(z.object({
    school: School, positionText: LocalizedText, citationIds: z.array(z.string().uuid()).min(1),
  })).default([]),
  agreeingSchools: z.array(School).default([]),
  autoReplyEnabled: z.boolean().default(false),
  highSensitivity: z.boolean().default(false),
}).superRefine((v, ctx) => {
  if (v.claimClass === "ikhtilafi") {
    if (v.perspectives.length < 2) ctx.addIssue({ code: "custom", path: ["perspectives"], message: "need >= 2 perspectives" });
    if (!v.commonGround) ctx.addIssue({ code: "custom", path: ["commonGround"], message: "common ground required" });
  }
  if ((v.fragmentStart === undefined) !== (v.fragmentEnd === undefined))
    ctx.addIssue({ code: "custom", path: ["fragmentEnd"], message: "fragment range must be complete" });
});

export const ProvisionScholarInput = z.object({
  fullName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(80),
  specialization: z.string().trim().min(2).max(160),
  school: School,
  institution: z.string().trim().min(2).max(160),
  email: z.string().email().toLowerCase(),
  temporaryPassword: z.string().min(14).max(128),
});

export const InquiryInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email(),
  organization: z.string().trim().max(160).optional(),
  budgetBand: z.enum(["under_5k", "5k_25k", "25k_100k", "over_100k", "not_sure"]),
  message: z.string().trim().min(20).max(4000),
  website: z.string().max(0).optional(), // honeypot
});

export type VerifyResponse = z.infer<typeof VerifyResponse>;
export type PublishClaimInput = z.infer<typeof PublishClaimInput>;
```

## 3. Components and flows

### 3.1 Verification pipeline (RAG) [R2.1 to R2.7, R8]

```mermaid
sequenceDiagram
  participant U as User
  participant R as POST /api/v1/verify
  participant DB as Postgres
  participant AI as Embedding provider
  U->>R: text or url
  R->>R: Zod, rate limit, normalize (NFKC, strip diacritics for match key, collapse whitespace)
  R->>DB: select by fingerprint (published)
  alt exact hit
    DB-->>R: claim, citations, scholar
  else miss
    R->>DB: ai_cache by key
    alt cache miss and budget ok
      R->>AI: embed(text)
      R->>DB: ai_cache insert
    end
    R->>DB: rpc match_claims(embedding, 5, 0.75)
    alt top >= 0.90
      DB-->>R: matched
    else 0.75..0.90
      DB-->>R: possible_match
    else none
      R->>DB: upsert alert (rate-limited, deduped)
      DB-->>R: not_yet_verified
    end
  end
  R-->>U: VerifyResponse (Zod validated)
```

The public route never generates a verdict. Retrieval returns only scholar-published rows. When the AI budget is exhausted the response is `status: "paused"` plus exact and trigram (`pg_trgm`) matches, which need no AI.

### 3.2 Evidence card [R2.16 to R2.19]

`apps/web/app/api/og/card/[slug]/route.tsx` uses `ImageResponse` (Satori) on the Node runtime (fonts loaded from `public/fonts` with subsetting; Arabic and Urdu shaping uses Noto Naskh/Nastaliq subsets). Steps: Zod-validate slug and format, fetch claim and scholar through the anon client (RLS enforces published), compute hash `HMAC(CARD_SECRET, slug|content_hash|published_at)`, render, set `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800` and `ETag: content_hash`. `/verify/[hash]` recomputes and shows a verified or mismatch state.

### 3.3 Scanner [R5]

```mermaid
flowchart TD
  A[Cron 30 min] --> B[Create worker_runs row]
  B --> C[Load active scan_targets + platform_limits]
  C --> D{Per platform adapter}
  D -->|API| E[YouTube / Reddit / Bluesky]
  D -->|Playwright| F[X / Instagram / TikTok]
  E & F --> G[Normalize + fingerprint + hash author]
  G --> H[Insert scanned_events ON CONFLICT DO NOTHING]
  H -->|new row| I{Match?}
  I -->|exact or semantic >= .90 and auto_reply_enabled| J{Reply guards}
  J -->|ok| K[Post reply + insert auto_replies]
  J -->|blocked| L[outcome: skipped]
  I -->|no / below threshold| M[rpc upsert_scholar_alert]
  K & L & M --> N[Update worker_runs stats]
```

Adapter interface:

```ts
export interface PlatformAdapter {
  readonly platform: Platform;
  search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem>;
  reply(item: RawItem, text: string, ctx: RunContext): Promise<{ url: string }>;
}
```

Guards before any reply: `DRY_RUN` off, `platform_limits.paused = false`, hourly reply count < `replies_per_hour`, no reply to this `author_hash` in 24 h, item not older than 72 h, item not itself authored by `@MizanVerified`, claim `auto_reply_enabled`. Pacing: randomized delay `U(4s, 12s)` between Playwright actions, per-platform run budget, stop on 429 or CAPTCHA or login wall. Reply text is a deterministic template filled from scholar-approved fields (verdict summary in the post's language if a reviewed translation exists, one citation, card URL), never free-form AI text.

Workflow outline:

```yaml
name: autonomous-scanner
on:
  schedule: [{ cron: "*/30 * * * *" }]
  workflow_dispatch: { inputs: { dry_run: { type: boolean, default: false } } }
concurrency: { group: scanner, cancel-in-progress: false }
permissions: { contents: read }
jobs:
  scan:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @mizan/scanner exec playwright install --with-deps chromium
      - run: pnpm --filter @mizan/scanner start
        env:
          DRY_RUN: ${{ inputs.dry_run || 'false' }}
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
          # platform credentials from secrets
```

GitHub free minutes: a 30-minute cadence with a 20-minute cap can exceed 2,000 min/month on private repos. The repo is public, where Actions minutes are free. The design assumes a public repo (matches the "public showcase" goal). If it goes private, raise the cadence interval or cap run time.

### 3.4 Authentication and authorization

- Supabase Auth: `enable_signup = false`, email confirmations on, JWT expiry 1 h. Middleware (`middleware.ts`) uses `@supabase/ssr` and checks role from `profiles` for `/admin` and `/scholar/*`; `must_change_password` forces `/account/password`.
- Provisioning server action (`admin/actions.ts`): verify `is_super_admin` server-side, Zod parse, `auth.admin.createUser({ email, password, email_confirm: true })`, insert `profiles` and `scholars` through the service client, on any error `auth.admin.deleteUser`. Write `audit_log`. The service-role client lives in `lib/supabase/admin.ts` with `import "server-only"`.
- Three Supabase clients: `browser` (anon key), `server` (cookie session, user RLS), `admin` (service role, server-only, used only in provisioning, rate-limited public writes, and AI cache).

### 3.5 API surface

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/api/v1/verify` | POST | optional API key | Verify text or URL |
| `/api/v1/claims/[slug]` | GET | none | Published claim with citations |
| `/api/v1/claims` | GET | none | Search/list (cursor pagination) |
| `/api/og/card/[slug]` | GET | none | Evidence card image |
| `/api/v1/transcript` | POST | none | Transcript claim analyzer |
| `/api/v1/script` | POST | none | Reel script from a published claim |
| `/api/v1/reports` | POST | none | Community report |
| `/api/v1/inquiries` | POST | none | Commission NAQSHIO |
| `/api/v1/analytics/*` | GET | none | Aggregates from RPCs |
| `/api/v1/digest` | GET | none | Weekly digest |
| `/api/v1/openapi.json` | GET | none | OpenAPI 3.1 |
| `/api/scholar/alerts/[id]/claim` | POST | scholar | Soft-lock alert |
| `/api/scholar/publish` | POST | scholar | Publish claim and close alert |
| `/admin/actions` | server action | super admin | Provision, deactivate, reset |

All handlers use a shared `route()` wrapper: Zod parse, rate limit, auth guard, problem+json errors, response parse.

### 3.6 Frontend structure

- `app/(story)/page.tsx` renders Act I (client island `StoryStage` with R3F, lazy), then Act II `<Workspace/>`, Act III `<Analytics/>`, footer. Scene state is driven by scroll progress through one `useScroll` value; scenes are separate components with documented draw-call budgets.
- Motion tokens in `lib/motion.ts`; reduced motion handled by `useReducedMotion()` and CSS media query, rendering `StaticStory`.
- Charts: lightweight SVG components (visx or hand-built) with `<table>` fallbacks, no heavy chart library in the first bundle.
- i18n: `next-intl`, with `dir` set from locale.
- Low-bandwidth mode: cookie `lb=1` or `Save-Data: on` routes to a text-only layout.

### 3.7 Extension

MV3. `manifest.json` permissions: `activeTab`, `contextMenus`, `storage`; `host_permissions` limited to the MIZAN API origin. Background service worker handles the context-menu "Verify with MIZAN", calls `/api/v1/verify`, and the popup shows verdict, card link, and confidence audit. No content scripts reading pages beyond the selection.

## 4. Security model

| Asset | Anonymous | Scholar | Super Admin | Service role |
|---|---|---|---|---|
| Published claims, citations, sources | read | read | read/write | all |
| Draft claims | none | read | all | all |
| Claim writes | none | via `publish_claim` only | all | all |
| `scanned_events`, `auto_replies`, `scholar_alerts` | none (aggregates by RPC) | read | read | all |
| `claim_embeddings`, `ai_cache`, `rate_limits` | none | none | none | all |
| `project_inquiries`, `community_reports` | none (insert via route) | reports read | all | all |
| `profiles`, `scholars` | scholars: public credentials | own profile | all | all |

Other controls: CSP with nonces, HSTS, `frame-ancestors 'none'` except the widget route, strict CORS on `/api/v1`, API keys stored as SHA-256 hashes, IP addresses stored only as salted hashes, secrets in Vercel env and GitHub secrets, dependency audit and `gitleaks` in CI.

pgTAP tests must prove: anon cannot select from any non-public table; anon cannot read a draft; a scholar cannot update `profiles.role`; a scholar cannot insert into `verified_claims` directly; `publish_claim` fails for an ikhtilafi claim with one perspective; duplicate alerts collapse into one; `audit_log` rejects update and delete.

## 5. Error handling

Problem+json with stable `type` URIs (`/problems/validation`, `/rate-limited`, `/unauthorized`, `/forbidden`, `/not-found`, `/ai-paused`, `/conflict`). Scanner errors are isolated per platform and per item; a failing adapter marks the run `partial` and records the error in `worker_runs.errors`. Playwright blocks (CAPTCHA, login wall) disable that platform for the remainder of the run.

## 6. Testing strategy

| Layer | Tool | Focus |
|---|---|---|
| Unit | Vitest | normalization, fingerprinting, hash, reply template, guards, Zod schemas |
| DB | pgTAP via `supabase test db` | RLS matrix, constraints, RPCs |
| API | Vitest + supertest-style handlers | validation, rate limits, problem+json |
| E2E | Playwright | verify flow, diff pane, admin provisioning, scholar resolve flow |
| A11y | axe-core in Playwright | each page in light/reduced-motion/RTL |
| Perf | Lighthouse CI | LCP, INP proxy (TBT), CLS, JS budget |
| Worker | Vitest with recorded adapter fakes | only in tests, never shipped data |

## 7. Content and ethics guardrails

- Every verdict, perspective, and counter-narrative is scholar-approved. AI output is `draft` until approved.
- Ikhtilafi pages never rank schools. Fixed alphabetical school order, neutral language checked by a moderation prompt plus scholar sign-off.
- Auto-replies are templates from approved text only. Unknown content goes to scholars, never to a public reply.
