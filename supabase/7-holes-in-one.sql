-- Fairway Folio, upgrade 7: holes-in-one
-- Run ONCE in Supabase → SQL Editor, after scripts 1–6. Running it twice is safe.
-- A round can be marked as a hole-in-one; posters made in "The Original" look show them.
alter table public.entries add column if not exists ace boolean not null default false;

-- Only golf rounds can be holes-in-one.
alter table public.entries drop constraint if exists entries_ace_golf;
alter table public.entries add constraint entries_ace_golf check (not ace or kind = 'golf');
