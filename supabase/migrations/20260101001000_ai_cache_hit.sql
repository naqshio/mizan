-- 0010: atomic AI cache hit counter. Service role only.
create function public.ai_cache_hit(p_key text) returns void
language sql security definer set search_path = '' as $$
  update public.ai_cache a set hit_count = a.hit_count + 1, last_hit_at = now() where a.cache_key = p_key
$$;
revoke all on function public.ai_cache_hit(text) from public, anon, authenticated;
grant execute on function public.ai_cache_hit(text) to service_role;
