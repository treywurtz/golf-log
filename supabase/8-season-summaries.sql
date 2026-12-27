-- Fairway Folio, upgrade 8: a summary of each golf season
-- Run ONCE in Supabase → SQL Editor, after scripts 1–7. Running it twice is safe.
-- At the end of the year the app asks "How was your golf season?" and keeps the answer here,
-- like the note Grandpa wrote at the end of every season. Only the person who wrote it can see it.
create table if not exists public.season_summaries (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year       int  not null check (year between 1900 and 2200),
  summary    text not null check (char_length(summary) between 1 and 3000),
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);
alter table public.season_summaries enable row level security;
drop policy if exists "own summaries: read" on public.season_summaries;
drop policy if exists "own summaries: add" on public.season_summaries;
drop policy if exists "own summaries: change" on public.season_summaries;
drop policy if exists "own summaries: remove" on public.season_summaries;
create policy "own summaries: read" on public.season_summaries for select to authenticated using (user_id = auth.uid());
create policy "own summaries: add" on public.season_summaries for insert to authenticated with check (user_id = auth.uid());
create policy "own summaries: change" on public.season_summaries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own summaries: remove" on public.season_summaries for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.season_summaries to authenticated;
