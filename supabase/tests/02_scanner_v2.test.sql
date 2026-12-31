-- pgTAP: Scanner V2 tables are private, constraints hold, and the response outbox is idempotent
-- and version-checked.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(20);

-- Fixtures ---------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000002a1', 'v2-admin@test.local'),
  ('00000000-0000-0000-0000-0000000002b1', 'v2-scholar@test.local'),
  ('00000000-0000-0000-0000-0000000002b2', 'v2-other@test.local');
insert into public.profiles (id, role, full_name, email, must_change_password) values
  ('00000000-0000-0000-0000-0000000002a1', 'super_admin', 'V2 Admin', 'v2-admin@test.local', false),
  ('00000000-0000-0000-0000-0000000002b1', 'scholar', 'V2 Scholar', 'v2-scholar@test.local', false),
  ('00000000-0000-0000-0000-0000000002b2', 'scholar', 'V2 Other', 'v2-other@test.local', false);
insert into public.scholars (id, display_name, title, specialization, school, institution, public_slug, created_by) values
  ('00000000-0000-0000-0000-0000000002b1', 'V2 Scholar', 'Dr.', 'Tafsir', 'maliki', 'Test Institute', 'v2-scholar', '00000000-0000-0000-0000-0000000002a1'),
  ('00000000-0000-0000-0000-0000000002b2', 'V2 Other', 'Dr.', 'Hadith', 'shafii', 'Test Institute', 'v2-other', '00000000-0000-0000-0000-0000000002a1');
insert into public.narrative_categories (id, slug, kind, label) values
  ('00000000-0000-0000-0000-00000000b2b1', 'v2-test-category', 'misinformation', '{"en":"V2 test"}');
insert into public.sources (id, name, license) values ('00000000-0000-0000-0000-00000000c2c1', 'V2 Corpus', 'test-only');
insert into public.primary_sources (id, kind, source_id, reference, work_title, text_original, created_by) values
  ('00000000-0000-0000-0000-00000000d2d1', 'history', '00000000-0000-0000-0000-00000000c2c1', 'V2 Ref', 'V2 Work', 'text',
   '00000000-0000-0000-0000-0000000002b1');
insert into public.verified_claims (id, slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, author_id, status) values
  ('00000000-0000-0000-0000-00000000e2e1', 'v2-claim', encode(digest('v2-claim', 'sha256'), 'hex'), 'A v2 test claim',
   'muttafiqa', 'fabricated', '{"en":"summary"}', '00000000-0000-0000-0000-0000000002b1', 'draft');
insert into public.claim_citations (claim_id, source_id) values ('00000000-0000-0000-0000-00000000e2e1', '00000000-0000-0000-0000-00000000d2d1');
update public.verified_claims
   set status = 'published', approved_by = author_id, published_at = now(), auto_reply_enabled = true,
       content_hash = encode(digest('v2-hash', 'sha256'), 'hex')
 where id = '00000000-0000-0000-0000-00000000e2e1';
insert into public.scanned_events (id, platform, kind, external_id, url, author_hash, fingerprint, outcome) values
  ('00000000-0000-0000-0000-00000000f2f1', 'reddit', 'comment', 't1_v2', 'https://reddit.com/r/test/v2',
   encode(digest('author', 'sha256'), 'hex'), encode(digest('event', 'sha256'), 'hex'), 'skipped');
insert into public.classification_results
  (id, scanned_item_id, stance, safety_category, extracted_claim, matched_claim_id, evidence_span, context_complete, classifier_version, decision, decision_reason)
values
  ('00000000-0000-0000-0000-00000000a2a1', '00000000-0000-0000-0000-00000000f2f1', 'ASSERTS_CLAIM', 'NONE', 'a claim',
   '00000000-0000-0000-0000-00000000e2e1', 'the span', true, 'stance-v1', 'QUEUE_APPROVED_RESPONSE', 'verified and cleared');

-- 1-3. Constraints ---------------------------------------------------------------------------------
select throws_ok(
  $$insert into public.scan_targets (platform, query, category_id, created_by, query_family)
    values ('reddit', 'bad family', '00000000-0000-0000-0000-00000000b2b1', '00000000-0000-0000-0000-0000000002a1', 'debunk')$$,
  '23514', null, 'scan_targets rejects unknown query families');
select throws_ok(
  $$insert into public.claim_patterns (claim_id, language, pattern_text, pattern_type, reviewed_by)
    values ('00000000-0000-0000-0000-00000000e2e1', 'en', '(a+)+$', 'verse_ref', '00000000-0000-0000-0000-0000000002b1')$$,
  '23514', null, 'verse_ref patterns must look like 9:5');
select throws_ok(
  $$insert into public.classification_results (scanned_item_id, stance, safety_category, context_complete, classifier_version, decision, decision_reason)
    values ('00000000-0000-0000-0000-00000000f2f1', 'ASSERTS_CLAIM', 'NONE', true, 'stance-v2', 'SCHOLAR_ALERT', 'no evidence span given')$$,
  '23514', null, 'an asserting stance needs an evidence span');

-- 4-6. Anonymous visitors see nothing ------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.classification_results), 0, 'anon cannot read classification_results');
select is((select count(*)::int from public.response_outbox), 0, 'anon cannot read response_outbox');
select throws_ok($$select public.outbox_is_current('00000000-0000-0000-0000-000000000000')$$, '42501', null, 'anon cannot call outbox_is_current');
reset role;

-- Service role: enqueue ---------------------------------------------------------------------------------
set local role service_role;
select is(
  (select public.enqueue_response(
    repeat('a', 64), '00000000-0000-0000-0000-00000000f2f1', '00000000-0000-0000-0000-00000000a2a1',
    '00000000-0000-0000-0000-00000000e2e1', encode(digest('v2-hash', 'sha256'), 'hex'), 'reddit', 'Reply text', 1::smallint)) is not null,
  true, 'enqueue_response queues a response for a current verdict');
select is(
  (select public.enqueue_response(
    repeat('a', 64), '00000000-0000-0000-0000-00000000f2f1', '00000000-0000-0000-0000-00000000a2a1',
    '00000000-0000-0000-0000-00000000e2e1', encode(digest('v2-hash', 'sha256'), 'hex'), 'reddit', 'Reply text', 1::smallint)),
  null, 'the same idempotency key does not queue a second response');
select throws_ok(
  $$select public.enqueue_response(repeat('b', 64), '00000000-0000-0000-0000-00000000f2f1', null,
      '00000000-0000-0000-0000-00000000e2e1', encode(digest('an-old-hash', 'sha256'), 'hex'), 'reddit', 'Reply text', 1::smallint)$$,
  'P0001', 'claim version changed since classification', 'a stale claim version is refused');
select is((select count(*)::int from public.response_outbox), 1, 'only one outbox row exists');
select is((select public.outbox_is_current((select id from public.response_outbox limit 1))), true, 'a queued response is current');
reset role;

-- A changed verdict makes the queued response stale and unsendable -----------------------------------
update public.verified_claims set content_hash = encode(digest('v2-hash-changed', 'sha256'), 'hex') where id = '00000000-0000-0000-0000-00000000e2e1';
set local role service_role;
select is((select public.outbox_is_current((select id from public.response_outbox limit 1))), false, 'a changed verdict makes the response not current');
select is((select public.mark_stale_outbox()), 1, 'mark_stale_outbox flags the response');
reset role;
select is((select status from public.response_outbox limit 1), 'skipped_stale', 'the response is skipped as stale');

-- Withdrawing auto-reply is refused for new responses -------------------------------------------------
update public.verified_claims set auto_reply_enabled = false where id = '00000000-0000-0000-0000-00000000e2e1';
set local role service_role;
select throws_ok(
  $$select public.enqueue_response(repeat('c', 64), '00000000-0000-0000-0000-00000000f2f1', null,
      '00000000-0000-0000-0000-00000000e2e1', encode(digest('v2-hash-changed', 'sha256'), 'hex'), 'reddit', 'Reply text', 1::smallint)$$,
  'P0001', 'claim is not published and cleared for auto-reply', 'a verdict not cleared for auto-reply cannot be queued');
reset role;

-- Scholars -----------------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002b1","role":"authenticated"}', true);
select is((select count(*)::int from public.classification_results), 1, 'a scholar can read classification results');
select throws_ok(
  $$insert into public.response_outbox (idempotency_key, scanned_item_id, claim_id, claim_content_hash, platform, reply_text)
    values (repeat('d', 64), '00000000-0000-0000-0000-00000000f2f1', '00000000-0000-0000-0000-00000000e2e1', repeat('e', 64), 'reddit', 'x')$$,
  '42501', null, 'a scholar cannot write the outbox directly');
select lives_ok(
  $$insert into public.review_feedback (classification_id, reviewer_id, verdict)
    values ('00000000-0000-0000-0000-00000000a2a1', '00000000-0000-0000-0000-0000000002b1', 'correct')$$,
  'a scholar can leave feedback as themselves');
select throws_ok(
  $$insert into public.review_feedback (classification_id, reviewer_id, verdict)
    values ('00000000-0000-0000-0000-00000000a2a1', '00000000-0000-0000-0000-0000000002b2', 'wrong_stance')$$,
  '42501', null, 'a scholar cannot leave feedback as someone else');
select lives_ok(
  $$insert into public.claim_patterns (claim_id, language, pattern_text, pattern_type, reviewed_by)
    values ('00000000-0000-0000-0000-00000000e2e1', 'ur-latn', 'islam talwar se phaila', 'phrase', '00000000-0000-0000-0000-0000000002b1')$$,
  'a scholar can add a reviewed claim pattern');
reset role;

select * from finish();
rollback;
