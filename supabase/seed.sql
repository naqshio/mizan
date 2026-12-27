-- Structural seed only (taxonomy and per-platform limits).
-- Zero-dummy-data rule: never insert claims, events, replies, alerts, scholars, runs or metrics here.
-- scripts/check-seed.mjs enforces this in CI.

insert into public.narrative_categories (slug, kind, label) values
  ('fabricated-hadith',         'misinformation', '{"en": "Fabricated hadith"}'),
  ('misquoted-verse',           'misinformation', '{"en": "Misquoted or truncated verse"}'),
  ('fake-scholar-quote',        'misinformation', '{"en": "Fake scholar quote"}'),
  ('out-of-context-history',    'misinformation', '{"en": "History out of context"}'),
  ('doctored-media',            'misinformation', '{"en": "Doctored image or video"}'),
  ('terrorism-conflation',      'islamophobia',   '{"en": "Conflating Islam with terrorism"}'),
  ('women-rights-distortion',   'islamophobia',   '{"en": "Distortion of women''s rights"}'),
  ('collective-blame',          'islamophobia',   '{"en": "Collective blame for individual acts"}'),
  ('forced-conversion-myth',    'islamophobia',   '{"en": "Forced conversion myth"}'),
  ('sharia-takeover-myth',      'islamophobia',   '{"en": "Sharia takeover myth"}'),
  ('dehumanizing-rhetoric',     'islamophobia',   '{"en": "Dehumanizing rhetoric"}')
on conflict (slug) do nothing;

insert into public.platform_limits (platform, replies_per_hour, paused, paused_reason) values
  ('youtube',   6, false, null),
  ('reddit',    6, false, null),
  ('bluesky',   6, false, null),
  -- Browser-automated platforms start paused until their terms are reviewed (see tasks.md assumptions).
  ('x',         6, true, 'awaiting terms review'),
  ('instagram', 6, true, 'awaiting terms review'),
  ('tiktok',    6, true, 'awaiting terms review')
on conflict (platform) do nothing;
