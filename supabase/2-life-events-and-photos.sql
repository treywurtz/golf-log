-- Fairway Folio, upgrade 2: life events, photos, sharing defaults
-- Run this ONCE in Supabase → SQL Editor → New query → paste → Run, after setup.sql.
-- It keeps every round already logged. Running it twice is safe.

-- ============ Rounds become entries: golf or a life event ============

do $$
begin
  if to_regclass('public.entries') is null and to_regclass('public.rounds') is not null then
    alter table public.rounds rename to entries;
  end if;
end $$;

alter table public.entries add column if not exists kind  text not null default 'golf';
alter table public.entries add column if not exists title text;   -- a life event's title
alter table public.entries add column if not exists place text;   -- a life event's "where"
alter table public.entries alter column course drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entries_kind_valid') then
    alter table public.entries add constraint entries_kind_valid check (kind in ('golf', 'life'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_kind_fields') then
    alter table public.entries add constraint entries_kind_fields check (
      (kind = 'golf' and course is not null) or
      (kind = 'life' and title is not null and char_length(title) between 1 and 120)
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_place_len') then
    alter table public.entries add constraint entries_place_len check (char_length(place) <= 200);
  end if;
end $$;

create index if not exists entries_user_kind on public.entries (user_id, kind, date desc);

-- ============ Sharing defaults, one per category ============
-- Golf rounds start shared with friends; life events start private.

alter table public.profiles add column if not exists share_golf boolean not null default true;
alter table public.profiles add column if not exists share_life boolean not null default false;
revoke update on public.profiles from authenticated, anon;
grant update (name, share_golf, share_life) on public.profiles to authenticated;

-- Share or hide every entry of one category at once. Returns how many changed.
create or replace function public.set_category_sharing(p_kind text, p_share boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.entries set private = not p_share
    where user_id = auth.uid() and kind = p_kind and private = p_share;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ============ Photos ============

create table if not exists public.photos (
  id         uuid primary key,
  entry_id   uuid not null references public.entries(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path       text not null,   -- the photo, in the "photos" storage bucket
  thumb_path text not null,   -- a small copy for lists and the friends' feed
  width      int,
  height     int,
  position   int not null default 0,
  created_at timestamptz not null default now(),
  -- a photo row can only point at files in its owner's own folder
  check (path like user_id::text || '/%' and thumb_path like user_id::text || '/%')
);
create index if not exists photos_entry on public.photos (entry_id, position);

alter table public.photos enable row level security;

-- Same privacy as the entry: yours, or a friend's entry that's shared
drop policy if exists "see own and friends photos" on public.photos;
create policy "see own and friends photos" on public.photos for select to authenticated using (
  user_id = auth.uid() or exists (
    select 1 from public.entries e
    where e.id = entry_id and not e.private and public.are_friends(auth.uid(), e.user_id)
  )
);
drop policy if exists "add photos to own entries" on public.photos;
create policy "add photos to own entries" on public.photos for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.entries e where e.id = entry_id and e.user_id = auth.uid())
);
drop policy if exists "delete own photos" on public.photos;
create policy "delete own photos" on public.photos for delete to authenticated using (user_id = auth.uid());

-- At most 6 photos per entry
create or replace function public.photos_limit()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.photos where entry_id = new.entry_id) >= 6 then
    raise exception 'An entry can have at most 6 photos';
  end if;
  return new;
end;
$$;
drop trigger if exists photos_limit on public.photos;
create trigger photos_limit before insert on public.photos for each row execute function public.photos_limit();

-- The storage bucket: private, JPEG only, 5 MB per file at most
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Files live under <your user id>/... ; you manage your own folder
drop policy if exists "photos: upload own" on storage.objects;
create policy "photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: replace own" on storage.objects;
create policy "photos: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: delete own" on storage.objects;
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
-- You can open your own files, and a friend's only when the entry they belong to is shared
drop policy if exists "photos: open own and shared" on storage.objects;
create policy "photos: open own and shared" on storage.objects for select to authenticated using (
  bucket_id = 'photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.photos p join public.entries e on e.id = p.entry_id
      where (p.path = storage.objects.name or p.thumb_path = storage.objects.name)
        and not e.private and public.are_friends(auth.uid(), e.user_id)
    )
  )
);

revoke execute on function public.set_category_sharing(text, boolean) from public, anon;
grant execute on function public.set_category_sharing(text, boolean) to authenticated;
