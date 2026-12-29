-- 0015: MIZAN Academy. Structured courses (level, duration, syllabus, modules) and verifiable
-- completion certificates.

alter table public.courses
  add column level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'research')),
  add column estimated_minutes smallint check (estimated_minutes is null or estimated_minutes between 1 and 600),
  add column syllabus_outline jsonb not null default '[]'::jsonb check (jsonb_typeof(syllabus_outline) = 'array');

alter table public.lessons
  add column module text check (module is null or char_length(module) between 2 and 120);

-- One row per issued certificate. Written only by the completion route (service role) after it
-- checks the learner's quiz answers against the published lessons; read only server-side for the
-- certificate image and the public verification page. Learners choose the name printed on it.
create table public.course_completions (
  id               uuid primary key default gen_random_uuid(),
  certificate_code text not null unique check (certificate_code ~ '^MZN-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$'),
  course_id        uuid not null references public.courses (id) on delete restrict,
  learner_name     text not null check (char_length(learner_name) between 2 and 80),
  ip_hash          text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  completed_at     timestamptz not null default now()
);
create index course_completions_course on public.course_completions (course_id, completed_at desc);

alter table public.course_completions enable row level security;

create policy completions_admin_read on public.course_completions for select to authenticated
  using (public.is_super_admin());
