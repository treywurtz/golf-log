-- Fairway Folio, upgrade 3: an ads on/off switch (starts OFF), app owners, Supporters
-- Run ONCE in Supabase → SQL Editor, after scripts 1 and 2. Running it twice is safe.
-- Then make yourself the owner with the line at the very bottom.

-- ============ App-wide settings: one row ============
create table if not exists public.app_settings (
  id          int primary key default 1 check (id = 1),
  ads_enabled boolean not null default false,
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "everyone signed in reads settings" on public.app_settings;
create policy "everyone signed in reads settings" on public.app_settings for select to authenticated using (true);
-- nobody writes it directly; owners use set_ads_enabled() below

-- ============ Owners: who can flip the switch in the app ============
create table if not exists public.app_owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_owners enable row level security;
drop policy if exists "see if you are an owner" on public.app_owners;
create policy "see if you are an owner" on public.app_owners for select to authenticated using (user_id = auth.uid());

create or replace function public.set_ads_enabled(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can change this';
  end if;
  update public.app_settings set ads_enabled = p_on, updated_at = now() where id = 1;
  return p_on;
end;
$$;

-- ============ Supporters never see ads ============
alter table public.profiles add column if not exists supporter boolean not null default false;
-- people can't set it directly (name and sharing defaults only)
revoke update on public.profiles from authenticated, anon;
grant update (name, share_golf, share_life) on public.profiles to authenticated;

-- Called by the app after the App Store confirms a Supporter purchase
create or replace function public.mark_supporter()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.profiles set supporter = true where id = auth.uid();
end;
$$;

revoke execute on function public.set_ads_enabled(boolean), public.mark_supporter() from public, anon;
grant execute on function public.set_ads_enabled(boolean), public.mark_supporter() to authenticated;

-- ============ Make yourself the owner ============
-- Change the email to the one you signed up with, then run just this line:
-- insert into public.app_owners (user_id) select id from auth.users where email = 'you@example.com' on conflict do nothing;
