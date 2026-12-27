-- 0006: community input, client inquiries, courses, API keys, rate limits, AI cache/usage, audit log.

create table public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  url         text check (url is null or url ~* '^https?://'),
  description text not null check (char_length(description) between 10 and 2000),
  category    text not null check (category in ('misinformation', 'islamophobia', 'fake_quote', 'other')),
  status      public.report_status not null default 'new',
  ip_hash     text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index community_reports_queue on public.community_reports (status, created_at desc);

create table public.project_inquiries (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 120),
  email        extensions.citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  organization text check (organization is null or char_length(organization) <= 160),
  budget_band  text not null check (budget_band in ('under_5k', '5k_25k', '25k_100k', 'over_100k', 'not_sure')),
  message      text not null check (char_length(message) between 20 and 4000),
  status       public.inquiry_status not null default 'new',
  ip_hash      text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now()
);
create index project_inquiries_queue on public.project_inquiries (status, created_at desc);

create table public.courses (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  title      jsonb not null check (title ? 'en'),
  summary    jsonb not null check (summary ? 'en'),
  author_id  uuid not null references public.scholars (id),
  status     public.claim_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint course_published_meta check (status <> 'published' or published_at is not null)
);

create table public.lessons (
  id        uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  position  smallint not null check (position >= 0),
  title     jsonb not null check (title ? 'en'),
  body      jsonb not null check (body ? 'en'),
  quiz      jsonb not null default '[]'::jsonb check (jsonb_typeof(quiz) = 'array'),
  claim_id  uuid references public.verified_claims (id),
  unique (course_id, position)
);

create table public.api_keys (
  id          uuid primary key default gen_random_uuid(),
  owner_label text not null check (char_length(owner_label) between 2 and 120),
  key_prefix  text not null unique check (key_prefix ~ '^mzn_[a-z0-9]{8}$'),
  key_hash    text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  daily_limit integer not null default 1000 check (daily_limit > 0),
  revoked_at  timestamptz,
  created_by  uuid not null references public.profiles (id),
  created_at  timestamptz not null default now()
);

create table public.rate_limits (
  bucket       text not null,
  window_start timestamptz not null,
  hits         integer not null default 1 check (hits >= 0),
  primary key (bucket, window_start)
);
create index rate_limits_window on public.rate_limits (window_start);

create table public.ai_cache (
  cache_key     text primary key check (cache_key ~ '^[0-9a-f]{64}$'),
  task          text not null check (task in ('embedding', 'translation', 'script', 'claim_split', 'counter_narrative')),
  model         text not null,
  input_preview text not null check (char_length(input_preview) <= 280),
  output        jsonb not null,
  embedding     extensions.vector(768),
  hit_count     integer not null default 0 check (hit_count >= 0),
  created_at    timestamptz not null default now(),
  last_hit_at   timestamptz
);
create index ai_cache_hnsw on public.ai_cache using hnsw (embedding extensions.vector_cosine_ops);
create index ai_cache_task on public.ai_cache (task);

create table public.ai_usage (
  day      date not null,
  provider text not null check (provider in ('gemini', 'groq')),
  tokens   bigint not null default 0 check (tokens >= 0),
  requests integer not null default 0 check (requests >= 0),
  primary key (day, provider)
);

create table public.audit_log (
  id        bigint generated always as identity primary key,
  actor_id  uuid references public.profiles (id) on delete set null,
  action    text not null check (char_length(action) between 2 and 80),
  entity    text not null,
  entity_id text,
  meta      jsonb not null default '{}'::jsonb,
  at        timestamptz not null default now()
);
create index audit_log_at on public.audit_log (at desc);

-- Append-only (NFR-10). on delete set null on actor_id would need an update, so profile deletion is
-- handled by deactivation instead of deletion.
create function public.audit_log_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end
$$;
create trigger audit_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

alter table public.community_reports enable row level security;
alter table public.project_inquiries enable row level security;
alter table public.courses           enable row level security;
alter table public.lessons           enable row level security;
alter table public.api_keys          enable row level security;
alter table public.rate_limits       enable row level security;
alter table public.ai_cache          enable row level security;
alter table public.ai_usage          enable row level security;
alter table public.audit_log         enable row level security;

-- Reports and inquiries are inserted by route handlers with the service role after Zod validation,
-- honeypot and rate limiting, so ip_hash is server-computed. Anon has no direct access.
create policy reports_scholar_read on public.community_reports for select to authenticated using (public.is_scholar());
create policy reports_admin_all on public.community_reports for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy inquiries_admin_all on public.project_inquiries for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy courses_public_read on public.courses for select to anon, authenticated using (status = 'published');
create policy courses_scholar_own on public.courses for all to authenticated
  using (public.is_scholar() and author_id = (select auth.uid()))
  with check (public.is_scholar() and author_id = (select auth.uid()));
create policy courses_admin_all on public.courses for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create function public.is_course_published(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c where c.id = p_course and c.status = 'published')
$$;
create function public.owns_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c where c.id = p_course and c.author_id = (select auth.uid()))
$$;
revoke all on function public.is_course_published(uuid) from public;
revoke all on function public.owns_course(uuid) from public;
grant execute on function public.is_course_published(uuid) to anon, authenticated, service_role;
grant execute on function public.owns_course(uuid) to authenticated, service_role;

create policy lessons_public_read on public.lessons for select to anon, authenticated
  using (public.is_course_published(course_id));
create policy lessons_scholar_own on public.lessons for all to authenticated
  using (public.is_scholar() and public.owns_course(course_id))
  with check (public.is_scholar() and public.owns_course(course_id));
create policy lessons_admin_all on public.lessons for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy api_keys_admin_all on public.api_keys for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_super_admin());

-- rate_limits, ai_cache, ai_usage: no policies. Service role only.
