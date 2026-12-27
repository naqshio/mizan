-- pgTAP: RLS matrix, constraints and RPC behaviour. Run with `supabase test db`.
-- Rows created here are test fixtures inside a rolled-back transaction; nothing persists.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(21);

-- Fixtures (as the migration owner, which bypasses RLS) ------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'scholar-a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'scholar-b@test.local');

insert into public.profiles (id, role, full_name, email, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'super_admin', 'Test Admin', 'admin@test.local', false),
  ('00000000-0000-0000-0000-0000000000b1', 'scholar', 'Scholar A', 'scholar-a@test.local', false),
  ('00000000-0000-0000-0000-0000000000b2', 'scholar', 'Scholar B', 'scholar-b@test.local', false);

insert into public.scholars (id, display_name, title, specialization, school, institution, public_slug, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', 'Scholar A', 'Dr.', 'Hadith sciences', 'hanafi_deobandi', 'Test Institute', 'scholar-a',
   '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', 'Scholar B', 'Dr.', 'Usul al-Fiqh', 'shafii', 'Test Institute', 'scholar-b',
   '00000000-0000-0000-0000-0000000000a1');

insert into public.sources (id, name, license) values
  ('00000000-0000-0000-0000-00000000c001', 'Test Corpus', 'test-only');
insert into public.primary_sources (id, kind, source_id, reference, work_title, text_original, created_by) values
  ('00000000-0000-0000-0000-00000000d001', 'history', '00000000-0000-0000-0000-00000000c001', 'Ref 1', 'Work 1',
   'original text', '00000000-0000-0000-0000-0000000000b1');

insert into public.verified_claims (id, slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, author_id, status)
values
  ('00000000-0000-0000-0000-00000000e001', 'published-claim', encode(digest('published', 'sha256'), 'hex'),
   'A published test claim', 'muttafiqa', 'fabricated', '{"en":"summary"}', '00000000-0000-0000-0000-0000000000b1', 'draft'),
  ('00000000-0000-0000-0000-00000000e002', 'draft-claim', encode(digest('draft', 'sha256'), 'hex'),
   'A draft test claim', 'muttafiqa', 'fabricated', '{"en":"summary"}', '00000000-0000-0000-0000-0000000000b1', 'draft');
insert into public.claim_citations (claim_id, source_id) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000d001');
update public.verified_claims
   set status = 'published', approved_by = author_id, published_at = now(), content_hash = encode(digest('c', 'sha256'), 'hex')
 where id = '00000000-0000-0000-0000-00000000e001';

insert into public.scanned_events (id, platform, kind, external_id, url, author_hash, fingerprint, outcome) values
  ('00000000-0000-0000-0000-00000000f001', 'reddit', 'comment', 't1_test', 'https://reddit.com/r/test/1',
   encode(digest('author', 'sha256'), 'hex'), encode(digest('event', 'sha256'), 'hex'), 'alerted');

-- 1. RLS enabled everywhere -----------------------------------------------------------------------
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every public table has RLS enabled');

-- 2-4. Validation trigger -------------------------------------------------------------------------
select throws_ok(
  $$update public.verified_claims set status = 'published', approved_by = author_id, published_at = now(),
      content_hash = encode(digest('d', 'sha256'), 'hex') where id = '00000000-0000-0000-0000-00000000e002'$$,
  '23514', null, 'a claim without citations cannot be published');

select lives_ok(
  $$insert into public.audit_log (action, entity) values ('test', 'test')$$,
  'audit_log accepts inserts');

select throws_ok(
  $$update public.audit_log set action = 'tamper'$$,
  '42501', null, 'audit_log rejects updates');

-- 5-11. Anonymous visitor ----------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*)::int from public.verified_claims), 1, 'anon sees only published claims');
select is((select count(*)::int from public.scanned_events), 0, 'anon cannot read scanned_events');
select is((select count(*)::int from public.profiles), 0, 'anon cannot read profiles');
select is((select count(*)::int from public.project_inquiries), 0, 'anon cannot read project_inquiries');
select is((select count(*)::int from public.scholars), 2, 'anon can read active scholar credentials');
select lives_ok($$select public.analytics_overview()$$, 'anon can read aggregate analytics');
select throws_ok(
  $$select public.upsert_scholar_alert(encode(digest('x', 'sha256'), 'hex'), 'x', null, null, 'verifier', null, null, null, null)$$,
  '42501', null, 'anon cannot create alerts directly');

reset role;

-- 12-18. Scholar A -----------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select is((select count(*)::int from public.verified_claims), 2, 'scholar sees drafts for review');
select is((select count(*)::int from public.claim_embeddings), 0, 'embeddings are not directly readable');

select throws_ok(
  $$update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'a scholar cannot escalate their own role');

select throws_ok(
  $$insert into public.verified_claims (slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, author_id)
    values ('direct-insert', encode(digest('direct', 'sha256'), 'hex'), 'Direct insert claim', 'muttafiqa', 'sound',
            '{"en":"x"}', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'a scholar cannot insert claims directly');

select throws_ok(
  $$select public.publish_claim(null, jsonb_build_object(
      'slug', 'ikhtilafi-one', 'fingerprint', encode(digest('ikh1', 'sha256'), 'hex'),
      'claim_text', 'An ikhtilafi claim with one perspective', 'claim_class', 'ikhtilafi', 'verdict', 'sound',
      'verdict_summary', '{"en":"x"}'::jsonb, 'common_ground', '{"en":"y"}'::jsonb,
      'citations', '[{"source_id":"00000000-0000-0000-0000-00000000d001"}]'::jsonb,
      'perspectives', '[{"school":"shafii","position_text":{"en":"p"},"citation_ids":["00000000-0000-0000-0000-00000000d001"]}]'::jsonb),
    array_fill(0.01::real, array[768])::vector(768), 'test')$$,
  '23514', null, 'ikhtilafi claims need two perspectives');

select is(
  (public.publish_claim(null, jsonb_build_object(
      'slug', 'muttafiqa-ok', 'fingerprint', encode(digest('mut1', 'sha256'), 'hex'),
      'claim_text', 'A muttafiqa claim with one citation', 'claim_class', 'muttafiqa', 'verdict', 'fabricated',
      'verdict_summary', '{"en":"x"}'::jsonb,
      'citations', '[{"source_id":"00000000-0000-0000-0000-00000000d001"}]'::jsonb),
    array_fill(0.01::real, array[768])::vector(768), 'test')) ->> 'status',
  'published', 'publish_claim publishes a valid muttafiqa claim');

select is(
  (public.publish_claim(null, jsonb_build_object(
      'slug', 'sensitive-claim', 'fingerprint', encode(digest('sens1', 'sha256'), 'hex'),
      'claim_text', 'A high sensitivity claim', 'claim_class', 'muttafiqa', 'verdict', 'fabricated',
      'verdict_summary', '{"en":"x"}'::jsonb, 'high_sensitivity', true,
      'citations', '[{"source_id":"00000000-0000-0000-0000-00000000d001"}]'::jsonb),
    array_fill(0.02::real, array[768])::vector(768), 'test')) ->> 'status',
  'in_review', 'high sensitivity claims wait for a second scholar');

reset role;

-- 19. Second scholar approves ----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select lives_ok(
  $$select public.approve_claim((select id from public.verified_claims where slug = 'sensitive-claim'))$$,
  'a second scholar can approve a high sensitivity claim');
reset role;

-- 20-21. Alert dedupe (service path) -------------------------------------------------------------
select public.upsert_scholar_alert(encode(digest('dup', 'sha256'), 'hex'), 'dup text', null, 'reddit', 'scanner',
  '00000000-0000-0000-0000-00000000f001', null, null, null);
select public.upsert_scholar_alert(encode(digest('dup', 'sha256'), 'hex'), 'dup text', null, 'reddit', 'scanner',
  '00000000-0000-0000-0000-00000000f001', null, null, null);

select is((select count(*)::int from public.scholar_alerts where fingerprint = encode(digest('dup', 'sha256'), 'hex')),
  1, 'duplicate alerts collapse into one open alert');
select is((select occurrence_count from public.scholar_alerts where fingerprint = encode(digest('dup', 'sha256'), 'hex')),
  2, 'duplicate alerts increment occurrence_count');

select * from finish();
rollback;
