-- Fairway Folio, upgrade 4: AI-designed looks for posters and books (starts OFF)
-- Run ONCE in Supabase → SQL Editor, after scripts 1–3. Running it twice is safe.
-- The AI itself runs in the Edge Function in supabase/functions/design-look (see README).

-- ============ The switch (owners flip it in the app) ============
alter table public.app_settings add column if not exists ai_designs boolean not null default false;

create or replace function public.set_ai_designs(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can change this';
  end if;
  update public.app_settings set ai_designs = p_on, updated_at = now() where id = 1;
  return p_on;
end;
$$;

-- ============ Saved looks: each person's own, private ============
create table if not exists public.custom_looks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  prompt     text check (char_length(prompt) <= 300),
  recipe     jsonb not null check (jsonb_typeof(recipe) = 'object' and pg_column_size(recipe) < 4000),
  created_at timestamptz not null default now()
);
create index if not exists custom_looks_user on public.custom_looks (user_id, created_at desc);

alter table public.custom_looks enable row level security;
drop policy if exists "own looks: read" on public.custom_looks;
drop policy if exists "own looks: add" on public.custom_looks;
drop policy if exists "own looks: delete" on public.custom_looks;
create policy "own looks: read" on public.custom_looks for select to authenticated using (user_id = auth.uid());
create policy "own looks: add" on public.custom_looks for insert to authenticated with check (user_id = auth.uid());
create policy "own looks: delete" on public.custom_looks for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.custom_looks to authenticated;

-- At most 20 saved looks each
create or replace function public.custom_looks_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.custom_looks where user_id = new.user_id) >= 20 then
    raise exception 'You can keep up to 20 looks. Delete one first.';
  end if;
  return new;
end;
$$;
drop trigger if exists custom_looks_limit on public.custom_looks;
create trigger custom_looks_limit before insert on public.custom_looks for each row execute function public.custom_looks_limit();

-- ============ Daily limit, so nobody can run up the AI bill ============
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default current_date,
  used    int  not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
-- no policies: only the function below touches it

-- Called by the Edge Function with the person's own sign-in. Uses up one design
-- for today and says whether they had one left. Also checks the switch.
-- The daily limit is the 10 below; change it here.
drop function if exists public.take_ai_design(int);
drop function if exists public.take_ai_design();
create or replace function public.take_ai_design()
returns json language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not (select ai_designs from public.app_settings where id = 1) then
    return json_build_object('ok', false, 'reason', 'off');
  end if;
  insert into public.ai_usage (user_id, day, used) values (auth.uid(), current_date, 0)
    on conflict (user_id, day) do nothing;
  update public.ai_usage set used = used + 1
    where user_id = auth.uid() and day = current_date and used < 10
    returning used into n;
  if n is null then return json_build_object('ok', false, 'reason', 'limit'); end if;
  return json_build_object('ok', true, 'used', n);
end;
$$;

-- Gives a design back if the AI call failed, so a hiccup doesn't cost one.
-- Only the Edge Function (service role) can call it; people can't reset their own count.
drop function if exists public.refund_ai_design();
create or replace function public.refund_ai_design(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ai_usage set used = greatest(used - 1, 0) where user_id = p_user and day = current_date;
end;
$$;

revoke execute on function public.set_ai_designs(boolean), public.take_ai_design() from public, anon;
grant execute on function public.set_ai_designs(boolean), public.take_ai_design() to authenticated;
revoke execute on function public.refund_ai_design(uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_design(uuid) to service_role;
