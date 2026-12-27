-- 0005: autonomous scanner data: targets, scanned events, replies, scholar alerts, run telemetry.
-- The scanner writes with the service role. Scholars read. The public sees aggregates only (0007).

create table public.scan_targets (
  id                uuid primary key default gen_random_uuid(),
  platform          public.platform not null,
  query             text not null check (char_length(query) between 2 and 200),
  is_hashtag        boolean not null default false,
  category_id       uuid not null references public.narrative_categories (id),
  is_active         boolean not null default true,
  max_items_per_run smallint not null default 25 check (max_items_per_run between 1 and 100),
  created_by        uuid not null references public.profiles (id),
  created_at        timestamptz not null default now(),
  unique (platform, query)
);
create index scan_targets_active on public.scan_targets (platform) where is_active;

create table public.scanned_events (
  id               uuid primary key default gen_random_uuid(),
  platform         public.platform not null,
  kind             public.content_kind not null,
  external_id      text not null check (char_length(external_id) between 1 and 200),
  url              text not null check (url ~* '^https://'),
  author_hash      text not null check (author_hash ~ '^[0-9a-f]{64}$'), -- sha256(salt|platform|author)
  excerpt          text check (char_length(excerpt) <= 500),
  lang             text check (lang ~ '^[a-z]{2,3}$'),
  region_code      text check (region_code ~ '^[A-Z]{2}$'),
  fingerprint      text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  target_id        uuid references public.scan_targets (id) on delete set null,
  category_id      uuid references public.narrative_categories (id),
  matched_claim_id uuid references public.verified_claims (id),
  match_method     text check (match_method in ('exact', 'semantic')),
  match_score      real check (match_score between 0 and 1),
  outcome          text not null check (outcome in ('replied', 'alerted', 'known_pending', 'skipped', 'dry_run')),
  scanned_at       timestamptz not null default now(),
  unique (platform, external_id),
  constraint match_consistent check ((matched_claim_id is null) = (match_method is null))
);
create index scanned_events_time          on public.scanned_events (scanned_at desc);
create index scanned_events_cat_time      on public.scanned_events (category_id, scanned_at desc);
create index scanned_events_platform_time on public.scanned_events (platform, scanned_at desc);
create index scanned_events_fp            on public.scanned_events (fingerprint);
create index scanned_events_author_recent on public.scanned_events (author_hash, scanned_at desc);

create table public.auto_replies (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null unique references public.scanned_events (id) on delete cascade,
  claim_id   uuid not null references public.verified_claims (id),
  platform   public.platform not null,
  reply_text text not null check (char_length(reply_text) between 1 and 1000),
  reply_url  text check (reply_url is null or reply_url ~* '^https://'),
  card_url   text not null check (card_url ~* '^https://'),
  status     public.reply_status not null,
  error      text,
  posted_at  timestamptz,
  created_at timestamptz not null default now(),
  constraint posted_has_url check (status <> 'posted' or (reply_url is not null and posted_at is not null))
);
create index auto_replies_claim         on public.auto_replies (claim_id, created_at desc);
create index auto_replies_platform_time on public.auto_replies (platform, posted_at desc);
create index auto_replies_posted        on public.auto_replies (posted_at desc) where status = 'posted';

create table public.scholar_alerts (
  id                uuid primary key default gen_random_uuid(),
  fingerprint       text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  sample_text       text not null check (char_length(sample_text) between 1 and 1000),
  sample_url        text check (sample_url is null or sample_url ~* '^https://'),
  platform          public.platform,          -- null when raised from the public verifier
  origin            text not null default 'scanner' check (origin in ('scanner', 'verifier', 'report')),
  first_event_id    uuid references public.scanned_events (id) on delete set null,
  category_id       uuid references public.narrative_categories (id),
  occurrence_count  integer not null default 1 check (occurrence_count >= 1),
  best_candidate_id uuid references public.verified_claims (id),
  best_score        real check (best_score between 0 and 1),
  status            public.alert_status not null default 'pending',
  claimed_by        uuid references public.scholars (id),
  claimed_until     timestamptz,
  resolved_by       uuid references public.scholars (id),
  resolved_claim_id uuid references public.verified_claims (id),
  created_at        timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  resolved_at       timestamptz,
  constraint resolved_has_meta check (
    status <> 'resolved' or (resolved_by is not null and resolved_claim_id is not null and resolved_at is not null)),
  constraint claimed_has_holder check (status <> 'claimed' or (claimed_by is not null and claimed_until is not null))
);
-- One open alert per fingerprint (R5.8). Resolved/dismissed alerts do not block new ones.
create unique index scholar_alerts_open_fp on public.scholar_alerts (fingerprint)
  where status in ('pending', 'claimed');
create index scholar_alerts_queue on public.scholar_alerts (status, occurrence_count desc, created_at);
create index scholar_alerts_resolved_by on public.scholar_alerts (resolved_by, resolved_at desc);

create table public.worker_runs (
  id          uuid primary key default gen_random_uuid(),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  git_sha     text check (git_sha is null or git_sha ~ '^[0-9a-f]{7,40}$'),
  dry_run     boolean not null default false,
  stats       jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object'),
  errors      jsonb not null default '[]'::jsonb check (jsonb_typeof(errors) = 'array'),
  status      text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  constraint finished_after_start check (finished_at is null or finished_at >= started_at)
);
create index worker_runs_started on public.worker_runs (started_at desc);

create table public.platform_limits (
  platform         public.platform primary key,
  replies_per_hour smallint not null default 6 check (replies_per_hour between 0 and 60),
  paused           boolean not null default false,
  paused_reason    text,
  updated_at       timestamptz not null default now()
);
create trigger platform_limits_touch before update on public.platform_limits
  for each row execute function public.touch_updated_at();

alter table public.scan_targets    enable row level security;
alter table public.scanned_events  enable row level security;
alter table public.auto_replies    enable row level security;
alter table public.scholar_alerts  enable row level security;
alter table public.worker_runs     enable row level security;
alter table public.platform_limits enable row level security;

create policy scan_targets_scholar_read on public.scan_targets for select to authenticated using (public.is_scholar());
create policy scan_targets_admin_all on public.scan_targets for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy events_scholar_read  on public.scanned_events for select to authenticated using (public.is_scholar());
create policy replies_scholar_read on public.auto_replies   for select to authenticated using (public.is_scholar());
create policy alerts_scholar_read  on public.scholar_alerts for select to authenticated using (public.is_scholar());
create policy runs_scholar_read    on public.worker_runs    for select to authenticated using (public.is_scholar());

create policy limits_scholar_read on public.platform_limits for select to authenticated using (public.is_scholar());
create policy limits_admin_all on public.platform_limits for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- Alert status changes go through claim_alert()/release_alert()/publish_claim()/dismiss_alert() (0007).
