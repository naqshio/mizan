-- 0013: Realtime for the scholar alert queue and public analytics refresh (R3.4).
-- postgres_changes respects RLS, so only scholars receive scholar_alerts events.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.scholar_alerts;
    alter publication supabase_realtime add table public.worker_runs;
  end if;
end
$$;
