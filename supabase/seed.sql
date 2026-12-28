-- Structural seed only (taxonomy, per-platform limits and scanner queries).
-- Zero-dummy-data rule: never insert claims, events, replies, alerts, scholars, runs or metrics here.
-- Religious content (sources, verdicts, courses) is entered by scholars in the app, never seeded.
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
  ('dehumanizing-rhetoric',     'islamophobia',   '{"en": "Dehumanizing rhetoric"}'),
  -- Ethnic hate aimed at Pakistanis usually travels with anti-Muslim framing; tracked under the same pulse.
  ('anti-pakistani-hate',       'islamophobia',   '{"en": "Anti-Pakistani stereotyping and hate"}')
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

-- Scanner queries. Owned by the Super Admin, so they are added only once the Super Admin exists
-- (re-run this file after `pnpm bootstrap:admin`). Idempotent on (platform, query).
-- X, Instagram and TikTok targets stay inert while those platforms are paused above.
insert into public.scan_targets (platform, query, is_hashtag, category_id, max_items_per_run, created_by)
select t.platform::public.platform, t.query, t.is_hashtag, c.id, t.max_items, a.id
  from (values
    -- Out-of-context Quran claims
    ('youtube', 'quran kill them wherever you find them',  false, 'misquoted-verse',         15),
    ('reddit',  'quran 9:5 kill the infidels',             false, 'misquoted-verse',         20),
    ('bluesky', 'quran says kill unbelievers',             false, 'misquoted-verse',         25),
    ('x',       'quran 9:5 violence',                      false, 'misquoted-verse',         20),
    ('youtube', 'islam spread by the sword',               false, 'forced-conversion-myth',  15),
    ('reddit',  'islam forced conversion sword',           false, 'forced-conversion-myth',  20),
    ('tiktok',  'islam spread by the sword',               false, 'forced-conversion-myth',  10),
    ('bluesky', 'taqiyya lying muslims',                   false, 'fake-scholar-quote',      25),
    -- Anti-Muslim tropes
    ('youtube', 'islam religion of terror',                false, 'terrorism-conflation',    15),
    ('reddit',  'muslims are terrorists',                  false, 'terrorism-conflation',    20),
    ('bluesky', 'muslims are terrorists',                  false, 'terrorism-conflation',    25),
    ('x',       'muslims are terrorists',                  false, 'terrorism-conflation',    20),
    ('instagram', 'banislam',                              true,  'dehumanizing-rhetoric',   10),
    ('tiktok',  'stopislam',                               true,  'dehumanizing-rhetoric',   10),
    ('reddit',  'sharia law taking over europe',           false, 'sharia-takeover-myth',    20),
    ('x',       'sharia takeover',                         false, 'sharia-takeover-myth',    20),
    ('youtube', 'islam oppresses women quran',             false, 'women-rights-distortion', 15),
    ('instagram', 'islamoppresseswomen',                   true,  'women-rights-distortion', 10),
    -- Anti-Pakistani stereotyping and hate
    ('youtube', 'pakistanis are terrorists',               false, 'anti-pakistani-hate',     15),
    ('reddit',  'pakistani grooming gangs muslims',        false, 'anti-pakistani-hate',     20),
    ('bluesky', 'pakistanis terrorists',                   false, 'anti-pakistani-hate',     25),
    ('x',       'pakistanis are terrorists',               false, 'anti-pakistani-hate',     20),
    ('tiktok',  'pakistani terrorist',                     false, 'anti-pakistani-hate',     10)
  ) as t(platform, query, is_hashtag, category_slug, max_items)
  join public.narrative_categories c on c.slug = t.category_slug
  cross join lateral (select p.id from public.profiles p where p.role = 'super_admin' and p.is_active order by p.created_at limit 1) a
on conflict (platform, query) do nothing;
