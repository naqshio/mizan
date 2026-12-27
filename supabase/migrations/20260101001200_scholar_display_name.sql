-- 0012: public display name on scholars. profiles.full_name stays private with the email;
-- cards and badges read scholars.display_name, which is public by design (R2.20).
alter table public.scholars add column display_name text;
update public.scholars s set display_name = p.full_name from public.profiles p where p.id = s.id;
alter table public.scholars alter column display_name set not null;
alter table public.scholars add constraint scholars_display_name_len check (char_length(display_name) between 2 and 120);
