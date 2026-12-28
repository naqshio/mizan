-- Structural seed only (taxonomy, per-platform limits and scanner queries).
-- Zero-dummy-data rule: never insert claims, events, replies, alerts, scholars, runs or metrics here.
-- Religious content is published only by scholars. The starter claims and courses at the end of
-- this file are DRAFTS for scholar review: private by RLS, never auto-replied, never shown publicly
-- until a scholar corrects and publishes them in the Studio. scripts/check-seed.mjs enforces this.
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

-- ---------------------------------------------------------------------------------------------
-- Draft starter knowledge base (8 claims). Assigned to the first active scholar; inserted only
-- once a scholar exists (re-run after provisioning one). Idempotent on slug.
-- No primary_sources rows are seeded: those are public and need licensed text, so each draft's
-- review_notes lists the references for the scholar to attach from a licensed collection.
-- fingerprint is a placeholder that satisfies the column check; publishing recomputes it.
-- ---------------------------------------------------------------------------------------------
insert into public.verified_claims (
  slug, fingerprint, claim_text, claim_class, status, verdict, verdict_summary, common_ground,
  counter_narrative, individual_vs_religion, individual_act, viral_fragment, category_id,
  is_misconception, agreeing_schools, author_id, review_notes
)
select d.slug,
       encode(extensions.digest(lower(d.claim_text), 'sha256'), 'hex'),
       d.claim_text,
       d.claim_class::public.claim_class,
       'draft',
       d.verdict,
       jsonb_build_object('en', d.summary),
       case when d.common_ground is null then null else jsonb_build_object('en', d.common_ground) end,
       case when d.counter is null then null else jsonb_build_object('en', d.counter) end,
       case when d.ivr is null then null else jsonb_build_object('en', d.ivr) end,
       d.individual_act,
       d.viral_fragment,
       c.id,
       true,
       '{}'::public.school_of_thought[],
       a.id,
       d.notes
  from (values
    (
      'quran-9-5-kill-them-wherever-out-of-context',
      $d$The Quran orders Muslims to kill non-Muslims wherever they find them (Quran 9:5).$d$,
      'muttafiqa', 'out_of_context',
      $d$Quran 9:5 is quoted without the verses around it. The passage addresses specific tribes in seventh-century Arabia that had broken their treaties and fought the Muslims. The verse before it (9:4) exempts those who kept their treaties, and the verse after it (9:6) orders that anyone who asks for protection be granted it and escorted to a place of safety. It is not a general command concerning non-Muslims.$d$,
      null,
      $d$Every scripture and legal tradition contains passages about war, and each is read with its setting and conditions. Lifting one line out of a passage about a specific conflict and treaty breach, and presenting it as a rule for daily life, would mislead about any tradition.$d$,
      null, false,
      $d$kill the polytheists wherever you find them$d$,
      'misquoted-verse',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 9:1-6 (Arabic and a licensed translation). For the Missing Context view, paste 9:4-6 as the source passage and select the words quoted in the viral fragment. Consider classical tafsir on the historical setting from licensed collections. Tick the schools in agreement.$d$
    ),
    (
      'islam-spread-by-the-sword',
      $d$Islam was spread by the sword and people were forced to convert.$d$,
      'muttafiqa', 'distorted',
      $d$Forced conversion is prohibited in Islamic teaching. Quran 2:256 states that there is no compulsion in religion, and classical jurists treated a conversion made under coercion as invalid. Some of the largest Muslim populations today, such as those of Indonesia and Malaysia, embraced Islam largely through trade and preaching rather than conquest. Wars were fought in Islamic history, as in the history of every empire, but conquest and conversion were not the same thing: non-Muslim communities under Muslim rule often kept their faith for centuries.$d$,
      null,
      $d$How a faith spread is a historical question, best answered with historical evidence rather than slogans. The record shows communities that kept their own religion for generations under Muslim rule, and regions that became Muslim without any army arriving.$d$,
      null, false, null,
      'forced-conversion-myth',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 2:256 and 10:99. Confirm and cite the classical position on conversion under duress. Add historical sources on the spread of Islam in South-East Asia and on protected non-Muslim communities from licensed works.$d$
    ),
    (
      'quran-permits-killing-innocent-people',
      $d$The Quran permits killing innocent people.$d$,
      'muttafiqa', 'distorted',
      $d$Quran 5:32 states that whoever kills a soul, unless in retribution for murder or for spreading corruption in the land, it is as if they had killed all of humanity, and whoever saves one life, it is as if they had saved all of humanity. Islamic law treats the deliberate killing of non-combatants as a grave crime. Quran 2:190 forbids transgression even in a defensive war, and authentic hadith report that the Prophet forbade the killing of women and children in war.$d$,
      null,
      $d$A teaching that equates one murder with the murder of all humanity cannot be the basis for killing the innocent. People who commit such crimes violate the very sources they claim to follow.$d$,
      null, false, null,
      'terrorism-conflation',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 5:32 and 2:190-193. Attach the hadith forbidding the killing of women and children in war (reported by al-Bukhari and Muslim; confirm the numbers and wording from a licensed collection).$d$
    ),
    (
      'all-muslims-responsible-for-terror-attacks',
      $d$Every Muslim is responsible for terrorist attacks carried out by individual Muslims.$d$,
      'muttafiqa', 'distorted',
      $d$Islamic teaching holds each person responsible for their own actions: Quran 6:164 states that no bearer of burdens will bear the burden of another. A crime committed by an individual is that individual's responsibility. Muslim scholars and institutions have repeatedly condemned terrorist attacks as violations of Islamic law.$d$,
      null, null,
      $d$The act: a crime committed by specific people, who are responsible for it before the law and before God. The teaching: the Quran forbids taking innocent life (5:32) and holds every soul accountable only for its own deeds (6:164). Holding a whole faith community responsible for the acts of a few is reasoning that is rightly rejected when it is applied to any other religion or nation.$d$,
      true, null,
      'collective-blame',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 6:164 and 5:32. Optionally cite published statements by recognised scholarly bodies condemning terrorism, with dates and links.$d$
    ),
    (
      'taqiyya-muslims-may-lie-to-non-muslims',
      $d$Islam allows Muslims to lie to non-Muslims to advance their religion (taqiyya).$d$,
      'muttafiqa', 'distorted',
      $d$Truthfulness is a central obligation in Islam, and lying is condemned in the Quran and hadith. The term taqiyya refers to concealing one's faith when one's life is in danger from persecution, a narrow exception discussed mostly in Shia jurisprudence and grounded in Quran 16:106, which concerns a believer forced under duress to deny their faith. It is not a licence to deceive non-Muslims in everyday life or in matters of religion.$d$,
      null,
      $d$Protecting your life under persecution is not the same as a general permission to deceive. Most legal and ethical systems recognise a difference between what a person says under threat and what they say freely.$d$,
      null, false, null,
      'misquoted-verse',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 16:106 and 3:28 (the verse usually cited by the claim) and a hadith on truthfulness from a licensed collection. Ask a Ja'fari scholar to review the description of taqiyya in Shia jurisprudence before publishing.$d$
    ),
    (
      'islam-teaches-women-are-worth-less',
      $d$Islam teaches that women are worth less than men.$d$,
      'muttafiqa', 'distorted',
      $d$The Quran states that men and women were created from a single soul (4:1), that the most honoured before God are the most righteous regardless of sex, nation or tribe (49:13), and that believing men and women receive the same reward for their deeds (33:35). Some legal rulings differ between men and women, such as inheritance shares, and scholars explain these within a wider system of financial obligations. They are not a statement about human worth.$d$,
      null,
      $d$Equal worth and identical roles are different questions. Many legal systems assign different duties to different people without saying one person is worth less than another.$d$,
      null, false, null,
      'women-rights-distortion',
      $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 4:1, 49:13 and 33:35. Consider the hadith that the best of people are those best to their families (reported by al-Tirmidhi; confirm number and grading). Consider splitting specific rulings, such as inheritance, into their own claims.$d$
    ),
    (
      'all-scholars-agree-music-is-forbidden',
      $d$All Islamic scholars agree that all music is forbidden.$d$,
      'ikhtilafi', 'distorted',
      $d$There is no consensus that all music is forbidden. Many classical and contemporary scholars hold that musical instruments are prohibited, with exceptions such as the daff (hand drum) at weddings and celebrations, while other scholars, including some classical authorities, permit music whose words and setting are wholesome. This is a recognised difference of scholarly opinion.$d$,
      $d$Scholars agree that lyrics which are obscene or promote sin are impermissible, and that the difference concerns musical instruments and their context, not wholesome speech.$d$,
      null, null, false, null,
      null,
      $d$DRAFT FOR SCHOLAR REVIEW. Ikhtilaf: add at least two school perspectives, each with its own evidence (for example the narration in Sahih al-Bukhari about instruments and the scholarly discussion of its chain and meaning, and the narrations permitting the daff). Present every position neutrally and check the common-ground wording.$d$
    ),
    (
      'all-sunni-schools-require-the-niqab',
      $d$All four Sunni schools agree that covering the face (niqab) is obligatory.$d$,
      'ikhtilafi', 'distorted',
      $d$There is no consensus on this. Many Hanafi and Maliki scholars hold that the face and hands are not part of what must be covered, although covering them may be recommended or required in particular circumstances, while many Hanbali and some Shafi'i scholars hold that covering the face is obligatory. Scholars on each side cite the Quran (24:31 and 33:59) and hadith.$d$,
      $d$All schools agree that modest dress covering the body is obligatory for Muslim women. The difference concerns whether the face and hands must also be covered.$d$,
      null, null, false, null,
      'women-rights-distortion',
      $d$DRAFT FOR SCHOLAR REVIEW. Ikhtilaf: add the Hanafi, Maliki, Shafi'i and Hanbali positions with their evidence (Quran 24:31 and 33:59 and the relevant hadith), and confirm the summary's description of each school with scholars of those schools.$d$
    )
  ) as d(slug, claim_text, claim_class, verdict, summary, common_ground, counter, ivr, individual_act, viral_fragment, category_slug, notes)
  cross join lateral (
    select s.id from public.scholars s join public.profiles p on p.id = s.id
     where p.is_active and p.role = 'scholar' order by s.created_at limit 1
  ) a
  left join public.narrative_categories c on c.slug = d.category_slug
on conflict (slug) do nothing;

-- Draft micro-courses (2). Private until the assigned scholar publishes them in /scholar/courses.
insert into public.courses (slug, title, summary, author_id, status)
select d.slug, jsonb_build_object('en', d.title), jsonb_build_object('en', d.summary), a.id, 'draft'
  from (values
    ('reading-a-verse-in-context', $d$Reading a verse in context$d$,
     $d$How to read a quoted verse with the verses around it, its occasion of revelation and classical commentary before drawing a conclusion.$d$),
    ('checking-a-viral-quote', $d$Checking a viral quote before you share it$d$,
     $d$A short routine for checking quotes attributed to the Prophet, to scholars or to scripture before forwarding them.$d$)
  ) as d(slug, title, summary)
  cross join lateral (
    select s.id from public.scholars s join public.profiles p on p.id = s.id
     where p.is_active and p.role = 'scholar' order by s.created_at limit 1
  ) a
on conflict (slug) do nothing;

insert into public.lessons (course_id, position, title, body, quiz)
select c.id, d.position, jsonb_build_object('en', d.title), jsonb_build_object('en', d.body), d.quiz::jsonb
  from (values
    ('reading-a-verse-in-context', 0, $d$Find the full passage$d$,
     $d$A verse quoted on its own is a sentence taken from a page. Before deciding what it means, open the surah at that verse and read at least several verses before and after it.

Ask three questions as you read. Who is being addressed: believers, a particular tribe, the People of the Book, or humanity in general? Is the passage describing an event, giving a ruling, or telling a story? Does the text right after the quoted words add a condition, an exception or a limit?

Many misleading quotes are not invented. They are real words with the condition or exception removed.$d$,
     $d$[{"question":"A post quotes half a verse. What should you read first?","options":["The comments under the post","The verses before and after it","A summary by the person who shared it"],"answer":1,"explanation":"The surrounding verses often contain the condition or exception that the viral version leaves out."}]$d$),
    ('reading-a-verse-in-context', 1, $d$Ask when and why it was revealed$d$,
     $d$Scholars study the occasions of revelation (asbab al-nuzul): the events that a verse responded to. Some verses were revealed about a specific battle, treaty or dispute. Knowing the occasion helps you see whether a verse gives a general principle or addresses a particular situation.

Scholars discuss in detail how far a ruling revealed for a specific event applies beyond it. That question needs expertise, so treat the occasion of revelation as essential context rather than as a shortcut to your own ruling.$d$,
     $d$[{"question":"What do the occasions of revelation describe?","options":["The events a verse responded to","The order of the surahs","The number of verses in a surah"],"answer":0,"explanation":"Asbab al-nuzul are the circumstances in which a verse was revealed."}]$d$),
    ('reading-a-verse-in-context', 2, $d$Compare classical commentary$d$,
     $d$Classical commentaries (tafsir) record how scholars across centuries understood each verse, often citing earlier authorities and the Arabic language. Read more than one, and notice where they agree and where they differ.

Use editions and translations whose licence or public-domain status is known. When a question touches law or belief, ask a qualified scholar: reading commentary is a way to understand, not a replacement for scholarship.$d$,
     $d$[{"question":"Why read more than one commentary?","options":["To find the shortest one","To see where scholars agree and where they differ","Because each one covers a different surah"],"answer":1,"explanation":"Comparing commentaries shows the range of scholarly understanding."}]$d$),
    ('checking-a-viral-quote', 0, $d$Who said it, and where?$d$,
     $d$Quotes travel without their source. When a message attributes words to the Prophet, to a companion, to a scholar or to scripture, look for the reference: the surah and verse, or the hadith collection and number, or the book and page.

A quote with no reference is not necessarily false, but it is unverified. A reference you cannot find in the named source is a strong warning sign.$d$,
     $d$[{"question":"A forward quotes the Prophet but gives no reference. What is its status?","options":["Authentic, because it sounds wise","Unverified until the source is found","False"],"answer":1,"explanation":"Without a reference it cannot be checked yet. That makes it unverified, not automatically false."}]$d$),
    ('checking-a-viral-quote', 1, $d$Is the narration authentic?$d$,
     $d$Hadith scholars grade narrations by examining their chains of transmission and their texts. Common grades include sahih (sound), hasan (good), da'if (weak) and mawdu' (fabricated). A grade should come with the name of the scholar who gave it.

Sunni scholars regard the collections of al-Bukhari and Muslim as the most reliable. Other collections contain narrations of varying grades, so a reference to a collection is not on its own proof of authenticity.$d$,
     $d$[{"question":"What does a hadith grade tell you?","options":["How popular the narration is","How scholars assessed its chain and text","Which country it comes from"],"answer":1,"explanation":"Grades record scholarly assessment of the chain of narrators and the text."}]$d$),
    ('checking-a-viral-quote', 2, $d$Verify before you forward$d$,
     $d$The Quran instructs believers to verify news before acting on it (49:6). Before forwarding a quote, paste it into the MIZAN verifier. If a scholar has already reviewed it, you will see the verdict and its sources. If not, MIZAN sends it to scholars for review instead of guessing.

When you are unsure, do not forward. Silence costs nothing; a false quote can harm many people.$d$,
     $d$[{"question":"MIZAN has no verdict yet for a quote. What should you do?","options":["Forward it with a warning","Wait for scholar review and do not forward it","Rewrite it so it sounds better"],"answer":1,"explanation":"Unverified quotes go to scholar review. Not forwarding them avoids spreading something that may be false."}]$d$)
  ) as d(course_slug, position, title, body, quiz)
  join public.courses c on c.slug = d.course_slug and c.status = 'draft'
on conflict (course_id, position) do nothing;
