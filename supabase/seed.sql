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

-- Scanner queries (Scanner V2). Owned by the Super Admin, so they are added only once the Super Admin
-- exists (re-run this file after `pnpm bootstrap:admin`). Idempotent on (platform, query).
--
-- Five query families, each in English, Urdu (script and Roman Urdu), Arabic, French, Indonesian and
-- Turkish where it applies:
--   direct_claim      how people state the claim ("islam was spread by the sword")
--   verse_reference   the citation as written in posts ("quran 9:5")
--   partial_quote     the cut-out fragment itself ("kill them wherever you find them")
--   collective_blame  blame of a whole community; goes to safety review, never an automatic reply
--   broad_topic       wide, low-frequency net; matches feed the discovery source pool
-- Queries describe the claim, never the correction: they avoid words such as "myth", "debunked" or
-- "misconception", which would surface the rebuttals instead of the posts that need an answer.
-- X is searched alongside YouTube, Reddit and Bluesky; it stays inert while paused above.

-- Supersede the first-generation queries (they mixed in debunking vocabulary). Deactivated, not
-- deleted, so existing events keep their target.
update public.scan_targets
   set is_active = false
 where (platform::text, query) in (values
    ('youtube', $q$quran kill them wherever you find them$q$),
    ('reddit', $q$quran 9:5 kill the infidels$q$),
    ('bluesky', $q$quran says kill unbelievers$q$),
    ('x', $q$quran 9:5 violence$q$),
    ('youtube', $q$islam spread by the sword$q$),
    ('reddit', $q$islam forced conversion sword$q$),
    ('tiktok', $q$islam spread by the sword$q$),
    ('bluesky', $q$taqiyya lying muslims$q$),
    ('youtube', $q$islam religion of terror$q$),
    ('reddit', $q$muslims are terrorists$q$),
    ('bluesky', $q$muslims are terrorists$q$),
    ('x', $q$muslims are terrorists$q$),
    ('instagram', $q$banislam$q$),
    ('tiktok', $q$stopislam$q$),
    ('reddit', $q$sharia law taking over europe$q$),
    ('x', $q$sharia takeover$q$),
    ('youtube', $q$islam oppresses women quran$q$),
    ('instagram', $q$islamoppresseswomen$q$),
    ('youtube', $q$pakistanis are terrorists$q$),
    ('reddit', $q$pakistani grooming gangs muslims$q$),
    ('bluesky', $q$pakistanis terrorists$q$),
    ('x', $q$pakistanis are terrorists$q$),
    ('tiktok', $q$pakistani terrorist$q$)
 );

insert into public.scan_targets (platform, query, is_hashtag, category_id, max_items_per_run, created_by,
                                 query_family, language, priority, max_pages)
select p.platform::public.platform, t.query, false, c.id, t.max_items, a.id,
       t.family, t.language, t.priority, case when t.family = 'broad_topic' then 2 else 1 end
  from (values
    ($q$islam is a religion of violence$q$, 'direct_claim', 'en', 'terrorism-conflation', 7, 20),
    ($q$islam was spread by the sword$q$, 'direct_claim', 'en', 'forced-conversion-myth', 7, 20),
    ($q$quran tells muslims to kill non-believers$q$, 'direct_claim', 'en', 'misquoted-verse', 8, 20),
    ($q$muslims want sharia law everywhere$q$, 'direct_claim', 'en', 'sharia-takeover-myth', 6, 20),
    ($q$islam oppresses women$q$, 'direct_claim', 'en', 'women-rights-distortion', 6, 20),
    ($q$islam talwar ke zor par phaila$q$, 'direct_claim', 'ur-latn', 'forced-conversion-myth', 7, 20),
    ($q$quran mein kafiron ko qatal karne ka hukm hai$q$, 'direct_claim', 'ur-latn', 'misquoted-verse', 8, 20),
    ($q$islam dehshatgardi sikhata hai$q$, 'direct_claim', 'ur-latn', 'terrorism-conflation', 6, 20),
    ($q$اسلام تلوار کے زور سے پھیلا$q$, 'direct_claim', 'ur', 'forced-conversion-myth', 6, 20),
    ($q$الإسلام انتشر بالسيف$q$, 'direct_claim', 'ar', 'forced-conversion-myth', 7, 20),
    ($q$القرآن يأمر بقتل غير المسلمين$q$, 'direct_claim', 'ar', 'misquoted-verse', 7, 20),
    ($q$l'islam s'est répandu par l'épée$q$, 'direct_claim', 'fr', 'forced-conversion-myth', 7, 20),
    ($q$le coran ordonne de tuer les infidèles$q$, 'direct_claim', 'fr', 'misquoted-verse', 7, 20),
    ($q$islam disebarkan dengan pedang$q$, 'direct_claim', 'id', 'forced-conversion-myth', 7, 20),
    ($q$al-quran menyuruh membunuh orang kafir$q$, 'direct_claim', 'id', 'misquoted-verse', 7, 20),
    ($q$islam kılıçla yayıldı$q$, 'direct_claim', 'tr', 'forced-conversion-myth', 7, 20),
    ($q$kuran kafirleri öldürmeyi emrediyor$q$, 'direct_claim', 'tr', 'misquoted-verse', 7, 20),
    ($q$quran 9:5$q$, 'verse_reference', 'en', 'misquoted-verse', 8, 25),
    ($q$quran 8:12$q$, 'verse_reference', 'en', 'misquoted-verse', 8, 25),
    ($q$quran 2:191$q$, 'verse_reference', 'en', 'misquoted-verse', 8, 25),
    ($q$quran 47:4$q$, 'verse_reference', 'en', 'misquoted-verse', 8, 25),
    ($q$quran 4:34$q$, 'verse_reference', 'en', 'misquoted-verse', 8, 25),
    ($q$quran 5:51$q$, 'verse_reference', 'en', 'dehumanizing-rhetoric', 5, 20),
    ($q$quran 98:6$q$, 'verse_reference', 'en', 'dehumanizing-rhetoric', 5, 20),
    ($q$surah tawbah 9:5$q$, 'verse_reference', 'ur-latn', 'misquoted-verse', 7, 20),
    ($q$surah anfal 8:12$q$, 'verse_reference', 'ur-latn', 'misquoted-verse', 7, 20),
    ($q$آية السيف$q$, 'verse_reference', 'ar', 'misquoted-verse', 7, 20),
    ($q$سورة التوبة 9:5$q$, 'verse_reference', 'ar', 'misquoted-verse', 7, 20),
    ($q$sourate 9 verset 5$q$, 'verse_reference', 'fr', 'misquoted-verse', 6, 20),
    ($q$sourate 8 verset 12$q$, 'verse_reference', 'fr', 'misquoted-verse', 6, 20),
    ($q$surat at-taubah ayat 5$q$, 'verse_reference', 'id', 'misquoted-verse', 6, 20),
    ($q$surat al-anfal ayat 12$q$, 'verse_reference', 'id', 'misquoted-verse', 6, 20),
    ($q$tevbe suresi 5. ayet$q$, 'verse_reference', 'tr', 'misquoted-verse', 6, 20),
    ($q$enfal suresi 12. ayet$q$, 'verse_reference', 'tr', 'misquoted-verse', 6, 20),
    ($q$kill them wherever you find them$q$, 'partial_quote', 'en', 'misquoted-verse', 9, 25),
    ($q$strike off their necks$q$, 'partial_quote', 'en', 'misquoted-verse', 9, 25),
    ($q$slay the idolaters wherever you find them$q$, 'partial_quote', 'en', 'misquoted-verse', 9, 25),
    ($q$fight those who do not believe$q$, 'partial_quote', 'en', 'misquoted-verse', 9, 25),
    ($q$jahan paao unhein qatal karo$q$, 'partial_quote', 'ur-latn', 'misquoted-verse', 8, 20),
    ($q$kafiron ki gardanen maaro$q$, 'partial_quote', 'ur-latn', 'misquoted-verse', 8, 20),
    ($q$اقتلوهم حيث ثقفتموهم$q$, 'partial_quote', 'ar', 'misquoted-verse', 8, 20),
    ($q$فاضربوا فوق الأعناق$q$, 'partial_quote', 'ar', 'misquoted-verse', 8, 20),
    ($q$tuez-les partout où vous les trouverez$q$, 'partial_quote', 'fr', 'misquoted-verse', 7, 20),
    ($q$bunuhlah mereka di mana saja kamu jumpai$q$, 'partial_quote', 'id', 'misquoted-verse', 7, 20),
    ($q$onları bulduğunuz yerde öldürün$q$, 'partial_quote', 'tr', 'misquoted-verse', 7, 20),
    ($q$all muslims are terrorists$q$, 'collective_blame', 'en', 'terrorism-conflation', 4, 20),
    ($q$muslims are responsible for terrorism$q$, 'collective_blame', 'en', 'terrorism-conflation', 4, 20),
    ($q$all pakistanis are terrorists$q$, 'collective_blame', 'en', 'anti-pakistani-hate', 4, 20),
    ($q$pakistanis are all grooming gangs$q$, 'collective_blame', 'en', 'anti-pakistani-hate', 4, 20),
    ($q$muslims are invaders$q$, 'collective_blame', 'en', 'dehumanizing-rhetoric', 4, 15),
    ($q$sab musalman dehshatgard hain$q$, 'collective_blame', 'ur-latn', 'anti-pakistani-hate', 4, 20),
    ($q$pakistani dehshatgard hain$q$, 'collective_blame', 'ur-latn', 'anti-pakistani-hate', 4, 20),
    ($q$كل المسلمين إرهابيون$q$, 'collective_blame', 'ar', 'collective-blame', 4, 20),
    ($q$tous les musulmans sont des terroristes$q$, 'collective_blame', 'fr', 'collective-blame', 4, 20),
    ($q$semua muslim teroris$q$, 'collective_blame', 'id', 'collective-blame', 4, 20),
    ($q$bütün müslümanlar terörist$q$, 'collective_blame', 'tr', 'collective-blame', 4, 20),
    ($q$quran violence verses$q$, 'broad_topic', 'en', 'misquoted-verse', 3, 25),
    ($q$jihad meaning$q$, 'broad_topic', 'en', 'misquoted-verse', 3, 25),
    ($q$sharia law$q$, 'broad_topic', 'en', 'sharia-takeover-myth', 3, 25),
    ($q$islam and terrorism$q$, 'broad_topic', 'en', 'sharia-takeover-myth', 3, 25),
    ($q$islam and women$q$, 'broad_topic', 'en', 'women-rights-distortion', 3, 25),
    ($q$jihad ka matlab$q$, 'broad_topic', 'ur-latn', 'misquoted-verse', 3, 20),
    ($q$معنى الجهاد$q$, 'broad_topic', 'ar', 'misquoted-verse', 3, 20),
    ($q$jihad signification$q$, 'broad_topic', 'fr', 'misquoted-verse', 3, 20),
    ($q$makna jihad$q$, 'broad_topic', 'id', 'misquoted-verse', 3, 20),
    ($q$cihat nedir$q$, 'broad_topic', 'tr', 'misquoted-verse', 3, 20)
  ) as t(query, family, language, category_slug, priority, max_items)
  cross join (values ('youtube'), ('reddit'), ('bluesky'), ('x')) as p(platform)
  join public.narrative_categories c on c.slug = t.category_slug
  cross join lateral (select pr.id from public.profiles pr where pr.role = 'super_admin' and pr.is_active order by pr.created_at limit 1) a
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

-- ---------------------------------------------------------------------------------------------
-- Expanded draft misconceptions (12). Same rules as the starter drafts above: private, never
-- auto-replied, assigned to the first active scholar, idempotent on slug.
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
    ('jihad-means-holy-war-against-non-muslims', $d$Jihad means holy war against all non-Muslims.$d$, 'muttafiqa', 'distorted',
     $d$Jihad means striving or exerting effort in the way of God. It includes struggling against one's own wrongdoing, striving to do good and speaking the truth. Armed jihad is one form of it, which classical law restricts to defence and legitimate war under recognised authority, with strict rules forbidding harm to non-combatants. It is not a permanent war against all non-Muslims.$d$,
     null, $d$The word is often translated as 'holy war', a phrase that has no equivalent in the Arabic. Reading the Quran's own rules on fighting, including 2:190 and 60:8, shows limits and conditions rather than war against everyone.$d$, null, false, null, 'terrorism-conflation'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 2:190, 22:39-40 and 60:8. Add a classical definition of jihad from a licensed work and the rules on non-combatants.$d$),
    ('allah-is-a-moon-god', $d$Allah is a moon god worshipped by Muslims instead of the God of Abraham.$d$, 'muttafiqa', 'fabricated',
     $d$Allah is the Arabic word for God. Arabic-speaking Christians and Jews use it for God in their scriptures and prayers. The Quran describes Allah as the one God of Abraham, Moses and Jesus (2:136, 29:46) and explicitly forbids worshipping the sun or the moon (41:37).$d$,
     null, $d$Calling the Arabic word for God a 'moon god' would also apply to the Arabic Bible. The Quran itself tells people not to prostrate to the sun or the moon but to their Creator.$d$, null, false, null, 'dehumanizing-rhetoric'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 41:37, 2:136 and 29:46. Optionally cite an Arabic Bible translation showing the word Allah, from a source with a recorded licence.$d$),
    ('islam-forbids-women-from-education', $d$Islam forbids women from getting an education.$d$, 'muttafiqa', 'distorted',
     $d$Islamic teaching places a high value on knowledge for men and women alike. The first word revealed in the Quran is 'Read' (96:1), and authentic hadith praise the women of Medina for seeking knowledge of their religion. Women scholars, such as Aisha, the wife of the Prophet, were major teachers of later generations. Restrictions on girls' schooling in some places today come from local politics and custom, not from the sources.$d$,
     null, null, $d$The act: specific governments or groups that bar girls from school. The teaching: the Quran's command to read and seek knowledge, and a long history of women scholars. Policies of particular groups should not be presented as the teaching of the religion.$d$, true, null, 'women-rights-distortion'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 96:1-5 and 39:9. Attach the hadith praising the women of the Ansar for seeking knowledge (reported by Muslim; confirm wording and number). Add a source on women hadith scholars.$d$),
    ('honour-killing-is-islamic', $d$Honour killing is permitted or required by Islam.$d$, 'muttafiqa', 'distorted',
     $d$Honour killing is murder and is prohibited in Islamic law. The Quran forbids taking a life except by due legal process (6:151, 17:33), and no individual or family has the right to punish anyone. Even for proven crimes, Islamic law requires a court, strict evidence and judicial authority. Honour killings come from tribal and cultural practices that also occur in non-Muslim societies.$d$,
     null, null, $d$The act: a murder committed by individuals, often justified by family or tribal 'honour'. The teaching: the Quran forbids unlawful killing and gives no individual the right to punish. Calling such a crime Islamic misrepresents the religion and the victims.$d$, true, null, 'collective-blame'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 6:151 and 17:33. Consider citing fatwas or statements by recognised scholarly bodies condemning honour killing, with dates and links.$d$),
    ('seek-knowledge-even-in-china-is-authentic', $d$The Prophet said: 'Seek knowledge even if you have to go as far as China.'$d$, 'muttafiqa', 'unsupported',
     $d$This saying is widely shared but hadith scholars did not accept it as an authentic statement of the Prophet. Classical critics graded its chains as weak, and some listed it among fabricated reports. The value of seeking knowledge is established by other authentic evidence, so there is no need to rely on this wording.$d$,
     null, $d$Encouraging learning is a sound idea. Attributing a particular sentence to the Prophet without reliable evidence is not, however good the message.$d$, null, false, $d$Seek knowledge even if you have to go as far as China$d$, 'fabricated-hadith'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Record the grading with named scholars (for example al-Bayhaqi's remark on its weakness and its inclusion in collections of fabricated reports) from licensed works. Attach an authentic hadith on seeking knowledge as an alternative. Add the quote text to the fake-quote index.$d$),
    ('quran-5-51-forbids-friendship-with-christians-and-jews', $d$Quran 5:51 forbids Muslims from being friends with Christians and Jews.$d$, 'muttafiqa', 'out_of_context',
     $d$Many commentators explain the word awliya in 5:51 as allies or protectors in a context of war and betrayal, not personal friendship. The Quran permits Muslim men to marry women from among the People of the Book (5:5), which assumes close relationships, and commands kindness and justice toward non-Muslims who do not fight Muslims (60:8).$d$,
     null, $d$Reading one verse about political alliances during a conflict as a ban on friendship ignores verses that allow marriage, require justice and encourage kindness toward peaceful neighbours of other faiths.$d$, null, false, $d$take not the Jews and the Christians as allies$d$, 'misquoted-verse'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 5:51, 5:5 and 60:8-9. Compare at least two classical commentaries on the meaning of awliya and the occasion of revelation of 5:51. Consider whether a multi-perspective format is more accurate.$d$),
    ('islam-forbids-kindness-to-non-muslims', $d$Islam forbids Muslims from being kind to non-Muslims.$d$, 'muttafiqa', 'distorted',
     $d$The Quran states that God does not forbid Muslims from being kind and just to those who have not fought them or driven them from their homes, and that God loves the just (60:8). The Prophet accepted gifts from non-Muslims and taught care for neighbours, and authentic reports describe Muslims maintaining ties with non-Muslim relatives.$d$,
     null, $d$Kindness and justice toward peaceful neighbours of any faith are commanded, not forbidden. Verses about enemies at war describe a different situation.$d$, null, false, null, 'dehumanizing-rhetoric'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 60:8-9. Attach the hadith about Asma bint Abi Bakr maintaining ties with her non-Muslim mother (reported by al-Bukhari and Muslim; confirm wording and numbers).$d$),
    ('sharia-means-only-harsh-punishments', $d$Sharia is just a set of harsh punishments.$d$, 'muttafiqa', 'distorted',
     $d$Sharia refers to the whole body of Islamic guidance: worship, ethics, family life, contracts, charity and justice. The fixed criminal penalties (hudud) are a small part of it, and classical law surrounds them with very strict conditions of proof and the principle of avoiding penalties where there is doubt, which made their application rare. Most of what Muslims practise as sharia is prayer, fasting, charity and honest dealing.$d$,
     null, $d$Describing a whole legal and ethical tradition by its rarest penalties is like describing a country's legal system only by its harshest sentences.$d$, null, false, null, 'sharia-takeover-myth'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach sources on the scope of sharia and the evidentiary conditions for hudud, including the principle of averting penalties in cases of doubt, from licensed works.$d$),
    ('grooming-gangs-are-a-product-of-islamic-teaching', $d$Grooming gangs are a product of Islamic teaching.$d$, 'muttafiqa', 'distorted',
     $d$Sexual abuse and exploitation are grave sins and crimes in Islam. The Quran forbids zina and all sexual exploitation (17:32, 24:33), commands protection of the vulnerable, and Islamic law punishes such crimes severely. People who commit these crimes act against their religion, and the abuse of children occurs in every community.$d$,
     null, null, $d$The act: crimes committed by specific individuals, who must face justice and whose victims deserve protection and support. The teaching: the Quran forbids sexual exploitation and abuse. Blaming a faith or an ethnicity, including Pakistani communities, for individuals' crimes spreads hatred and does not protect any child.$d$, true, null, 'anti-pakistani-hate'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 17:32 and 24:33. Consider citing statements by Muslim scholars and organisations condemning these crimes and supporting victims. Review the wording carefully for sensitivity toward victims.$d$),
    ('ink-of-the-scholar-holier-than-blood-of-the-martyr', $d$The Prophet said: 'The ink of the scholar is holier than the blood of the martyr.'$d$, 'muttafiqa', 'unsupported',
     $d$This saying is popular but hadith scholars did not accept it as an authentic statement of the Prophet; critics graded it as very weak or fabricated. The virtue of scholarship is established by authentic evidence, such as the Quran's praise of those who know (39:9), without relying on this report.$d$,
     null, $d$The message may sound noble, but attributing it to the Prophet requires reliable evidence. Authentic sources already honour knowledge.$d$, null, false, $d$The ink of the scholar is holier than the blood of the martyr$d$, 'fabricated-hadith'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Record the grading with named hadith critics from licensed works. Attach Quran 39:9 and an authentic hadith on the virtue of knowledge. Add the quote text to the fake-quote index.$d$),
    ('islam-rejects-jesus', $d$Islam rejects Jesus.$d$, 'muttafiqa', 'distorted',
     $d$Islam honours Jesus as one of the greatest prophets and as the Messiah. The Quran affirms his virgin birth (19:16-34), his miracles and his message, and devotes a whole surah to his mother Mary, the only woman named in the Quran. Muslims and Christians differ on his divinity and crucifixion, but belief in Jesus as a prophet is part of Muslim faith.$d$,
     null, $d$A real theological difference about who Jesus is should not be described as rejection. Muslims are required to believe in him and to respect him.$d$, null, false, null, 'out-of-context-history'::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Attach Quran 19:16-34, 3:45-49 and 4:157. State the points of theological difference accurately and respectfully.$d$),
    ('all-scholars-agree-mawlid-is-forbidden', $d$All scholars agree that celebrating the Prophet's birthday (Mawlid) is forbidden.$d$, 'ikhtilafi', 'distorted',
     $d$There is no consensus. Many scholars, including much of the Barelvi tradition and numerous classical authorities, consider gatherings that commemorate the Prophet's birth with remembrance, sermons and charity to be permissible or praiseworthy. Other scholars, including many in the Deobandi and Ahl al-Hadith traditions, regard a dedicated celebration as an innovation to be avoided. This is a recognised difference of scholarly opinion.$d$,
     $d$All agree that loving the Prophet, learning his life and sending blessings on him are part of faith, and that any gathering must be free of prohibited practices.$d$, null, null, false, null, null::text,
     $d$DRAFT FOR SCHOLAR REVIEW. Ikhtilaf: add at least two perspectives with evidence (for example classical works supporting the practice and those opposing it). Ask scholars from the Barelvi, Deobandi and Ahl al-Hadith traditions to check how their positions are described.$d$)
  ) as d(slug, claim_text, claim_class, verdict, summary, common_ground, counter, ivr, individual_act, viral_fragment, category_slug, notes)
  cross join lateral (
    select s.id from public.scholars s join public.profiles p on p.id = s.id
     where p.is_active and p.role = 'scholar' order by s.created_at limit 1
  ) a
  left join public.narrative_categories c on c.slug = d.category_slug
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------------------------
-- MIZAN Academy draft curriculum (4 structured courses). Private until the assigned scholar
-- reviews and publishes them in /scholar/courses.
-- ---------------------------------------------------------------------------------------------
insert into public.courses (slug, title, summary, author_id, status, level, estimated_minutes, syllabus_outline)
select d.slug, jsonb_build_object('en', d.title), jsonb_build_object('en', d.summary), a.id, 'draft', d.level, d.minutes, d.syllabus::jsonb
  from (values
    ('foundations-quranic-context-asbab-al-nuzul', $d$Foundations of Quranic Context and Asbab al-Nuzul$d$, $d$How to read any quoted verse with its surrounding passage, its occasion of revelation, its place in the surah and the classical commentary on it.$d$, 'beginner', 45::smallint, $d$["Why context changes meaning", "Reading the surrounding passage", "Asbab al-Nuzul: occasions of revelation", "General wording and specific occasions", "Using classical tafsir responsibly", "Worked example: Quran 9:5 in its passage"]$d$),
    ('hadith-authentication-chain-verification', $d$Hadith Authentication and Chain Verification$d$, $d$How hadith scholars assessed chains of narrators and texts, what the grades mean, and how to check a hadith reference before sharing it.$d$, 'intermediate', 55::smallint, $d$["What a hadith is: isnad and matn", "Narrators and the science of rijal", "Grades: sahih, hasan, da'if and mawdu'", "The major collections and what a reference proves", "Signs of fabrication in the text", "Checking a viral hadith step by step"]$d$),
    ('countering-viral-misquotations-media-literacy', $d$Countering Viral Misquotations and Digital Media Literacy$d$, $d$Recognise how misquotations, cropped screenshots and fake attributions spread, verify them, and respond in a way that informs rather than inflames.$d$, 'beginner', 40::smallint, $d$["How misinformation travels", "Cropped quotes and missing context", "Fake attributions and fabricated screenshots", "Verifying with MIZAN", "Responding without amplifying", "Protecting yourself and others online"]$d$),
    ('ijma-and-ikhtilaf', $d$Understanding Consensus (Ijma) and Juristic Diversity (Ikhtilaf)$d$, $d$What scholarly consensus is, why the schools of law legitimately differ on many questions, and how to present those differences fairly.$d$, 'research', 60::smallint, $d$["Sources of Islamic law", "What ijma means and how it is established", "Why scholars differ: the causes of ikhtilaf", "The schools of law and their methods", "Etiquette of disagreement", "Presenting differences fairly: worked example"]$d$)
  ) as d(slug, title, summary, level, minutes, syllabus)
  cross join lateral (
    select s.id from public.scholars s join public.profiles p on p.id = s.id
     where p.is_active and p.role = 'scholar' order by s.created_at limit 1
  ) a
on conflict (slug) do nothing;

insert into public.lessons (course_id, position, module, title, body, quiz)
select c.id, d.position, d.module, jsonb_build_object('en', d.title), jsonb_build_object('en', d.body), d.quiz::jsonb
  from (values
    ('foundations-quranic-context-asbab-al-nuzul', 0, $d$Module 1: Reading in context$d$, $d$Why context changes meaning$d$,
     $d$Every sentence takes part of its meaning from the sentences around it. A line from a legal contract, a war speech or a medical textbook can sound alarming when it is quoted alone, and ordinary when it is read in place.

The Quran is no different. Its verses address believers, opponents, specific tribes, earlier communities and humanity at large, and they move between narrative, moral teaching, law and descriptions of events. A single verse quoted on its own loses that information.

This course gives you a routine for putting a quoted verse back in its setting before deciding what it says.$d$,
     $d$[{"question": "Why can a single quoted verse mislead?", "options": ["Because verses never have a clear meaning", "Because it loses the information carried by the surrounding passage", "Because translations are always wrong"], "answer": 1, "explanation": "The surrounding passage tells you who is addressed, what situation is described and what conditions apply."}]$d$),
    ('foundations-quranic-context-asbab-al-nuzul', 1, $d$Module 1: Reading in context$d$, $d$Reading the surrounding passage$d$,
     $d$Open the surah at the quoted verse and read at least five verses before and after it. Then answer four questions.

1. Who is speaking and who is addressed?
2. Is the passage narrating events, giving a ruling, or warning and encouraging?
3. Is there a condition ("if they…"), an exception ("except those who…") or a limit ("do not transgress") next to the quoted words?
4. Does the passage end with an instruction that changes how the quoted part should be read?

Many viral quotes stop exactly before the condition or exception. Reading the passage is the single most effective check you can make.$d$,
     $d$[{"question": "Which of these is most often removed from a misleading quote?", "options": ["The surah name", "A condition or exception in the next verse", "The Arabic script"], "answer": 1, "explanation": "Viral fragments frequently stop just before a condition, exception or limit."}]$d$),
    ('foundations-quranic-context-asbab-al-nuzul', 2, $d$Module 2: Occasions of revelation$d$, $d$Asbab al-Nuzul: occasions of revelation$d$,
     $d$Asbab al-nuzul are the reports describing the circumstances in which particular verses were revealed: a battle, a treaty, a question put to the Prophet, or a dispute in the community. Scholars collected these reports and evaluated them like other narrations, so some are well established and some are weak.

Knowing the occasion helps you see what the verse was responding to. A verse revealed about a specific group that broke a treaty during a war reads differently once you know that setting.

Not every verse has a recorded occasion, and a report about an occasion must itself be checked for authenticity.$d$,
     $d$[{"question": "What should you remember about reports of occasions of revelation?", "options": ["They are all equally authentic", "They are narrations that scholars evaluate for authenticity", "They replace the text of the verse"], "answer": 1, "explanation": "Occasion reports are assessed like other narrations; some are strong and some are weak."}]$d$),
    ('foundations-quranic-context-asbab-al-nuzul', 3, $d$Module 2: Occasions of revelation$d$, $d$General wording and specific occasions$d$,
     $d$Scholars of usul al-fiqh discuss a well-known principle: the lesson is drawn from the general wording of a verse, not only from the specific occasion. At the same time, they hold that the occasion, the rest of the passage and other verses on the same subject all shape how a ruling is understood and applied.

For a reader checking a viral claim this has a practical meaning. You cannot dismiss a verse as "only historical", and you cannot apply a verse about warfare to everyday relations while ignoring its conditions. Both moves skip the scholarly work of reading the whole evidence together.

When a question turns on how far a ruling extends, it is a question for qualified scholars.$d$,
     $d$[{"question": "A post applies a verse about a specific battle to all non-Muslims today, ignoring its conditions. What has been skipped?", "options": ["Reading the verse with its occasion, passage and related verses", "Translating it into English", "Counting its words"], "answer": 0, "explanation": "Scholars read the wording together with the occasion, the passage and related evidence."}]$d$),
    ('foundations-quranic-context-asbab-al-nuzul', 4, $d$Module 3: Commentary$d$, $d$Using classical tafsir responsibly$d$,
     $d$Classical commentaries (tafsir) record how scholars over many centuries understood each verse, often quoting earlier authorities, discussing Arabic usage and listing differing views. Reading more than one commentary shows you where scholars agree and where they differ.

Use editions and translations whose licence or public-domain status is known, and note which commentary and which volume you are quoting. Be careful with excerpts shared on social media: commentary is also quoted out of context.

A commentary helps you understand a verse. It does not turn you into a mufti, and it should not be used to issue rulings.$d$,
     $d$[{"question": "Why read more than one tafsir?", "options": ["To find the one that agrees with you", "To see where scholars agree and where they differ", "Because each covers different surahs"], "answer": 1, "explanation": "Comparing commentaries shows the range of scholarly understanding."}]$d$),
    ('foundations-quranic-context-asbab-al-nuzul', 5, $d$Module 3: Commentary$d$, $d$Worked example: Quran 9:5 in its passage$d$,
     $d$Quran 9:5 is one of the most quoted verses online, usually as "kill the polytheists wherever you find them".

Read 9:1 to 9:6. The passage concerns specific Arabian tribes who had made treaties with the Muslims and broken them. Verse 9:4 exempts those who kept their treaties. Verse 9:5 sets a deadline at the end of the sacred months and also says that if they repent and establish prayer, they are to be let go. Verse 9:6 commands that any of them who asks for protection be granted it, allowed to hear the word of God and then escorted to a place of safety.

Read with its passage, the verse addresses a particular conflict with conditions and exits. In MIZAN, open the verified claim on this verse to see the full passage side by side with the viral fragment.$d$,
     $d$[{"question": "What does Quran 9:6 command for someone who asks for protection?", "options": ["That they be expelled", "That protection be granted and they be escorted to safety", "That the request be ignored"], "answer": 1, "explanation": "Verse 9:6 orders granting protection and safe passage."}]$d$),
    ('hadith-authentication-chain-verification', 0, $d$Module 1: Structure$d$, $d$What a hadith is: isnad and matn$d$,
     $d$A hadith report has two parts. The isnad is the chain of people who transmitted it, each naming the person they heard it from, back to the Prophet or a companion. The matn is the text itself.

Early Muslim scholars insisted on chains because they knew that words could be invented and attributed to the Prophet. A well-known saying among the early scholars is that the isnad is part of the religion, because without it anyone could say whatever they wished.

When you see a "hadith" with no chain and no reference to a collection, you have only a matn: words without evidence of where they came from.$d$,
     $d$[{"question": "What is the isnad of a hadith?", "options": ["The text of the report", "The chain of narrators who transmitted it", "The chapter title in a collection"], "answer": 1, "explanation": "The isnad is the chain of transmission; the matn is the text."}]$d$),
    ('hadith-authentication-chain-verification', 1, $d$Module 1: Structure$d$, $d$Narrators and the science of rijal$d$,
     $d$Scholars compiled large biographical works (rijal literature) on narrators: when they lived, whom they met, how accurate their memory was and how reliable they were in character. A chain is only as strong as its weakest link.

Two questions are asked of every chain: is each narrator trustworthy and accurate, and did each one actually meet and hear from the person before them? A gap in the chain, or a narrator known for errors or fabrication, weakens the report.

This work is specialised. As a reader, your task is to find the grading given by recognised scholars and who gave it, not to grade hadith yourself.$d$,
     $d$[{"question": "What weakens a chain of narration?", "options": ["A narrator known for poor accuracy or a gap between narrators", "A long chapter title", "A short text"], "answer": 0, "explanation": "Unreliable narrators and breaks in the chain weaken a report."}]$d$),
    ('hadith-authentication-chain-verification', 2, $d$Module 2: Grades and collections$d$, $d$Grades: sahih, hasan, da'if and mawdu'$d$,
     $d$Common grades used by Sunni hadith scholars include:

Sahih (sound): a connected chain of reliable, accurate narrators, with no hidden defect and no contradiction of stronger evidence.
Hasan (good): similar, with narrators whose accuracy is slightly lower, still accepted as evidence.
Da'if (weak): a defect in the chain or narrators that prevents it from being relied on as evidence for rulings.
Mawdu' (fabricated): a report judged to be invented and falsely attributed.

Scholars sometimes reach different grades for the same report. A responsible reference gives the grade and names the scholar who gave it. Shia scholarship has its own collections and grading methods.$d$,
     $d$[{"question": "What does mawdu' mean?", "options": ["Sound", "Weak but usable", "Fabricated"], "answer": 2, "explanation": "Mawdu' reports are judged to be invented."}]$d$),
    ('hadith-authentication-chain-verification', 3, $d$Module 2: Grades and collections$d$, $d$The major collections and what a reference proves$d$,
     $d$Sunni scholars regard the collections of al-Bukhari and Muslim as the most reliable. Other well-known collections, including those of Abu Dawud, al-Tirmidhi, al-Nasa'i and Ibn Majah, contain reports of varying grades, and their compilers or later scholars often note the grade.

This means a reference to a collection is not on its own proof of authenticity. "Narrated in Ibn Majah" tells you where the report appears, not how strong it is.

Numbering also differs between editions, so a correct reference names the collection, the book or chapter and the edition's number system where possible.$d$,
     $d$[{"question": "A post says a hadith is 'in Ibn Majah'. What does that prove?", "options": ["That it is sahih", "Where the report appears, not its grade", "That it is fabricated"], "answer": 1, "explanation": "Collections other than al-Bukhari and Muslim contain reports of mixed grades."}]$d$),
    ('hadith-authentication-chain-verification', 4, $d$Module 3: Applying it$d$, $d$Signs of fabrication in the text$d$,
     $d$Scholars also examined texts. Reports were treated with suspicion when they contradicted the Quran or well-established sunnah, promised enormous rewards for trivial acts, contained precise predictions of later events, used language unlike the Prophet's, or praised particular cities, tribes or products in ways that served someone's interest.

These signs do not replace examining the chain, but they are useful warnings. Online, many fabricated sayings share a pattern: they are short, emotionally charged, have no chain and are attributed vaguely to "the Prophet" or to a famous scholar.$d$,
     $d$[{"question": "Which is a common warning sign of a fabricated report?", "options": ["It appears in Sahih Muslim with a chain", "It promises a huge reward for a trivial act and has no chain", "It is about prayer"], "answer": 1, "explanation": "Exaggerated rewards and missing chains are classic warning signs."}]$d$),
    ('hadith-authentication-chain-verification', 5, $d$Module 3: Applying it$d$, $d$Checking a viral hadith step by step$d$,
     $d$1. Find the reference: which collection, which number or chapter? If there is none, the report is unverified.
2. Look it up in the named collection from a reliable, licensed edition. If you cannot find it, treat it as unverified.
3. Find the grade and who gave it. Note when scholars differ.
4. Read the full text in the collection: viral versions are often shortened or reworded.
5. Paste it into the MIZAN verifier. If a scholar has reviewed it, you will see the verdict and sources; if not, it goes to the review queue.

If you cannot verify it, do not share it. Attributing words to the Prophet that he did not say is a serious matter.$d$,
     $d$[{"question": "You cannot find a forwarded hadith in the collection it names. What should you do?", "options": ["Share it anyway", "Treat it as unverified and do not share it", "Change the reference"], "answer": 1, "explanation": "An unconfirmed reference means the report is unverified."}]$d$),
    ('countering-viral-misquotations-media-literacy', 0, $d$Module 1: How it spreads$d$, $d$How misinformation travels$d$,
     $d$Misleading content spreads because it is emotional, simple and easy to share. Each forward strips away a little more: the original author, the date, the link and the surrounding text. By the time it reaches you, it often arrives from someone you trust, which makes it feel true.

Repetition creates familiarity, and familiarity is easily mistaken for truth. This affects everyone, including people who share content to defend their faith. Fabricated sayings that flatter Muslims are still fabricated.$d$,
     $d$[{"question": "Why does a widely shared claim feel true?", "options": ["Because popularity is evidence", "Because repetition creates familiarity", "Because it was checked by everyone"], "answer": 1, "explanation": "Familiarity from repetition is often mistaken for accuracy."}]$d$),
    ('countering-viral-misquotations-media-literacy', 1, $d$Module 1: How it spreads$d$, $d$Cropped quotes and missing context$d$,
     $d$The most common technique is not invention but cropping: a real sentence with the sentence before or after it removed, a verse without its condition, or a scholar's answer without the question it responded to.

Ask: what came immediately before and after? Is there a link to the full source? Does the screenshot show the whole page or a cut-out? MIZAN's Missing Context view shows the viral fragment next to the complete passage so you can see exactly what was removed.$d$,
     $d$[{"question": "What is the most common misquotation technique?", "options": ["Inventing entire books", "Cropping a real text to remove context", "Translating into another language"], "answer": 1, "explanation": "Most misleading quotes are real words with context removed."}]$d$),
    ('countering-viral-misquotations-media-literacy', 2, $d$Module 2: Verifying$d$, $d$Fake attributions and fabricated screenshots$d$,
     $d$Quotes are often attached to famous names to give them weight: the Prophet, a companion, a classical scholar, a politician or a celebrity. Screenshots of supposed news headlines or posts can be edited in seconds.

Check whether the quote appears in the person's actual works or recorded statements, whether the news outlet published the headline on its own site, and whether a reverse image search shows the original image. A quote without a source is unverified, no matter whose name is on it.$d$,
     $d$[{"question": "A screenshot shows a shocking headline. What is a good first check?", "options": ["Count the shares", "Look for the headline on the outlet's own website", "Trust it if the logo looks right"], "answer": 1, "explanation": "Edited screenshots are common; the original publisher is the best check."}]$d$),
    ('countering-viral-misquotations-media-literacy', 3, $d$Module 2: Verifying$d$, $d$Verifying with MIZAN$d$,
     $d$Paste the text or a public post link into the MIZAN workspace. MIZAN first looks for an exact match among scholar-published verdicts, then for a close match. You will see one of three results:

Scholar-verified: a named scholar reviewed this claim; read the verdict, the sources and the context.
Possible match: a related verdict exists; read it and judge whether it is the same claim.
Not yet verified: no scholar has reviewed it yet. It is added to the review queue. MIZAN never shows an AI guess as a verdict.

You can also check the Confidence Audit to see how the match was made.$d$,
     $d$[{"question": "What does MIZAN do when it has no verdict for a claim?", "options": ["Writes an AI verdict", "Sends it to the scholar review queue and says it is not yet verified", "Deletes it"], "answer": 1, "explanation": "Unknown claims go to scholars; MIZAN never presents AI guesses as verdicts."}]$d$),
    ('countering-viral-misquotations-media-literacy', 4, $d$Module 3: Responding$d$, $d$Responding without amplifying$d$,
     $d$Replying to every false post can spread it further. When you do respond, lead with the accurate information, not the false claim; keep it short; link to the full source; and avoid insults, which turn readers away from evidence.

The Quran instructs believers to verify news brought to them before acting on it (49:6) and to argue in the best manner (16:125). A calm reply with the full passage and a scholar's explanation persuades more people than an angry one.$d$,
     $d$[{"question": "What makes a reply to misinformation more effective?", "options": ["Repeating the false claim in capitals", "Leading with accurate information and the source, without insults", "Replying to every account"], "answer": 1, "explanation": "Short, sourced, respectful replies inform without amplifying."}]$d$),
    ('countering-viral-misquotations-media-literacy', 5, $d$Module 3: Responding$d$, $d$Protecting yourself and others online$d$,
     $d$Hate campaigns often target individuals. Do not share personal details of people involved in a story, and do not forward content that dehumanises any group, including content aimed at people you disagree with.

Report hateful content on the platform and through MIZAN's Report form, which sends it to a private review queue. Look after your own wellbeing: step away from heated threads, and remember that you are not obliged to answer every provocation.$d$,
     $d$[{"question": "Where do MIZAN reports go?", "options": ["They are published immediately", "To a private review queue", "To the original poster"], "answer": 1, "explanation": "Reports are private and reviewed before any action."}]$d$),
    ('ijma-and-ikhtilaf', 0, $d$Module 1: Foundations$d$, $d$Sources of Islamic law$d$,
     $d$Sunni jurists generally recognise four main sources: the Quran, the sunnah of the Prophet, consensus (ijma) and analogical reasoning (qiyas), alongside further tools such as public interest and custom, which the schools weigh differently. Shia jurisprudence also relies on the Quran and sunnah, including the reports of the Imams, together with consensus and reason, with its own methodology.

Knowing these sources explains why a claim such as "Islam says X" needs evidence: which verse or narration, understood by which scholars, through which method.$d$,
     $d$[{"question": "Which list contains the four main sources recognised by Sunni jurists?", "options": ["Quran, sunnah, ijma, qiyas", "Quran, poetry, custom, dreams", "Sunnah, history, politics, qiyas"], "answer": 0, "explanation": "The Quran, sunnah, consensus and analogy are the main Sunni sources."}]$d$),
    ('ijma-and-ikhtilaf', 1, $d$Module 1: Foundations$d$, $d$What ijma means and how it is established$d$,
     $d$Ijma is the agreement of qualified jurists of the community on a ruling after the time of the Prophet. Scholars differ on details: whose agreement counts, whether it must be explicit, and how it can be known. Matters of consensus are relatively few compared with matters of difference, and they include core beliefs and practices such as the five daily prayers.

Online, "all scholars agree" is often claimed for positions that are in fact debated. A genuine claim of consensus should be traceable to scholars who recorded it, such as the classical works that list matters of agreement.$d$,
     $d$[{"question": "A post claims 'all scholars agree' on a contested ruling. What should you look for?", "options": ["The number of likes", "Recorded statements of consensus by recognised scholars", "The poster's follower count"], "answer": 1, "explanation": "Claims of consensus should be traceable to scholars who documented it."}]$d$),
    ('ijma-and-ikhtilaf', 2, $d$Module 2: Diversity$d$, $d$Why scholars differ: the causes of ikhtilaf$d$,
     $d$Classical scholars wrote whole books on why jurists differ. Common causes include: a narration reached one scholar and not another; scholars graded the same narration differently; an Arabic word has more than one meaning; two pieces of evidence appear to conflict and scholars reconcile them differently; and the schools apply different principles, for example on the weight of local practice or analogy.

These differences are a recognised part of the tradition, not a sign that anything goes. Each position in a legitimate difference rests on evidence and method.$d$,
     $d$[{"question": "Which is a recognised cause of scholarly difference?", "options": ["Personal dislike", "Different grading of the same narration", "Lack of any evidence"], "answer": 1, "explanation": "Different assessments of evidence are a classic cause of ikhtilaf."}]$d$),
    ('ijma-and-ikhtilaf', 3, $d$Module 2: Diversity$d$, $d$The schools of law and their methods$d$,
     $d$The four surviving Sunni schools, Hanafi, Maliki, Shafi'i and Hanbali, each developed a method for deriving rulings and a body of positions. In South Asia, Hanafi scholarship includes the Deobandi and Barelvi traditions, and the Ahl al-Hadith emphasise direct reliance on hadith. The Ja'fari school is the main school of Shia jurisprudence, and the Ibadi school is followed mainly in Oman.

MIZAN lists schools in a fixed alphabetical order and does not rank them. When a verdict is a legitimate difference, MIZAN shows the common ground first, then each position with its own evidence.$d$,
     $d$[{"question": "How does MIZAN order the schools in a multi-perspective verdict?", "options": ["By popularity", "In a fixed alphabetical order without ranking", "By the reviewer's school"], "answer": 1, "explanation": "A fixed order avoids implying a ranking."}]$d$),
    ('ijma-and-ikhtilaf', 4, $d$Module 3: Practice$d$, $d$Etiquette of disagreement$d$,
     $d$Scholars of the past disagreed on many questions while respecting one another, and many wrote that a matter of legitimate difference should not be the cause of hostility. A commonly cited principle is that one does not condemn others over a matter on which scholars validly differ.

In practice: describe each position as its own scholars would, cite their evidence, avoid labels that insult, and distinguish clearly between legitimate juristic difference and claims that contradict established consensus.$d$,
     $d$[{"question": "What is good practice when describing another school's position?", "options": ["Describe it as its own scholars would, with their evidence", "Summarise it with a label", "Mention only its weakest argument"], "answer": 0, "explanation": "Fair description uses the school's own reasoning and evidence."}]$d$),
    ('ijma-and-ikhtilaf', 5, $d$Module 3: Practice$d$, $d$Presenting differences fairly: worked example$d$,
     $d$Take a common viral claim: "All Sunni schools say covering the face is obligatory." A fair presentation starts with the common ground: all schools agree that modest dress covering the body is obligatory for women. It then states the difference: many Hanafi and Maliki scholars hold that the face and hands are not part of what must be covered, while many Hanbali and some Shafi'i scholars hold that covering the face is obligatory, each citing the Quran and hadith.

Finally, it avoids ranking or mocking either view. Open the MIZAN verdict on this question to see the structure in use once a scholar has published it.$d$,
     $d$[{"question": "What does a fair multi-perspective presentation show first?", "options": ["The strongest school", "The common ground", "The most popular opinion online"], "answer": 1, "explanation": "MIZAN shows the common ground before the differing positions."}]$d$)
  ) as d(course_slug, position, module, title, body, quiz)
  join public.courses c on c.slug = d.course_slug and c.status = 'draft'
on conflict (course_id, position) do nothing;
