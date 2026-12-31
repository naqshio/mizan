-- 0018: Scanner V2 core. Query families and scheduling on scan_targets, scholar-reviewed claim
-- patterns, a pool of discovered content to re-check, classifier results with the decision that
-- followed, reviewer feedback, and an idempotent response outbox with claim version checks.
--
-- Access model: the scanner writes with the service role. Scholars read everything here and may
-- add patterns and feedback as themselves. Visitors have no access. Every table has RLS enabled.

-- Languages: ur = Urdu script, ur-latn = Roman Urdu.
-- ---------------------------------------------------------------------------------------------
-- scan_targets: five query families, language, priority and scheduling
-- ---------------------------------------------------------------------------------------------
alter table public.scan_targets
  add column query_family text not null default 'direct_claim'
    check (query_family in ('direct_claim', 'verse_reference', 'collective_blame', 'partial_quote', 'broad_topic')),
  add column language text not null default 'en'
    check (language in ('en', 'ur', 'ur-latn', 'ar', 'fr', 'id', 'tr')),
  add column priority smallint not null default 5 check (priority between 1 and 10), -- 10 = most frequent
  add column last_run_at timestamptz,
  add column next_run_at timestamptz not null default now(),
  add column max_pages smallint not null default 1 check (max_pages between 1 and 10);

create index scan_targets_due on public.scan_targets (platform, next_run_at) where is_active;
create index scan_targets_family on public.scan_targets (query_family, language);

-- ---------------------------------------------------------------------------------------------
-- claim_patterns: scholar-reviewed phrasings that identify a verified claim in the wild
-- ---------------------------------------------------------------------------------------------
create table public.claim_patterns (
  id           uuid primary key default gen_random_uuid(),
  claim_id     uuid not null references public.verified_claims (id) on delete cascade,
  language     text not null check (language in ('en', 'ur', 'ur-latn', 'ar', 'fr', 'id', 'tr')),
  pattern_text text not null check (char_length(pattern_text) between 2 and 300),
  -- phrase: normalized text must contain it. keywords: every listed word must appear.
  -- verse_ref: "9:5" or "9:4-6". No regular expressions: patterns are data, never code.
  pattern_type text not null check (pattern_type in ('phrase', 'keywords', 'verse_ref')),
  reviewed_by  uuid not null references public.scholars (id),
  version      integer not null default 1 check (version >= 1),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  constraint verse_ref_format check (pattern_type <> 'verse_ref' or pattern_text ~ '^[0-9]{1,3}:[0-9]{1,3}(-[0-9]{1,3})?$'),
  unique (claim_id, language, pattern_type, pattern_text, version)
);
create index claim_patterns_active on public.claim_patterns (language) where is_active;
create index claim_patterns_claim on public.claim_patterns (claim_id);

-- ---------------------------------------------------------------------------------------------
-- discovery_sources: videos and threads found by broad queries, re-checked for new comments
-- ---------------------------------------------------------------------------------------------
create table public.discovery_sources (
  id                  uuid primary key default gen_random_uuid(),
  external_content_id text not null check (char_length(external_content_id) between 1 and 200),
  platform            public.platform not null,
  content_type        text not null check (content_type in ('video', 'post', 'thread', 'reel')),
  topic_category      uuid references public.narrative_categories (id),
  first_seen_at       timestamptz not null default now(),
  last_checked_at     timestamptz,
  next_check_at       timestamptz not null default now(),
  expires_at          timestamptz not null default now() + interval '7 days',
  check_count         integer not null default 0 check (check_count >= 0),
  unique (platform, external_content_id),
  constraint expiry_after_first_seen check (expires_at > first_seen_at)
);
create index discovery_sources_due on public.discovery_sources (platform, next_check_at);
create index discovery_sources_expiry on public.discovery_sources (expires_at);

-- ---------------------------------------------------------------------------------------------
-- classification_results: what the classifier saw and the decision the gate took
-- ---------------------------------------------------------------------------------------------
create table public.classification_results (
  id                 uuid primary key default gen_random_uuid(),
  scanned_item_id    uuid not null references public.scanned_events (id) on delete cascade,
  stance             text not null check (stance in (
                       'ASSERTS_CLAIM', 'ENDORSES_CLAIM', 'REFUTES_CLAIM', 'EDUCATIONAL', 'GENUINE_QUESTION',
                       'QUOTING_WITHOUT_ENDORSEMENT', 'NEWS_REPORTING', 'OPINION_OR_CRITICISM', 'SATIRE', 'UNCLEAR')),
  safety_category    text not null check (safety_category in (
                       'NONE', 'COLLECTIVE_BLAME', 'IDENTITY_BASED_ABUSE', 'DEHUMANIZATION', 'THREAT', 'UNCLEAR')),
  extracted_claim    text check (extracted_claim is null or char_length(extracted_claim) <= 400),
  matched_claim_id   uuid references public.verified_claims (id),
  evidence_span      text check (evidence_span is null or char_length(evidence_span) <= 500),
  context_complete   boolean not null,
  classifier_version text not null check (char_length(classifier_version) between 2 and 40),
  decision           text not null check (decision in (
                       'SAFETY_REVIEW', 'SKIP_PUBLIC_REPLY', 'SKIP', 'QUESTION_QUEUE',
                       'SCHOLAR_ALERT', 'SCHOLAR_REVIEW', 'QUEUE_APPROVED_RESPONSE')),
  decision_reason    text not null check (char_length(decision_reason) between 3 and 300),
  created_at         timestamptz not null default now(),
  unique (scanned_item_id, classifier_version),
  -- A response can only be queued for a verified claim that the item was matched to.
  constraint approved_response_has_claim check (decision <> 'QUEUE_APPROVED_RESPONSE' or matched_claim_id is not null),
  constraint asserting_stance_has_evidence check (stance not in ('ASSERTS_CLAIM', 'ENDORSES_CLAIM') or evidence_span is not null)
);
create index classification_results_decision on public.classification_results (decision, created_at desc);
create index classification_results_claim on public.classification_results (matched_claim_id) where matched_claim_id is not null;

-- ---------------------------------------------------------------------------------------------
-- review_feedback: scholars mark classifier decisions right or wrong (training signal)
-- ---------------------------------------------------------------------------------------------
create table public.review_feedback (
  id                    uuid primary key default gen_random_uuid(),
  classification_id     uuid not null references public.classification_results (id) on delete cascade,
  reviewer_id           uuid not null references public.scholars (id),
  verdict               text not null check (verdict in (
                          'correct', 'wrong_stance', 'wrong_safety', 'wrong_claim', 'should_have_replied', 'should_not_have_replied')),
  note                  text check (note is null or char_length(note) <= 1000),
  created_at            timestamptz not null default now(),
  unique (classification_id, reviewer_id)
);
create index review_feedback_verdict on public.review_feedback (verdict, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- response_outbox: approved responses waiting to be posted
-- ---------------------------------------------------------------------------------------------
create table public.response_outbox (
  id                uuid primary key default gen_random_uuid(),
  -- sha256(platform | external id | claim id | claim content hash | template version): one response
  -- per item and verdict version, however many times a run retries.
  idempotency_key   text not null unique check (idempotency_key ~ '^[0-9a-f]{64}$'),
  scanned_item_id   uuid not null references public.scanned_events (id) on delete cascade,
  classification_id uuid references public.classification_results (id) on delete set null,
  claim_id          uuid not null references public.verified_claims (id),
  -- Version check: the verdict's content_hash when the response was queued. Sending is refused
  -- once the verdict changed or stopped being cleared for auto-reply (outbox_is_current).
  claim_content_hash text not null check (claim_content_hash ~ '^[0-9a-f]{64}$'),
  platform          public.platform not null,
  reply_text        text not null check (char_length(reply_text) between 1 and 1000),
  template_version  smallint not null default 1 check (template_version >= 1),
  status            text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'cancelled', 'stale')),
  attempts          smallint not null default 0 check (attempts between 0 and 10),
  last_error        text check (last_error is null or char_length(last_error) <= 500),
  send_after        timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  sent_at           timestamptz,
  constraint sent_has_time check (status <> 'sent' or sent_at is not null)
);
create index response_outbox_ready on public.response_outbox (platform, send_after) where status = 'queued';
create index response_outbox_claim on public.response_outbox (claim_id);

-- ---------------------------------------------------------------------------------------------
-- Functions (service role only)
-- ---------------------------------------------------------------------------------------------
-- Queues a response. Refuses when the verdict is not published and cleared for auto-reply, or when
-- its content_hash no longer equals the version the caller classified against. Returns the new
-- outbox id, or null when this idempotency key already exists.
create function public.enqueue_response(
  p_key              text,
  p_item             uuid,
  p_classification   uuid,
  p_claim            uuid,
  p_expected_hash    text,
  p_platform         public.platform,
  p_text             text,
  p_template_version smallint default 1
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v_id   uuid;
begin
  select c.content_hash into v_hash
    from public.verified_claims c
   where c.id = p_claim and c.status = 'published' and c.auto_reply_enabled;
  if v_hash is null then
    raise exception 'claim is not published and cleared for auto-reply' using errcode = 'P0001';
  end if;
  if v_hash <> p_expected_hash then
    raise exception 'claim version changed since classification' using errcode = 'P0001';
  end if;

  insert into public.response_outbox
    (idempotency_key, scanned_item_id, classification_id, claim_id, claim_content_hash, platform, reply_text, template_version)
  values
    (p_key, p_item, p_classification, p_claim, p_expected_hash, p_platform, p_text, p_template_version)
  on conflict (idempotency_key) do nothing
  returning id into v_id;
  return v_id;
end
$$;

-- True while the outbox row's verdict is still published, still cleared for auto-reply and unchanged.
create function public.outbox_is_current(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.status = 'published' and c.auto_reply_enabled and c.content_hash = o.claim_content_hash
      from public.response_outbox o
      join public.verified_claims c on c.id = o.claim_id
     where o.id = p_id
  ), false)
$$;

-- Marks queued rows whose verdict changed or was withdrawn as stale, so they are never sent.
create function public.mark_stale_outbox() returns integer
language sql security definer set search_path = '' as $$
  with u as (
    update public.response_outbox o set status = 'stale', last_error = 'verdict changed or withdrawn'
     where o.status = 'queued' and not public.outbox_is_current(o.id)
    returning 1
  )
  select count(*)::integer from u
$$;

-- Removes expired source-pool entries. The pool stores identifiers only, never post text.
create function public.purge_expired_sources() returns integer
language sql security definer set search_path = '' as $$
  with d as (delete from public.discovery_sources s where s.expires_at < now() returning 1)
  select count(*)::integer from d
$$;

revoke all on function public.enqueue_response(text, uuid, uuid, uuid, text, public.platform, text, smallint) from public, anon, authenticated;
revoke all on function public.outbox_is_current(uuid) from public, anon, authenticated;
revoke all on function public.mark_stale_outbox() from public, anon, authenticated;
revoke all on function public.purge_expired_sources() from public, anon, authenticated;
grant execute on function public.enqueue_response(text, uuid, uuid, uuid, text, public.platform, text, smallint) to service_role;
grant execute on function public.outbox_is_current(uuid) to service_role;
grant execute on function public.mark_stale_outbox() to service_role;
grant execute on function public.purge_expired_sources() to service_role;

-- Alerts raised by the V2 gate: safety, genuine-question and scholar-review queues.
alter table public.scholar_alerts drop constraint scholar_alerts_origin_check;
alter table public.scholar_alerts add constraint scholar_alerts_origin_check
  check (origin in ('scanner', 'verifier', 'report', 'safety', 'question', 'review'));

-- ---------------------------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------------------------
alter table public.claim_patterns          enable row level security;
alter table public.discovery_sources       enable row level security;
alter table public.classification_results  enable row level security;
alter table public.review_feedback         enable row level security;
alter table public.response_outbox         enable row level security;

create policy patterns_scholar_read on public.claim_patterns for select to authenticated using (public.is_scholar());
-- A scholar adds patterns as themselves; the scanner reads active patterns with the service role.
create policy patterns_scholar_insert on public.claim_patterns for insert to authenticated
  with check (public.is_scholar() and reviewed_by = (select auth.uid()));
create policy patterns_scholar_update on public.claim_patterns for update to authenticated
  using (public.is_scholar() and reviewed_by = (select auth.uid()))
  with check (public.is_scholar() and reviewed_by = (select auth.uid()));
create policy patterns_admin_all on public.claim_patterns for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy sources_pool_scholar_read on public.discovery_sources for select to authenticated using (public.is_scholar());
create policy classifications_scholar_read on public.classification_results for select to authenticated using (public.is_scholar());
create policy outbox_scholar_read on public.response_outbox for select to authenticated using (public.is_scholar());

create policy feedback_scholar_read on public.review_feedback for select to authenticated using (public.is_scholar());
create policy feedback_scholar_insert on public.review_feedback for insert to authenticated
  with check (public.is_scholar() and reviewer_id = (select auth.uid()));
create policy feedback_scholar_update on public.review_feedback for update to authenticated
  using (public.is_scholar() and reviewer_id = (select auth.uid()))
  with check (public.is_scholar() and reviewer_id = (select auth.uid()));
