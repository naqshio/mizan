-- 0016: bulk draft import for scholars. Scholars cannot write verified_claims directly (RLS), so
-- this SECURITY DEFINER function inserts private drafts authored by the caller. Drafts are never
-- public and never auto-reply; publishing still goes through publish_claim.
create function public.create_claim_drafts(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := (select auth.uid());
  v_item     jsonb;
  v_id       uuid;
  v_inserted integer := 0;
  v_skipped  text[] := '{}';
begin
  if not public.is_scholar() or not exists (select 1 from public.scholars s where s.id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 50 then
    raise exception 'expected an array of at most 50 drafts' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p) loop
    v_id := null;
    insert into public.verified_claims (
      slug, fingerprint, claim_text, claim_class, status, verdict, verdict_summary, common_ground,
      counter_narrative, individual_vs_religion, individual_act, viral_fragment, category_id,
      is_misconception, author_id, review_notes
    ) values (
      v_item ->> 'slug',
      v_item ->> 'fingerprint',
      v_item ->> 'claim_text',
      (v_item ->> 'claim_class')::public.claim_class,
      'draft',
      v_item ->> 'verdict',
      v_item -> 'verdict_summary',
      nullif(v_item -> 'common_ground', 'null'::jsonb),
      nullif(v_item -> 'counter_narrative', 'null'::jsonb),
      nullif(v_item -> 'individual_vs_religion', 'null'::jsonb),
      coalesce((v_item ->> 'individual_act')::boolean, false),
      v_item ->> 'viral_fragment',
      (select c.id from public.narrative_categories c where c.slug = v_item ->> 'category_slug'),
      coalesce((v_item ->> 'is_misconception')::boolean, true),
      v_uid,
      v_item ->> 'review_notes'
    )
    on conflict (slug) do nothing
    returning id into v_id;

    if v_id is null then
      v_skipped := v_skipped || (v_item ->> 'slug');
    else
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  insert into public.audit_log (actor_id, action, entity, meta)
  values (v_uid, 'import_claim_drafts', 'verified_claims', jsonb_build_object('inserted', v_inserted, 'skipped', to_jsonb(v_skipped)));

  return jsonb_build_object('inserted', v_inserted, 'skipped', to_jsonb(v_skipped));
end
$$;
revoke all on function public.create_claim_drafts(jsonb) from public, anon;
grant execute on function public.create_claim_drafts(jsonb) to authenticated;
