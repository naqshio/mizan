-- 0017: stable public URLs for primary sources (/sources/[slug]). The slug is derived once from
-- the reference plus a short id suffix, and does not change if the reference is later edited.
create function public.source_slug(p_reference text, p_id uuid) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(trim(both '-' from regexp_replace(lower(p_reference), '[^a-z0-9]+', '-', 'g')), 70), ''), 'source')
         || '-' || left(replace(p_id::text, '-', ''), 8)
$$;

alter table public.primary_sources add column slug text;
update public.primary_sources ps set slug = public.source_slug(ps.reference, ps.id) where ps.slug is null;
alter table public.primary_sources alter column slug set not null;
alter table public.primary_sources add constraint primary_sources_slug_key unique (slug);
alter table public.primary_sources add constraint primary_sources_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{2,90}$');

create function public.primary_sources_set_slug() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.slug is null then
    new.slug := public.source_slug(new.reference, new.id);
  end if;
  return new;
end
$$;
create trigger primary_sources_slug before insert on public.primary_sources
  for each row execute function public.primary_sources_set_slug();
