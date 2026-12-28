-- 0014: scholar review notes on drafts, and publishing of existing drafts.
-- review_notes is visible only where the row is (drafts are scholar-only by RLS) and is never
-- rendered on public pages. publish_claim accepts p.draft_id and replaces that draft atomically.

alter table public.verified_claims add column review_notes text check (review_notes is null or char_length(review_notes) <= 8000);

comment on column public.verified_claims.review_notes is
  'Internal guidance for the reviewing scholar (sources to attach, checks to make). Never shown publicly.';

create or replace function public.publish_claim(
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

  -- Publishing a seeded or saved draft replaces it in the same transaction (slug is reused).
  if nullif(p ->> 'draft_id', '') is not null then
    delete from public.verified_claims c where c.id = (p ->> 'draft_id')::uuid and c.status = 'draft';
    if not found then
      raise exception 'draft not found or already published' using errcode = 'P0002';
    end if;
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
