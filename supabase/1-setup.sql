-- My Fairway Folio: database setup
-- Paste all of this into Supabase → SQL Editor → New query, then press Run. Run it once.

-- ============ Tables ============

-- One profile per person: the name friends see, and their friend code
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  code       text not null unique,
  created_at timestamptz not null default now()
);

-- Every round
create table if not exists public.rounds (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  course      text not null check (char_length(course) between 1 and 120),
  city        text,
  state       text,
  lat         double precision,
  lon         double precision,
  played_with text[] not null default '{}',
  front       int check (front between 1 and 150),
  back        int check (back between 1 and 150),
  total       int check (total between 1 and 300),
  note        text check (char_length(note) <= 4000),
  private     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists rounds_user_date on public.rounds (user_id, date desc);

-- Friend requests and friends
create table if not exists public.friendships (
  requester  uuid not null references auth.users(id) on delete cascade,
  addressee  uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- ============ Helpers ============

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

-- Make a profile (with a fresh friend code) for each new account
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c text;
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where code = c);
  end loop;
  insert into public.profiles (id, name, code)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), c);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists rounds_touch on public.rounds;
create trigger rounds_touch before update on public.rounds
  for each row execute function public.touch_updated_at();

-- ============ Who can see and change what ============

alter table public.profiles    enable row level security;
alter table public.rounds      enable row level security;
alter table public.friendships enable row level security;

drop policy if exists "see own profile" on public.profiles;
create policy "see own profile" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "rename own profile" on public.profiles;
create policy "rename own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Your rounds: you see them all; friends see the ones not marked private
drop policy if exists "see own and friends rounds" on public.rounds;
create policy "see own and friends rounds" on public.rounds for select to authenticated
  using (user_id = auth.uid() or (not private and public.are_friends(auth.uid(), user_id)));
drop policy if exists "add own rounds" on public.rounds;
create policy "add own rounds" on public.rounds for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own rounds" on public.rounds;
create policy "change own rounds" on public.rounds for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own rounds" on public.rounds;
create policy "delete own rounds" on public.rounds for delete to authenticated using (user_id = auth.uid());

drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));

-- Code can't change profile codes or ids directly
revoke update on public.profiles from authenticated, anon;
grant update (name) on public.profiles to authenticated;

-- ============ Friend actions ============

-- Send a request by friend code. Returns: sent, accepted, pending, already, self, not_found
create or replace function public.add_friend(friend_code text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them uuid;
  f public.friendships;
begin
  if me is null then raise exception 'not signed in'; end if;
  select id into them from public.profiles
    where code = upper(regexp_replace(friend_code, '[^A-Za-z0-9]', '', 'g'));
  if them is null then return 'not_found'; end if;
  if them = me then return 'self'; end if;
  select * into f from public.friendships
    where (requester = me and addressee = them) or (requester = them and addressee = me);
  if found then
    if f.status = 'accepted' then return 'already'; end if;
    if f.requester = them then
      update public.friendships set status = 'accepted' where requester = them and addressee = me;
      return 'accepted';
    end if;
    return 'pending';
  end if;
  insert into public.friendships (requester, addressee) values (me, them);
  return 'sent';
end;
$$;

-- Accept or decline a request someone sent you
create or replace function public.respond_friend(other uuid, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if accept then
    update public.friendships set status = 'accepted'
      where requester = other and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships
      where requester = other and addressee = auth.uid() and status = 'pending';
  end if;
end;
$$;

-- Remove a friend, or cancel a request you sent
create or replace function public.remove_friend(other uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.friendships
    where (requester = auth.uid() and addressee = other) or (requester = other and addressee = auth.uid());
end;
$$;

-- Your friends and requests, with names
create or replace function public.list_friends()
returns table (id uuid, name text, status text, incoming boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, f.status, (f.addressee = auth.uid()) as incoming
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee)
  order by f.status, lower(p.name);
$$;

-- Delete your own account, your rounds and your friendships, for good
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.add_friend(text), public.respond_friend(uuid, boolean),
  public.remove_friend(uuid), public.list_friends(), public.are_friends(uuid, uuid),
  public.delete_my_account() from public, anon;
grant execute on function public.add_friend(text), public.respond_friend(uuid, boolean),
  public.remove_friend(uuid), public.list_friends(), public.are_friends(uuid, uuid),
  public.delete_my_account() to authenticated;
