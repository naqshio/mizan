-- 0009: atomic AI usage accounting for daily budgets (R8.2, R8.3). Service role only.
create function public.record_ai_usage(p_provider text, p_tokens bigint)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_total bigint;
begin
  insert into public.ai_usage as u (day, provider, tokens, requests)
  values ((now() at time zone 'utc')::date, p_provider, greatest(p_tokens, 0), 1)
  on conflict (day, provider) do update set tokens = u.tokens + excluded.tokens, requests = u.requests + 1;

  select coalesce(sum(u.tokens), 0) into v_total from public.ai_usage u where u.day = (now() at time zone 'utc')::date;
  return v_total;
end
$$;

create function public.ai_tokens_today() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.tokens), 0)::bigint from public.ai_usage u where u.day = (now() at time zone 'utc')::date
$$;

revoke all on function public.record_ai_usage(text, bigint) from public, anon, authenticated;
revoke all on function public.ai_tokens_today() from public, anon, authenticated;
grant execute on function public.record_ai_usage(text, bigint) to service_role;
grant execute on function public.ai_tokens_today() to service_role;
