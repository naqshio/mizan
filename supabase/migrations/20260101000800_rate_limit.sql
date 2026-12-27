-- 0008: fixed-window rate limiter backed by public.rate_limits (NFR-9). Service role only.
create function public.hit_rate_limit(p_bucket text, p_window_seconds integer, p_limit integer)
returns table (allowed boolean, hits integer, retry_after integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz;
  v_hits   integer;
begin
  if p_window_seconds < 1 or p_window_seconds > 86400 or p_limit < 1 then
    raise exception 'invalid rate limit parameters' using errcode = '22023';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (bucket, window_start, hits)
  values (left(p_bucket, 200), v_window, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- Opportunistic cleanup of expired windows (about 1% of calls).
  if random() < 0.01 then
    delete from public.rate_limits r where r.window_start < now() - interval '1 day';
  end if;

  return query select v_hits <= p_limit, v_hits,
    greatest(1, ceil(extract(epoch from (v_window + make_interval(secs => p_window_seconds) - now())))::integer);
end
$$;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
