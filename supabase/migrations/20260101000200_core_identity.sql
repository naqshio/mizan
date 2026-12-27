-- 0002: identity (profiles, scholars), role helpers and identity RLS.
--
-- RLS note: RLS is ENABLED on every table but not FORCED. Client roles (anon, authenticated)
-- never own tables, so ENABLE already applies to them. FORCE would also subject the table
-- owner, which would make the SECURITY DEFINER role helpers below recurse through the
-- policies that call them.

create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  role                 public.app_role not null,
  full_name            text not null check (char_length(full_name) between 2 and 120),
  email                extensions.citext not null unique,
  is_active            boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table public.scholars (
  id             uuid primary key references public.profiles (id) on delete cascade,
  title          text not null check (char_length(title) between 2 and 80),
  specialization text not null check (char_length(specialization) between 2 and 160),
  school         public.school_of_thought not null,
  institution    text not null check (char_length(institution) between 2 and 160),
  public_slug    text not null unique check (public_slug ~ '^[a-z0-9-]{3,60}$'),
  created_by     uuid not null references public.profiles (id),
  created_at     timestamptz not null default now()
);
create index scholars_school_idx on public.scholars (school);

-- Role helpers ---------------------------------------------------------------------------------
create function public.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() = 'super_admin', false)
$$;

create function public.is_scholar() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() in ('scholar', 'super_admin'), false)
$$;

create function public.is_active_profile(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_active from public.profiles p where p.id = p_id), false)
$$;

revoke all on function public.current_app_role() from public;
revoke all on function public.is_super_admin() from public;
revoke all on function public.is_scholar() from public;
revoke all on function public.is_active_profile(uuid) from public;
grant execute on function public.current_app_role() to anon, authenticated, service_role;
grant execute on function public.is_super_admin() to anon, authenticated, service_role;
grant execute on function public.is_scholar() to anon, authenticated, service_role;
grant execute on function public.is_active_profile(uuid) to anon, authenticated, service_role;

-- Triggers -------------------------------------------------------------------------------------
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- A user may edit their own name and clear must_change_password, never their role, status or email.
create function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_super_admin() or coalesce(auth.role(), '') = 'service_role' or (select auth.uid()) is null then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email
     or new.id is distinct from old.id
     or (old.must_change_password = false and new.must_change_password = true) then
    raise exception 'forbidden profile field change' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- RLS ------------------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.scholars enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_super_admin());

create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_admin_all on public.profiles for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Public scholar credentials (title, institution, school) appear on evidence cards and badges.
-- Email lives on profiles and is never public.
create policy scholars_public_read on public.scholars for select to anon, authenticated
  using (public.is_active_profile(id));

create policy scholars_admin_write on public.scholars for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());
