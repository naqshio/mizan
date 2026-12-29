-- pgTAP: academy certificates are private; scholars import drafts only through create_claim_drafts.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000001b1', 'academy-scholar@test.local');
insert into public.profiles (id, role, full_name, email, must_change_password) values
  ('00000000-0000-0000-0000-0000000001b1', 'scholar', 'Academy Scholar', 'academy-scholar@test.local', false);
insert into public.scholars (id, display_name, title, specialization, school, institution, public_slug, created_by) values
  ('00000000-0000-0000-0000-0000000001b1', 'Academy Scholar', 'Dr.', 'Tafsir', 'maliki', 'Test Institute', 'academy-scholar',
   '00000000-0000-0000-0000-0000000001b1');
insert into public.courses (id, slug, title, summary, author_id, status, published_at, level) values
  ('00000000-0000-0000-0000-00000000c0c1', 'academy-test-course', '{"en":"T"}', '{"en":"S"}',
   '00000000-0000-0000-0000-0000000001b1', 'published', now(), 'beginner');
insert into public.course_completions (certificate_code, course_id, learner_name, ip_hash) values
  ('MZN-AAAA-BBBB-CCCC', '00000000-0000-0000-0000-00000000c0c1', 'Learner', encode(digest('ip', 'sha256'), 'hex'));

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.course_completions), 0, 'visitors cannot list certificates');
select throws_ok($$select public.create_claim_drafts('[]'::jsonb)$$, '42501', null, 'visitors cannot import drafts');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000001b1","role":"authenticated"}', true);
select is((select count(*)::int from public.course_completions), 0, 'scholars cannot list certificates');
select is(
  (public.create_claim_drafts(jsonb_build_array(jsonb_build_object(
    'slug', 'imported-draft-test', 'fingerprint', encode(digest('imported', 'sha256'), 'hex'),
    'claim_text', 'An imported draft claim', 'claim_class', 'muttafiqa', 'verdict', 'distorted',
    'verdict_summary', jsonb_build_object('en', 'Summary text'))))) ->> 'inserted',
  '1', 'a scholar can import a draft');
select is(
  (select status::text from public.verified_claims where slug = 'imported-draft-test'),
  'draft', 'imported claims are drafts');
select is(
  (public.create_claim_drafts(jsonb_build_array(jsonb_build_object(
    'slug', 'imported-draft-test', 'fingerprint', encode(digest('imported', 'sha256'), 'hex'),
    'claim_text', 'An imported draft claim', 'claim_class', 'muttafiqa', 'verdict', 'distorted',
    'verdict_summary', jsonb_build_object('en', 'Summary text'))))) -> 'skipped' ->> 0,
  'imported-draft-test', 'duplicate slugs are skipped');
reset role;

select * from finish();
rollback;
