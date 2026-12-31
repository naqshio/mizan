-- pgTAP: shadow outbox rows, outbox claiming, YouTube quota ledger, page-token checkpoints,
-- review feedback verdicts and the intelligence summary.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(19);

-- Fixtures ---------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000003a1', 'live-admin@test.local'),
  ('00000000-0000-0000-0000-0000000003b1', 'live-scholar@test.local');
insert into public.profiles (id, role, full_name, email, must_change_password) values
  ('00000000-0000-0000-0000-0000000003a1', 'super_admin', 'Live Admin', 'live-admin@test.local', false),
  ('00000000-0000-0000-0000-0000000003b1', 'scholar', 'Live Scholar', 'live-scholar@test.local', false);
insert into public.scholars (id, display_name, title, specialization, school, institution, public_slug, created_by) values
  ('00000000-0000-0000-0000-0000000003b1', 'Live Scholar', 'Dr.', 'Tafsir', 'maliki', 'Test Institute', 'live-scholar', '00000000-0000-0000-0000-0000000003a1');
insert into public.narrative_categories (id, slug, kind, label) values
  ('00000000-0000-0000-0000-00000000b3b1', 'live-test-category', 'misinformation', '{"en":"Live test"}');
insert into public.scan_targets (id, platform, query, category_id, created_by, query_family) values
  ('00000000-0000-0000-0000-00000000a3a0', 'reddit', 'live test query', '00000000-0000-0000-0000-00000000b3b1',
   '00000000-0000-0000-0000-0000000003a1', 'direct_claim');
insert into public.sources (id, name, license) values ('00000000-0000-0000-0000-00000000c3c1', 'Live Corpus', 'test-only');
insert into public.primary_sources (id, kind, source_id, reference, work_title, text_original, created_by) values
  ('00000000-0000-0000-0000-00000000d3d1', 'history', '00000000-0000-0000-0000-00000000c3c1', 'Live Ref', 'Live Work', 'text',
   '00000000-0000-0000-0000-0000000003b1');
insert into public.verified_claims (id, slug, fingerprint, claim_text, claim_class, verdict, verdict_summary, author_id, status) values
  ('00000000-0000-0000-0000-00000000e3e1', 'live-claim', encode(digest('live-claim', 'sha256'), 'hex'), 'A live test claim',
   'muttafiqa', 'fabricated', '{"en":"summary"}', '00000000-0000-0000-0000-0000000003b1', 'draft');
insert into public.claim_citations (claim_id, source_id) values ('00000000-0000-0000-0000-00000000e3e1', '00000000-0000-0000-0000-00000000d3d1');
update public.verified_claims
   set status = 'published', approved_by = author_id, published_at = now(), auto_reply_enabled = true,
       content_hash = encode(digest('live-hash', 'sha256'), 'hex')
 where id = '00000000-0000-0000-0000-00000000e3e1';
insert into public.scanned_events (id, platform, kind, external_id, url, author_hash, fingerprint, target_id, category_id, outcome) values
  ('00000000-0000-0000-0000-00000000f3f1', 'reddit', 'comment', 't1_live', 'https://reddit.com/r/test/live',
   encode(digest('author', 'sha256'), 'hex'), encode(digest('event', 'sha256'), 'hex'),
   '00000000-0000-0000-0000-00000000a3a0', '00000000-0000-0000-0000-00000000b3b1', 'skipped');
insert into public.classification_results
  (id, scanned_item_id, stance, safety_category, extracted_claim, matched_claim_id, evidence_span, context_complete, classifier_version, decision, decision_reason)
values
  ('00000000-0000-0000-0000-00000000a3a1', '00000000-0000-0000-0000-00000000f3f1', 'ASSERTS_CLAIM', 'NONE', 'a claim',
   '00000000-0000-0000-0000-00000000e3e1', 'the span', true, 'stance-v1', 'QUEUE_APPROVED_RESPONSE', 'asserted claim matches a cleared verdict');
insert into public.discovery_sources (id, external_content_id, platform, content_type) values
  ('00000000-0000-0000-0000-00000000a3a2', 'vid-live', 'youtube', 'video');

-- 1-3. Shadow rows are stored but never claimable ------------------------------------------------------
set local role service_role;
select is(
  (select public.enqueue_response(repeat('1', 64), '00000000-0000-0000-0000-00000000f3f1', '00000000-0000-0000-0000-00000000a3a1',
    '00000000-0000-0000-0000-00000000e3e1', encode(digest('live-hash', 'sha256'), 'hex'), 'reddit', 'Shadow reply', 1::smallint,
    true, 't1_live', now())) is not null,
  true, 'a shadow response is recorded');
select is((select status from public.response_outbox where idempotency_key = repeat('1', 64)), 'shadow', 'it has status shadow');
select is((select count(*)::int from public.claim_outbox(10)), 0, 'claim_outbox never returns shadow rows');

-- 4-7. Live rows are claimed exactly once ------------------------------------------------------------
select is(
  (select public.enqueue_response(repeat('2', 64), '00000000-0000-0000-0000-00000000f3f1', '00000000-0000-0000-0000-00000000a3a1',
    '00000000-0000-0000-0000-00000000e3e1', encode(digest('live-hash', 'sha256'), 'hex'), 'reddit', 'Live reply', 1::smallint,
    false, 't1_live', now())) is not null,
  true, 'a live response is queued');
select is((select count(*)::int from public.claim_outbox(10)), 1, 'claim_outbox returns the queued row');
select is((select status from public.response_outbox where idempotency_key = repeat('2', 64)), 'sending', 'the claimed row is sending');
select is((select count(*)::int from public.claim_outbox(10)), 0, 'a second claim finds nothing');

-- 8-11. Quota ledger accumulates within a Pacific day ---------------------------------------------------
select lives_ok($$select public.record_quota_usage('youtube', 0, 0, 1, 3, 80, 4000)$$, 'a read is recorded');
select lives_ok($$select public.record_quota_usage('youtube', 1, 100, 1, 2, 80, 4000)$$, 'a search is recorded');
select is((select read_units from public.quota_usage_today('youtube')), 5, 'read units add up');
select is((select search_calls from public.quota_usage_today('youtube')), 1, 'search calls add up');
reset role;

-- 10. Signed-in users cannot drive the outbox -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003b1","role":"authenticated"}', true);
select throws_ok($$select * from public.claim_outbox(1)$$, '42501', null, 'a scholar cannot claim outbox rows');

-- 11-13. Intelligence summary for a reviewer --------------------------------------------------------------
select is((select jsonb_array_length(public.scanner_intelligence_summary(7)->'stances')), 1, 'the summary lists stances');
select is((select public.scanner_intelligence_summary(7)->'families'->0->>'family'), 'direct_claim', 'the summary groups by query family');
select is((select (public.scanner_intelligence_summary(7)->'youtube_quota'->>'read_units')::int), 5, 'the summary includes today''s YouTube quota');
reset role;

-- 14-15. Review feedback ----------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003a1","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.review_feedback (classification_id, reviewer_id, verdict)
    values ('00000000-0000-0000-0000-00000000a3a1', '00000000-0000-0000-0000-0000000003a1', 'false_positive')$$,
  'a super admin can leave feedback without a scholar record');
select throws_ok(
  $$insert into public.review_feedback (classification_id, reviewer_id, verdict)
    values ('00000000-0000-0000-0000-00000000a3a1', '00000000-0000-0000-0000-0000000003a1', 'made_up')$$,
  '23514', null, 'unknown feedback verdicts are refused');
reset role;

-- 16. Anonymous visitors are refused ------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select public.scanner_intelligence_summary(7)$$, '42501', null, 'anon cannot read the summary');
reset role;

-- 17. Page-token checkpoints are a JSON object -----------------------------------------------------------------
select throws_ok(
  $$update public.discovery_sources set page_tokens = '[]'::jsonb where id = '00000000-0000-0000-0000-00000000a3a2'$$,
  '23514', null, 'page_tokens must be a JSON object');

select * from finish();
rollback;
