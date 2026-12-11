-- Fairway Folio, upgrade 6: golf first. Life events hidden (switch), and asking people what they'd like next.
-- Run ONCE in Supabase → SQL Editor, after scripts 1–5. Running it twice is safe.

-- ============ Life events switch (starts OFF: the app is golf only) ============
-- Nothing is deleted. Turning it on brings life events back for everyone.
alter table public.app_settings add column if not exists life_events boolean not null default false;

create or replace function public.set_life_events(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can change this';
  end if;
  update public.app_settings set life_events = p_on, updated_at = now() where id = 1;
  return p_on;
end;
$$;
revoke execute on function public.set_life_events(boolean) from public, anon;
grant execute on function public.set_life_events(boolean) to authenticated;

-- ============ "Would you use Fairway Folio for more than golf?" ============
-- One answer per person; answering again replaces it.
create table if not exists public.interest_votes (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  life       boolean not null default false,
  sports     text[]  not null default '{}' check (cardinality(sports) <= 12),
  other      text    check (char_length(other) <= 60),
  just_golf  boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.interest_votes enable row level security;
drop policy if exists "own vote: read" on public.interest_votes;
drop policy if exists "own vote: add" on public.interest_votes;
drop policy if exists "own vote: change" on public.interest_votes;
create policy "own vote: read" on public.interest_votes for select to authenticated using (user_id = auth.uid());
create policy "own vote: add" on public.interest_votes for insert to authenticated with check (user_id = auth.uid());
create policy "own vote: change" on public.interest_votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.interest_votes to authenticated;

-- Totals for the owner (counts only, never who said what).
create or replace function public.interest_summary()
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can see this';
  end if;
  return json_build_object(
    'people',    (select count(*) from public.interest_votes),
    'life',      (select count(*) from public.interest_votes where life),
    'just_golf', (select count(*) from public.interest_votes where just_golf),
    'sports',    coalesce((select json_object_agg(s, n) from (
                   select s, count(*) as n from public.interest_votes, unnest(sports) as s group by s order by n desc) t), '{}'::json),
    'other',     coalesce((select json_agg(other order by updated_at desc) from (
                   select other, updated_at from public.interest_votes where coalesce(other, '') <> '' order by updated_at desc limit 20) t), '[]'::json)
  );
end;
$$;
revoke execute on function public.interest_summary() from public, anon;
grant execute on function public.interest_summary() to authenticated;

-- ============ Keep the free project awake ============
-- Supabase pauses free projects after a week with little database activity.
-- cron-job.org calls this once a day (see README: "Keeping Supabase awake"). It only returns the time.
create or replace function public.ping()
returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.ping() to anon, authenticated;
