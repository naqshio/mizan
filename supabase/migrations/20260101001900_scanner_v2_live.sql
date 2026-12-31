-- Scanner V2 Part 2: shadow mode, outbox dispatch, YouTube quota ledger, page-token checkpoints
-- and the intelligence summary read by /admin/scanner-intelligence.

-- ---------------------------------------------------------------------------------------------
-- response_outbox: shadow rows, dispatcher statuses, what the sender needs to post
-- ---------------------------------------------------------------------------------------------
alter table public.response_outbox drop constraint response_outbox_status_check;
update public.response_outbox set status = 'skipped_stale' where status = 'stale';
alter table public.response_outbox add constraint response_outbox_status_check check (status in (
  'queued', 'shadow', 'sending', 'sent', 'failed', 'cancelled', 'skipped', 'skipped_stale'));

-- shadow: classified and answered on paper only; never sent. skipped: a guard or dry run ruled it out.
-- skipped_stale: the verdict changed or was withdrawn after the response was queued.
alter table public.response_outbox
  add column reply_target    text check (reply_target is null or char_length(reply_target) <= 500),
  add column post_created_at timestamptz;

-- ---------------------------------------------------------------------------------------------
-- Other tables
-- ---------------------------------------------------------------------------------------------
alter table public.scanned_events drop constraint scanned_events_match_method_check;
alter table public.scanned_events add constraint scanned_events_match_method_check
  check (match_method in ('exact', 'semantic', 'pattern'));

alter table public.worker_runs add column shadow_mode boolean not null default false;

-- Page tokens per comment mode ({"relevance": "...", "search": "..."}), so a thread is read deeper on each visit.
alter table public.discovery_sources
  add column page_tokens jsonb not null default '{}'::jsonb check (jsonb_typeof(page_tokens) = 'object');

-- Any signed-in reviewer (scholar or super admin) can leave feedback, so the key points at profiles.
alter table public.review_feedback drop constraint review_feedback_reviewer_id_fkey;
alter table public.review_feedback add constraint review_feedback_reviewer_id_fkey foreign key (reviewer_id) references public.profiles (id);
alter table public.review_feedback drop constraint review_feedback_verdict_check;
alter table public.review_feedback add constraint review_feedback_verdict_check check (verdict in (
  'correct', 'false_positive', 'wrong_claim', 'missed_context',
  'wrong_stance', 'wrong_safety', 'should_have_replied', 'should_not_have_replied'));

-- ---------------------------------------------------------------------------------------------
-- platform_quota_usage: one row per platform and Pacific day (YouTube's quota resets at midnight PT)
-- ---------------------------------------------------------------------------------------------
create table public.platform_quota_usage (
  platform       public.platform not null,
  day            date not null,
  search_calls   integer not null default 0 check (search_calls >= 0),
  search_units   integer not null default 0 check (search_units >= 0),
  read_calls     integer not null default 0 check (read_calls >= 0),
  read_units     integer not null default 0 check (read_units >= 0),
  -- The caps in force when the row was last written, so the dashboard shows the real limits.
  search_cap     integer check (search_cap is null or search_cap >= 0),
  read_unit_cap  integer check (read_unit_cap is null or read_unit_cap >= 0),
  updated_at     timestamptz not null default now(),
  primary key (platform, day)
);
alter table public.platform_quota_usage enable row level security;
create policy quota_scholar_read on public.platform_quota_usage for select to authenticated using (public.is_scholar());

create function public.quota_usage_today(p_platform public.platform) returns setof public.platform_quota_usage
language sql stable security definer set search_path = '' as $$
  select q.* from public.platform_quota_usage q
   where q.platform = p_platform and q.day = (now() at time zone 'America/Los_Angeles')::date
$$;

create function public.record_quota_usage(
  p_platform     public.platform,
  p_search_calls integer,
  p_search_units integer,
  p_read_calls   integer,
  p_read_units   integer,
  p_search_cap   integer,
  p_read_cap     integer
) returns void
language sql security definer set search_path = '' as $$
  insert into public.platform_quota_usage as q
    (platform, day, search_calls, search_units, read_calls, read_units, search_cap, read_unit_cap)
  values
    (p_platform, (now() at time zone 'America/Los_Angeles')::date,
     greatest(p_search_calls, 0), greatest(p_search_units, 0), greatest(p_read_calls, 0), greatest(p_read_units, 0), p_search_cap, p_read_cap)
  on conflict (platform, day) do update set
    search_calls  = q.search_calls + excluded.search_calls,
    search_units  = q.search_units + excluded.search_units,
    read_calls    = q.read_calls + excluded.read_calls,
    read_units    = q.read_units + excluded.read_units,
    search_cap    = excluded.search_cap,
    read_unit_cap = excluded.read_unit_cap,
    updated_at    = now()
$$;

-- ---------------------------------------------------------------------------------------------
-- Outbox functions
-- ---------------------------------------------------------------------------------------------
-- Replaces the Part 1 signature: adds shadow mode and the platform reply target.
drop function public.enqueue_response(text, uuid, uuid, uuid, text, public.platform, text, smallint);
create function public.enqueue_response(
  p_key              text,
  p_item             uuid,
  p_classification   uuid,
  p_claim            uuid,
  p_expected_hash    text,
  p_platform         public.platform,
  p_text             text,
  p_template_version smallint default 1,
  p_shadow           boolean default false,
  p_reply_target     text default null,
  p_post_created_at  timestamptz default null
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
    (idempotency_key, scanned_item_id, classification_id, claim_id, claim_content_hash, platform, reply_text,
     template_version, status, reply_target, post_created_at)
  values
    (p_key, p_item, p_classification, p_claim, p_expected_hash, p_platform, p_text,
     p_template_version, case when p_shadow then 'shadow' else 'queued' end, p_reply_target, p_post_created_at)
  on conflict (idempotency_key) do nothing
  returning id into v_id;
  return v_id;
end
$$;

-- Marks queued rows whose verdict changed or was withdrawn, so they are never sent.
create or replace function public.mark_stale_outbox() returns integer
language sql security definer set search_path = '' as $$
  with u as (
    update public.response_outbox o set status = 'skipped_stale', last_error = 'verdict changed or withdrawn'
     where o.status = 'queued' and not public.outbox_is_current(o.id)
    returning 1
  )
  select count(*)::integer from u
$$;

-- Takes up to p_limit due rows for sending. Rows move to 'sending' in the same statement, and
-- concurrent workers skip rows another worker holds, so a response is never claimed twice.
create function public.claim_outbox(p_limit integer default 10) returns setof public.response_outbox
language sql security definer set search_path = '' as $$
  update public.response_outbox o set status = 'sending'
   where o.id in (
     select r.id from public.response_outbox r
      where r.status = 'queued' and r.send_after <= now() and r.attempts < 10
      order by r.send_after
      limit greatest(1, least(p_limit, 50))
      for update skip locked)
  returning o.*
$$;

revoke all on function public.enqueue_response(text, uuid, uuid, uuid, text, public.platform, text, smallint, boolean, text, timestamptz) from public, anon, authenticated;
revoke all on function public.claim_outbox(integer) from public, anon, authenticated;
revoke all on function public.quota_usage_today(public.platform) from public, anon, authenticated;
revoke all on function public.record_quota_usage(public.platform, integer, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.enqueue_response(text, uuid, uuid, uuid, text, public.platform, text, smallint, boolean, text, timestamptz) to service_role;
grant execute on function public.claim_outbox(integer) to service_role;
grant execute on function public.quota_usage_today(public.platform) to service_role;
grant execute on function public.record_quota_usage(public.platform, integer, integer, integer, integer, integer, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- scanner_intelligence_summary: aggregates for /admin/scanner-intelligence
-- SECURITY INVOKER: row-level security still applies, and non-reviewers are refused outright.
-- ---------------------------------------------------------------------------------------------
create function public.scanner_intelligence_summary(p_days integer default 7) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 90)));
begin
  if not public.is_scholar() then
    raise exception 'reviewers only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'since', v_since,
    'stances', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.stance, 'count', s.n) order by s.n desc)
        from (select stance, count(*) as n from public.classification_results where created_at >= v_since group by stance) s), '[]'::jsonb),
    'safety', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.safety_category, 'count', s.n) order by s.n desc)
        from (select safety_category, count(*) as n from public.classification_results
               where created_at >= v_since and safety_category <> 'NONE' group by safety_category) s), '[]'::jsonb),
    'decisions', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.decision, 'count', s.n) order by s.n desc)
        from (select decision, count(*) as n from public.classification_results where created_at >= v_since group by decision) s), '[]'::jsonb),
    'reasons', coalesce((
      select jsonb_agg(jsonb_build_object('decision', s.decision, 'reason', s.decision_reason, 'count', s.n) order by s.n desc)
        from (select decision, decision_reason, count(*) as n from public.classification_results
               where created_at >= v_since and decision in ('SKIP', 'SKIP_PUBLIC_REPLY', 'SCHOLAR_ALERT', 'SCHOLAR_REVIEW')
               group by decision, decision_reason order by n desc limit 80) s), '[]'::jsonb),
    'families', coalesce((
      select jsonb_agg(jsonb_build_object(
               'family', f.query_family, 'classified', f.classified, 'assertions', f.assertions,
               'queued', f.queued, 'escalated', f.escalated, 'safety', f.safety) order by f.query_family)
        from (
          select t.query_family,
                 count(c.id) as classified,
                 count(c.id) filter (where c.stance in ('ASSERTS_CLAIM', 'ENDORSES_CLAIM')) as assertions,
                 count(c.id) filter (where c.decision = 'QUEUE_APPROVED_RESPONSE') as queued,
                 count(c.id) filter (where c.decision in ('SCHOLAR_ALERT', 'SCHOLAR_REVIEW', 'QUESTION_QUEUE')) as escalated,
                 count(c.id) filter (where c.decision = 'SAFETY_REVIEW') as safety
            from public.classification_results c
            join public.scanned_events e on e.id = c.scanned_item_id
            join public.scan_targets t on t.id = e.target_id
           where c.created_at >= v_since
           group by t.query_family) f), '[]'::jsonb),
    'outbox', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.status, 'count', s.n) order by s.n desc)
        from (select status, count(*) as n from public.response_outbox where created_at >= v_since group by status) s), '[]'::jsonb),
    'last_run', (
      select jsonb_build_object('started_at', r.started_at, 'dry_run', r.dry_run, 'shadow_mode', r.shadow_mode, 'status', r.status)
        from public.worker_runs r order by r.started_at desc limit 1),
    'youtube_quota', (
      select to_jsonb(q) from public.platform_quota_usage q
       where q.platform = 'youtube' and q.day = (now() at time zone 'America/Los_Angeles')::date)
  );
end
$$;

revoke all on function public.scanner_intelligence_summary(integer) from public, anon;
grant execute on function public.scanner_intelligence_summary(integer) to authenticated, service_role;
