-- 0007: RPCs for matching, alert workflow, atomic publishing, analytics and retention.
-- All SECURITY DEFINER functions pin search_path = '' and schema-qualify every object.
-- Supabase grants EXECUTE on new public functions to anon/authenticated by default, so every
-- privileged function explicitly revokes it.

-- Matching ---------------------------------------------------------------------------------------
create function public.match_claims(q extensions.vector(768), k integer default 5, min_sim real default 0.75)
returns table (claim_id uuid, slug text, similarity real)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, (1 - (e.embedding operator(extensions.<=>) q))::real
    from public.claim_embeddings e
    join public.verified_claims c on c.id = e.claim_id and c.status = 'published'
   where (1 - (e.embedding operator(extensions.<=>) q)) >= greatest(min_sim, 0.5)
   order by e.embedding operator(extensions.<=>) q
   limit least(greatest(k, 1), 10)
$$;
revoke all on function public.match_claims(extensions.vector, integer, real) from public;
grant execute on function public.match_claims(extensions.vector, integer, real) to anon, authenticated, service_role;

create function public.match_ai_cache(q extensions.vector(768), p_task text, min_sim real default 0.95)
returns table (cache_key text, output jsonb, similarity real)
language sql stable security definer set search_path = '' as $$
  select a.cache_key, a.output, (1 - (a.embedding operator(extensions.<=>) q))::real
    from public.ai_cache a
   where a.task = p_task and a.embedding is not null
     and (1 - (a.embedding operator(extensions.<=>) q)) >= min_sim
   order by a.embedding operator(extensions.<=>) q
   limit 1
$$;
revoke all on function public.match_ai_cache(extensions.vector, text, real) from public, anon, authenticated;
grant execute on function public.match_ai_cache(extensions.vector, text, real) to service_role;

-- Alerts -----------------------------------------------------------------------------------------
-- Inserts an open alert or increments the existing open alert for the same fingerprint (R5.8).
create function public.upsert_scholar_alert(
  p_fingerprint text,
  p_sample      text,
  p_sample_url  text,
  p_platform    public.platform,
  p_origin      text,
  p_event       uuid,
  p_category    uuid,
  p_best        uuid,
  p_score       real
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.scholar_alerts
    (fingerprint, sample_text, sample_url, platform, origin, first_event_id, category_id, best_candidate_id, best_score)
  values
    (p_fingerprint, left(p_sample, 1000), p_sample_url, p_platform, p_origin, p_event, p_category, p_best, p_score)
  on conflict (fingerprint) where status in ('pending', 'claimed')
  do update set occurrence_count = public.scholar_alerts.occurrence_count + 1,
                last_seen_at     = now(),
                best_candidate_id = coalesce(excluded.best_candidate_id, public.scholar_alerts.best_candidate_id),
                best_score        = greatest(excluded.best_score, public.scholar_alerts.best_score)
  returning id into v_id;
  return v_id;
end
$$;
revoke all on function public.upsert_scholar_alert(text, text, text, public.platform, text, uuid, uuid, uuid, real)
  from public, anon, authenticated;
grant execute on function public.upsert_scholar_alert(text, text, text, public.platform, text, uuid, uuid, uuid, real)
  to service_role;

-- Soft lock for 30 minutes (R7.5). Re-claiming your own lock extends it.
create function public.claim_alert(p_alert uuid) returns public.scholar_alerts
language plpgsql security definer set search_path = '' as $$
declare
  r public.scholar_alerts;
  v_uid uuid := (select auth.uid());
begin
  if not public.is_scholar() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.scholar_alerts a
     set status = 'claimed', claimed_by = v_uid, claimed_until = now() + interval '30 minutes'
   where a.id = p_alert
     and (a.status = 'pending'
          or (a.status = 'claimed' and (a.claimed_until < now() or a.claimed_by = v_uid)))
  returning a.* into r;
  if r.id is null then
    raise exception 'alert is not available' using errcode = 'P0002';
  end if;
  return r;
end
$$;
revoke all on function public.claim_alert(uuid) from public, anon;
grant execute on function public.claim_alert(uuid) to authenticated;

create function public.release_alert(p_alert uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_scholar() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.scholar_alerts a
     set status = 'pending', claimed_by = null, claimed_until = null
   where a.id = p_alert and a.status = 'claimed'
     and (a.claimed_by = (select auth.uid()) or public.is_super_admin());
end
$$;
revoke all on function public.release_alert(uuid) from public, anon;
grant execute on function public.release_alert(uuid) to authenticated;

create function public.dismiss_alert(p_alert uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not public.is_scholar() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(coalesce(p_reason, '')) < 5 then
    raise exception 'a dismissal reason is required' using errcode = '22023';
  end if;
  update public.scholar_alerts a
     set status = 'dismissed', claimed_by = null, claimed_until = null, resolved_at = now()
   where a.id = p_alert and a.status in ('pending', 'claimed')
     and (a.status = 'pending' or a.claimed_by = v_uid or a.claimed_until < now());
  if not found then
    raise exception 'alert is not available' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, meta)
  values (v_uid, 'dismiss_alert', 'scholar_alerts', p_alert::text, jsonb_build_object('reason', left(p_reason, 500)));
end
$$;
revoke all on function public.dismiss_alert(uuid, text) from public, anon;
grant execute on function public.dismiss_alert(uuid, text) to authenticated;

-- Publishing (R7.4) ------------------------------------------------------------------------------
-- Creates the claim, citations, perspectives, quotes and embedding and closes the alert in one
-- transaction. High-sensitivity claims land in 'in_review' until a second scholar approves (R7.7).
create function public.publish_claim(
  p_alert     uuid,
  p           jsonb,
  p_embedding extensions.vector(768),
  p_model     text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := (select auth.uid());
  v_id     uuid;
  v_status public.claim_status;
  v_item   jsonb;
  v_hash   text;
  v_high   boolean := coalesce((p ->> 'high_sensitivity')::boolean, false);
begin
  if not public.is_scholar() or not exists (select 1 from public.scholars s where s.id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_alert is not null and not exists (
    select 1 from public.scholar_alerts a
     where a.id = p_alert and a.status = 'claimed' and a.claimed_by = v_uid and a.claimed_until > now()
  ) then
    raise exception 'alert is not held by the caller' using errcode = '42501';
  end if;

  insert into public.verified_claims (
    slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, common_ground,
    counter_narrative, individual_vs_religion, viral_fragment, source_passage, fragment_start, fragment_end,
    category_id, is_misconception, individual_act, high_sensitivity, agreeing_schools, author_id, status
  ) values (
    p ->> 'slug',
    p ->> 'fingerprint',
    p ->> 'claim_text',
    (p ->> 'claim_class')::public.claim_class,
    p ->> 'verdict',
    p -> 'verdict_summary',
    nullif(p -> 'common_ground', 'null'::jsonb),
    nullif(p -> 'counter_narrative', 'null'::jsonb),
    nullif(p -> 'individual_vs_religion', 'null'::jsonb),
    p ->> 'viral_fragment',
    p ->> 'source_passage',
    (p ->> 'fragment_start')::integer,
    (p ->> 'fragment_end')::integer,
    nullif(p ->> 'category_id', '')::uuid,
    coalesce((p ->> 'is_misconception')::boolean, false),
    coalesce((p ->> 'individual_act')::boolean, false),
    v_high,
    coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'agreeing_schools', '[]'::jsonb)))::public.school_of_thought[], '{}'),
    v_uid,
    'draft'
  ) returning id into v_id;

  for v_item in select value from jsonb_array_elements(coalesce(p -> 'citations', '[]'::jsonb)) loop
    insert into public.claim_citations (claim_id, source_id, position, note)
    values (v_id, (v_item ->> 'source_id')::uuid, coalesce((v_item ->> 'position')::smallint, 0), v_item ->> 'note');
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p -> 'perspectives', '[]'::jsonb)) loop
    insert into public.claim_perspectives (claim_id, school, position_text, citation_ids)
    values (v_id, (v_item ->> 'school')::public.school_of_thought, v_item -> 'position_text',
            array(select jsonb_array_elements_text(v_item -> 'citation_ids'))::uuid[]);
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p -> 'quotes', '[]'::jsonb)) loop
    insert into public.quote_attributions (claim_id, attributed_to, quote_text, fingerprint)
    values (v_id, v_item ->> 'attributed_to', v_item ->> 'quote_text', v_item ->> 'fingerprint');
  end loop;

  v_hash   := encode(extensions.digest(convert_to(p::text, 'UTF8'), 'sha256'), 'hex');
  v_status := case when v_high then 'in_review'::public.claim_status else 'published'::public.claim_status end;

  update public.verified_claims c
     set status             = v_status,
         content_hash       = v_hash,
         approved_by        = case when v_high then null else v_uid end,
         published_at       = case when v_high then null else now() end,
         auto_reply_enabled = case when v_high then false else coalesce((p ->> 'auto_reply_enabled')::boolean, false) end
   where c.id = v_id; -- validate_publish() enforces citation/perspective rules here

  insert into public.claim_embeddings (claim_id, embedding, model) values (v_id, p_embedding, p_model);

  if p_alert is not null then
    update public.scholar_alerts a
       set status = 'resolved', resolved_by = v_uid, resolved_claim_id = v_id, resolved_at = now(),
           claimed_until = null
     where a.id = p_alert;
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, meta)
  values (v_uid, 'publish_claim', 'verified_claims', v_id::text,
          jsonb_build_object('status', v_status, 'alert_id', p_alert));

  return jsonb_build_object('id', v_id, 'slug', p ->> 'slug', 'status', v_status);
end
$$;
revoke all on function public.publish_claim(uuid, jsonb, extensions.vector, text) from public, anon;
grant execute on function public.publish_claim(uuid, jsonb, extensions.vector, text) to authenticated;

-- Second-scholar approval for high-sensitivity claims.
create function public.approve_claim(p_claim uuid, p_auto_reply boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not public.is_scholar() or not exists (select 1 from public.scholars s where s.id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.verified_claims c
     set status = 'published', approved_by = v_uid, published_at = now(), auto_reply_enabled = p_auto_reply
   where c.id = p_claim and c.status = 'in_review' and c.author_id <> v_uid;
  if not found then
    raise exception 'claim is not awaiting your approval' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (v_uid, 'approve_claim', 'verified_claims', p_claim::text);
end
$$;
revoke all on function public.approve_claim(uuid, boolean) from public, anon;
grant execute on function public.approve_claim(uuid, boolean) to authenticated;

-- Public analytics (R3.3). Aggregates only; buckets below 5 are merged into 'other'. ----------------
create function public.analytics_overview(
  p_from timestamptz default now() - interval '30 days',
  p_to   timestamptz default now()
) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'scanned',  (select count(*) from public.scanned_events e where e.scanned_at >= p_from and e.scanned_at < p_to),
    'replied',  (select count(*) from public.auto_replies r
                  where r.status = 'posted' and r.posted_at >= p_from and r.posted_at < p_to),
    'resolved_alerts', (select count(*) from public.scholar_alerts a
                  where a.status = 'resolved' and a.resolved_at >= p_from and a.resolved_at < p_to),
    'pending_alerts',  (select count(*) from public.scholar_alerts a where a.status in ('pending', 'claimed')),
    'published_claims', (select count(*) from public.verified_claims c where c.status = 'published'),
    'citations', (select count(*) from public.claim_citations cc
                   join public.verified_claims c on c.id = cc.claim_id and c.status = 'published'),
    'scholars',  (select count(*) from public.scholars s
                   join public.profiles p on p.id = s.id and p.is_active)
  )
$$;

create function public.analytics_series(
  p_kind   public.narrative_kind,
  p_from   timestamptz,
  p_to     timestamptz,
  p_bucket text default 'day'
) returns table (bucket timestamptz, category_slug text, detected bigint, replied bigint, verified bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_unit text := case when p_bucket in ('hour', 'day', 'week') then p_bucket else 'day' end;
begin
  if p_to <= p_from or p_to - p_from > interval '366 days' then
    raise exception 'invalid range' using errcode = '22023';
  end if;
  return query
  with base as (
    select date_trunc(v_unit, e.scanned_at) as b,
           coalesce(nc.slug, 'uncategorized') as slug,
           count(*) as d,
           count(*) filter (where e.outcome = 'replied') as r,
           count(*) filter (where e.matched_claim_id is not null) as v
      from public.scanned_events e
      left join public.narrative_categories nc on nc.id = e.category_id
     where e.scanned_at >= p_from and e.scanned_at < p_to
       and (nc.kind = p_kind or (nc.id is null and p_kind = 'misinformation'))
     group by 1, 2
  )
  select base.b, case when base.d < 5 then 'other' else base.slug end,
         sum(base.d)::bigint, sum(base.r)::bigint, sum(base.v)::bigint
    from base
   group by 1, 2
   order by 1, 2;
end
$$;

create function public.analytics_platforms(p_kind public.narrative_kind, p_from timestamptz, p_to timestamptz)
returns table (platform public.platform, detected bigint, replied bigint, verified bigint)
language sql stable security definer set search_path = '' as $$
  select e.platform, count(*)::bigint,
         count(*) filter (where e.outcome = 'replied')::bigint,
         count(*) filter (where e.matched_claim_id is not null)::bigint
    from public.scanned_events e
    left join public.narrative_categories nc on nc.id = e.category_id
   where e.scanned_at >= p_from and e.scanned_at < p_to
     and (nc.kind = p_kind or (nc.id is null and p_kind = 'misinformation'))
   group by e.platform
  having count(*) >= 5
   order by 2 desc
$$;

-- 'ZZ' marks events without a public, platform-provided region signal (R3.6).
create function public.analytics_regions(p_from timestamptz, p_to timestamptz)
returns table (region_code text, detected bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce(e.region_code, 'ZZ'), count(*)::bigint
    from public.scanned_events e
   where e.scanned_at >= p_from and e.scanned_at < p_to
   group by 1
  having count(*) >= 5
   order by 2 desc
$$;

-- Trending spikes: last 24 h against the daily average of the 7 days before.
create function public.analytics_spikes(p_kind public.narrative_kind)
returns table (category_slug text, last_24h bigint, baseline_daily numeric, ratio numeric)
language sql stable security definer set search_path = '' as $$
  with w as (
    select coalesce(nc.slug, 'uncategorized') as slug,
           count(*) filter (where e.scanned_at >= now() - interval '24 hours') as recent,
           count(*) filter (where e.scanned_at < now() - interval '24 hours') / 7.0 as base
      from public.scanned_events e
      left join public.narrative_categories nc on nc.id = e.category_id
     where e.scanned_at >= now() - interval '8 days'
       and (nc.kind = p_kind or (nc.id is null and p_kind = 'misinformation'))
     group by 1
  )
  select w.slug, w.recent::bigint, round(w.base, 2),
         case when w.base = 0 then null else round(w.recent / w.base, 2) end
    from w
   where w.recent >= 5
   order by w.recent desc
   limit 10
$$;

create function public.engineering_telemetry() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'runs_30d',    (select count(*) from public.worker_runs r where r.started_at > now() - interval '30 days'),
    'success_30d', (select count(*) from public.worker_runs r
                     where r.status = 'success' and r.started_at > now() - interval '30 days'),
    'partial_30d', (select count(*) from public.worker_runs r
                     where r.status = 'partial' and r.started_at > now() - interval '30 days'),
    'failed_30d',  (select count(*) from public.worker_runs r
                     where r.status = 'failed' and r.started_at > now() - interval '30 days'),
    'last_run',    (select jsonb_build_object(
                             'started_at', r.started_at, 'finished_at', r.finished_at, 'status', r.status,
                             'dry_run', r.dry_run, 'stats', r.stats, 'error_count', jsonb_array_length(r.errors))
                      from public.worker_runs r order by r.started_at desc limit 1)
  )
$$;

grant execute on function public.analytics_overview(timestamptz, timestamptz) to anon, authenticated, service_role;
grant execute on function public.analytics_series(public.narrative_kind, timestamptz, timestamptz, text) to anon, authenticated, service_role;
grant execute on function public.analytics_platforms(public.narrative_kind, timestamptz, timestamptz) to anon, authenticated, service_role;
grant execute on function public.analytics_regions(timestamptz, timestamptz) to anon, authenticated, service_role;
grant execute on function public.analytics_spikes(public.narrative_kind) to anon, authenticated, service_role;
grant execute on function public.engineering_telemetry() to anon, authenticated, service_role;

-- Scholar dashboard (R7.2, R7.3) ------------------------------------------------------------------
create function public.scholar_dashboard(p_window text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_from timestamptz;
begin
  if not public.is_scholar() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_from := case p_window
    when '1h'  then now() - interval '1 hour'
    when '24h' then now() - interval '24 hours'
    when '7d'  then now() - interval '7 days'
    when '30d' then now() - interval '30 days'
    when 'all' then '-infinity'::timestamptz
  end;
  if v_from is null then
    raise exception 'invalid window' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'window', p_window,
    'scanned_total', (select count(*) from public.scanned_events e where e.scanned_at >= v_from),
    'scanned_by_kind', (select coalesce(jsonb_object_agg(k.kind, k.n), '{}'::jsonb)
                          from (select e.kind, count(*) as n from public.scanned_events e
                                 where e.scanned_at >= v_from group by e.kind) k),
    'scanned_by_platform', (select coalesce(jsonb_object_agg(k.platform, k.n), '{}'::jsonb)
                          from (select e.platform, count(*) as n from public.scanned_events e
                                 where e.scanned_at >= v_from group by e.platform) k),
    'auto_replies', (select count(*) from public.auto_replies r where r.status = 'posted' and r.posted_at >= v_from),
    'pending_alerts', (select count(*) from public.scholar_alerts a where a.status in ('pending', 'claimed')),
    'my_published', (select count(*) from public.verified_claims c
                      where c.author_id = v_uid and c.status = 'published' and c.published_at >= v_from),
    'my_resolved', (select count(*) from public.scholar_alerts a where a.resolved_by = v_uid and a.resolved_at >= v_from),
    'my_downstream_replies', (select count(*) from public.auto_replies r
                               join public.verified_claims c on c.id = r.claim_id
                              where c.author_id = v_uid and r.status = 'posted' and r.posted_at >= v_from),
    'awaiting_my_approval', (select count(*) from public.verified_claims c
                              where c.status = 'in_review' and c.author_id <> v_uid)
  );
end
$$;
revoke all on function public.scholar_dashboard(text) from public, anon;
grant execute on function public.scholar_dashboard(text) to authenticated;

-- Retention (R5.12) ------------------------------------------------------------------------------
create function public.purge_old_excerpts() returns integer
language sql security definer set search_path = '' as $$
  with u as (
    update public.scanned_events e set excerpt = null
     where e.excerpt is not null and e.scanned_at < now() - interval '90 days'
    returning 1
  )
  select count(*)::integer from u
$$;
revoke all on function public.purge_old_excerpts() from public, anon, authenticated;
grant execute on function public.purge_old_excerpts() to service_role;
