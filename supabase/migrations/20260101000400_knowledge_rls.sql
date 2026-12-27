-- 0004: knowledge base RLS. Default deny; public sees published content only.

alter table public.sources              enable row level security;
alter table public.primary_sources      enable row level security;
alter table public.narrative_categories enable row level security;
alter table public.verified_claims      enable row level security;
alter table public.claim_citations      enable row level security;
alter table public.claim_perspectives   enable row level security;
alter table public.claim_embeddings     enable row level security;
alter table public.claim_translations   enable row level security;
alter table public.quote_attributions   enable row level security;
alter table public.timeline_events      enable row level security;

-- Helper: is a claim published? SECURITY DEFINER so child-table policies do not depend on the
-- caller's visibility of verified_claims.
create function public.is_claim_published(p_claim uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.verified_claims c where c.id = p_claim and c.status = 'published')
$$;
revoke all on function public.is_claim_published(uuid) from public;
grant execute on function public.is_claim_published(uuid) to anon, authenticated, service_role;

-- verified_claims ------------------------------------------------------------------------------
create policy claims_public_read on public.verified_claims for select to anon, authenticated
  using (status = 'published');
create policy claims_scholar_read on public.verified_claims for select to authenticated
  using (public.is_scholar());
-- No insert/update/delete policy for scholars: writes go through publish_claim()/approve_claim().
create policy claims_admin_write on public.verified_claims for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- children of claims ---------------------------------------------------------------------------
create policy citations_public_read on public.claim_citations for select to anon, authenticated
  using (public.is_claim_published(claim_id));
create policy citations_scholar_read on public.claim_citations for select to authenticated
  using (public.is_scholar());

create policy perspectives_public_read on public.claim_perspectives for select to anon, authenticated
  using (public.is_claim_published(claim_id));
create policy perspectives_scholar_read on public.claim_perspectives for select to authenticated
  using (public.is_scholar());

create policy translations_public_read on public.claim_translations for select to anon, authenticated
  using (public.is_claim_published(claim_id));
create policy translations_scholar_read on public.claim_translations for select to authenticated
  using (public.is_scholar());
-- Scholars review machine translations: they may only mark themselves as reviewer.
create policy translations_scholar_review on public.claim_translations for update to authenticated
  using (public.is_scholar())
  with check (public.is_scholar() and (reviewed_by is null or reviewed_by = (select auth.uid())));

create policy quotes_public_read on public.quote_attributions for select to anon, authenticated
  using (public.is_claim_published(claim_id));
create policy quotes_scholar_read on public.quote_attributions for select to authenticated
  using (public.is_scholar());

create policy timeline_public_read on public.timeline_events for select to anon, authenticated
  using (claim_id is null or public.is_claim_published(claim_id));
create policy timeline_scholar_insert on public.timeline_events for insert to authenticated
  with check (public.is_scholar() and created_by = (select auth.uid()));
create policy timeline_scholar_update on public.timeline_events for update to authenticated
  using (public.is_scholar() and created_by = (select auth.uid()))
  with check (public.is_scholar() and created_by = (select auth.uid()));

-- sources --------------------------------------------------------------------------------------
create policy sources_public_read on public.sources for select to anon, authenticated using (true);
create policy sources_scholar_insert on public.sources for insert to authenticated
  with check (public.is_scholar() and created_by = (select auth.uid()));

create policy primary_sources_public_read on public.primary_sources for select to anon, authenticated using (true);
create policy primary_sources_scholar_insert on public.primary_sources for insert to authenticated
  with check (public.is_scholar() and created_by = (select auth.uid()));
create policy primary_sources_scholar_update on public.primary_sources for update to authenticated
  using (public.is_scholar() and created_by = (select auth.uid()))
  with check (public.is_scholar() and created_by = (select auth.uid()));

create policy categories_public_read on public.narrative_categories for select to anon, authenticated using (true);

-- super admin ----------------------------------------------------------------------------------
create policy sources_admin_all on public.sources for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy primary_sources_admin_all on public.primary_sources for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy categories_admin_all on public.narrative_categories for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy citations_admin_all on public.claim_citations for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy perspectives_admin_all on public.claim_perspectives for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy translations_admin_all on public.claim_translations for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy quotes_admin_all on public.quote_attributions for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy timeline_admin_all on public.timeline_events for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- claim_embeddings: intentionally no policies. Reached only through match_claims() and the service role.
