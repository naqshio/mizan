-- 0011: AI-free fallback matching with pg_trgm, used when the AI budget is paused (R8.3).
create function public.trigram_claims(q text, k integer default 5)
returns table (claim_id uuid, slug text, similarity real)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, extensions.similarity(c.claim_text, q)
    from public.verified_claims c
   where c.status = 'published'
     and extensions.similarity(c.claim_text, q) >= 0.3
   order by extensions.similarity(c.claim_text, q) desc
   limit least(greatest(k, 1), 10)
$$;
revoke all on function public.trigram_claims(text, integer) from public;
grant execute on function public.trigram_claims(text, integer) to anon, authenticated, service_role;
