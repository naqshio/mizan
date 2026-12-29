-- pgTAP: academy certificates are not readable by visitors or scholars.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(2);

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
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000001b1","role":"authenticated"}', true);
select is((select count(*)::int from public.course_completions), 0, 'scholars cannot list certificates');
reset role;

select * from finish();
rollback;
