-- 0003: knowledge base. Everything public-facing about a verdict lives here.
-- Writes by scholars go through SECURITY DEFINER RPCs (see 0007); direct client writes are denied by RLS (0004).

create table public.sources (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 200),
  url        text check (url is null or url ~* '^https?://'),
  license    text not null check (char_length(btrim(license)) > 0), -- R2.24: no license, no publication
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (name)
);

create table public.primary_sources (
  id               uuid primary key default gen_random_uuid(),
  kind             public.source_kind not null,
  source_id        uuid not null references public.sources (id),
  reference        text not null check (char_length(reference) between 2 and 200), -- "Quran 5:32", "Sahih al-Bukhari 1"
  work_title       text not null check (char_length(work_title) between 2 and 200),
  author           text,
  language         text not null default 'ar' check (language ~ '^[a-z]{2}$'),
  text_original    text not null check (char_length(text_original) > 0),
  text_translation jsonb not null default '{}'::jsonb check (jsonb_typeof(text_translation) = 'object'),
  grading          text,
  grader           text,
  chain            text,
  matn             text,
  asbab_al_nuzul   text,
  surah            smallint check (surah between 1 and 114),
  ayah             smallint check (ayah > 0),
  era_year_ce      integer,
  created_by       uuid not null references public.profiles (id),
  created_at       timestamptz not null default now(),
  unique (kind, reference, work_title),
  constraint quran_has_location check (kind <> 'quran' or (surah is not null and ayah is not null)),
  constraint grader_needs_grading check (grader is null or grading is not null)
);
create index primary_sources_ref_trgm on public.primary_sources using gin (reference extensions.gin_trgm_ops);
create index primary_sources_quran_idx on public.primary_sources (surah, ayah) where kind = 'quran';
create index primary_sources_kind_idx on public.primary_sources (kind);
create index primary_sources_source_idx on public.primary_sources (source_id);

create table public.narrative_categories (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  kind       public.narrative_kind not null,
  label      jsonb not null check (label ? 'en'),
  created_at timestamptz not null default now()
);

create table public.verified_claims (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  fingerprint            text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  claim_text             text not null check (char_length(claim_text) between 8 and 4000),
  claim_class            public.claim_class not null,
  status                 public.claim_status not null default 'draft',
  verdict                text not null check (verdict in
                           ('authentic', 'misattributed', 'fabricated', 'out_of_context', 'distorted', 'sound', 'unsupported')),
  verdict_summary        jsonb not null check (verdict_summary ? 'en'),
  common_ground          jsonb check (common_ground is null or common_ground ? 'en'),
  counter_narrative      jsonb check (counter_narrative is null or counter_narrative ? 'en'),
  individual_vs_religion jsonb check (individual_vs_religion is null or individual_vs_religion ? 'en'),
  viral_fragment         text,
  source_passage         text,
  fragment_start         integer,
  fragment_end           integer,
  category_id            uuid references public.narrative_categories (id),
  is_misconception       boolean not null default false,
  individual_act         boolean not null default false,
  high_sensitivity       boolean not null default false,
  auto_reply_enabled     boolean not null default false,
  agreeing_schools       public.school_of_thought[] not null default '{}',
  content_hash           text check (content_hash is null or content_hash ~ '^[0-9a-f]{64}$'),
  author_id              uuid not null references public.scholars (id),
  approved_by            uuid references public.scholars (id),
  published_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint fragment_in_bounds check (
    (fragment_start is null and fragment_end is null)
    or (source_passage is not null and fragment_start >= 0 and fragment_end > fragment_start
        and fragment_end <= char_length(source_passage))),
  constraint published_has_meta check (
    status <> 'published' or (published_at is not null and approved_by is not null and content_hash is not null)),
  constraint ikhtilafi_has_common_ground check (
    claim_class <> 'ikhtilafi' or status <> 'published' or common_ground is not null),
  constraint auto_reply_only_published check (not auto_reply_enabled or status = 'published')
);
-- One live claim per fingerprint; retired/draft rows do not block re-publication.
create unique index verified_claims_fp_live on public.verified_claims (fingerprint)
  where status in ('published', 'in_review');
create index verified_claims_status_pub on public.verified_claims (status, published_at desc);
create index verified_claims_text_trgm on public.verified_claims using gin (claim_text extensions.gin_trgm_ops);
create index verified_claims_misconception on public.verified_claims (published_at desc)
  where status = 'published' and is_misconception;
create index verified_claims_author on public.verified_claims (author_id, published_at desc);
create index verified_claims_category on public.verified_claims (category_id);
create trigger verified_claims_touch before update on public.verified_claims
  for each row execute function public.touch_updated_at();

create table public.claim_citations (
  claim_id  uuid not null references public.verified_claims (id) on delete cascade,
  source_id uuid not null references public.primary_sources (id),
  position  smallint not null default 0,
  note      text check (note is null or char_length(note) <= 1000),
  primary key (claim_id, source_id)
);
create index claim_citations_source on public.claim_citations (source_id);

create table public.claim_perspectives (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid not null references public.verified_claims (id) on delete cascade,
  school        public.school_of_thought not null,
  position_text jsonb not null check (position_text ? 'en'),
  citation_ids  uuid[] not null check (cardinality(citation_ids) >= 1), -- R2.14
  unique (claim_id, school)
);

create table public.claim_embeddings (
  claim_id   uuid primary key references public.verified_claims (id) on delete cascade,
  embedding  extensions.vector(768) not null,
  model      text not null,
  created_at timestamptz not null default now()
);
create index claim_embeddings_hnsw on public.claim_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.claim_translations (
  claim_id           uuid not null references public.verified_claims (id) on delete cascade,
  lang               text not null check (lang in ('en', 'ur', 'ar', 'fr', 'id', 'tr')),
  summary            text not null check (char_length(summary) > 0),
  counter_narrative  text,
  machine_translated boolean not null default true,
  reviewed_by        uuid references public.scholars (id),
  reviewed_at        timestamptz,
  primary key (claim_id, lang),
  constraint reviewed_has_reviewer check (machine_translated or (reviewed_by is not null and reviewed_at is not null))
);

create table public.quote_attributions (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid not null references public.verified_claims (id) on delete cascade,
  attributed_to text not null check (char_length(attributed_to) between 2 and 200),
  quote_text    text not null check (char_length(quote_text) between 4 and 2000),
  fingerprint   text not null unique check (fingerprint ~ '^[0-9a-f]{64}$')
);
create index quote_attributions_claim on public.quote_attributions (claim_id);

create table public.timeline_events (
  id        uuid primary key default gen_random_uuid(),
  claim_id  uuid references public.verified_claims (id) on delete cascade,
  year_ce   integer not null,
  year_ah   integer,
  title     jsonb not null check (title ? 'en'),
  body      jsonb not null check (body ? 'en'),
  source_id uuid not null references public.primary_sources (id),
  created_by uuid not null references public.scholars (id),
  created_at timestamptz not null default now()
);
create index timeline_events_year on public.timeline_events (year_ce);
create index timeline_events_claim on public.timeline_events (claim_id);

-- Publication rules (R2.13, R2.14, R7.7). Runs on the transition into 'published'.
create function public.validate_publish() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_missing integer;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if (select count(*) from public.claim_citations c where c.claim_id = new.id) < 1 then
      raise exception 'published claim needs at least one citation' using errcode = '23514';
    end if;

    if new.claim_class = 'ikhtilafi'
       and (select count(*) from public.claim_perspectives p where p.claim_id = new.id) < 2 then
      raise exception 'ikhtilafi claim needs at least two perspectives' using errcode = '23514';
    end if;

    select count(*) into v_missing
      from public.claim_perspectives p
      cross join lateral unnest(p.citation_ids) as cid(id)
     where p.claim_id = new.id
       and not exists (select 1 from public.primary_sources s where s.id = cid.id);
    if v_missing > 0 then
      raise exception 'perspective cites an unknown primary source' using errcode = '23503';
    end if;

    if new.high_sensitivity and (new.approved_by is null or new.approved_by = new.author_id) then
      raise exception 'high sensitivity claim needs approval by a second scholar' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;

create trigger verified_claims_validate before insert or update on public.verified_claims
  for each row execute function public.validate_publish();
