-- 0001: extensions and enum types.
-- Extensions live in the `extensions` schema (Supabase convention). Objects that use them are
-- schema-qualified so functions can run with a locked-down search_path.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector   with schema extensions;
create extension if not exists pg_trgm  with schema extensions;
create extension if not exists citext   with schema extensions;

create type public.app_role       as enum ('super_admin', 'scholar');
create type public.platform       as enum ('youtube', 'reddit', 'bluesky', 'x', 'instagram', 'tiktok');
create type public.content_kind   as enum ('post', 'reel', 'video', 'comment');
create type public.claim_class    as enum ('muttafiqa', 'ikhtilafi');
create type public.claim_status   as enum ('draft', 'in_review', 'published', 'retired');
create type public.alert_status   as enum ('pending', 'claimed', 'resolved', 'dismissed');
create type public.reply_status   as enum ('queued', 'posted', 'failed', 'dry_run');
create type public.source_kind    as enum ('quran', 'hadith', 'tafsir', 'history', 'scholarly_work');
create type public.narrative_kind as enum ('misinformation', 'islamophobia');
create type public.school_of_thought as enum (
  'hanafi_deobandi', 'hanafi_barelvi', 'maliki', 'shafii', 'hanbali',
  'ahle_hadith', 'jafari_shia', 'ibadi', 'other'
);
create type public.report_status  as enum ('new', 'triaged', 'actioned', 'rejected');
create type public.inquiry_status as enum ('new', 'contacted', 'closed');

comment on type public.claim_class is
  'muttafiqa: consensus across schools. ikhtilafi: legitimate jurisprudential difference.';
