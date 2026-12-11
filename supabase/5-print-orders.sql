-- Fairway Folio, upgrade 5: ordering printed posters (starts OFF)
-- Run ONCE in Supabase → SQL Editor, after scripts 1–4. Running it twice is safe.
-- How it works: the person pays with Stripe, then Gelato prints and ships the PDF the app made.
-- The money side runs in the Edge Functions print-order and stripe-webhook (see README).

-- ============ The switch (owners flip it in the app) ============
alter table public.app_settings add column if not exists print_orders boolean not null default false;

create or replace function public.set_print_orders(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can change this';
  end if;
  update public.app_settings set print_orders = p_on, updated_at = now() where id = 1;
  return p_on;
end;
$$;
revoke execute on function public.set_print_orders(boolean) from public, anon;
grant execute on function public.set_print_orders(boolean) to authenticated;

-- ============ What can be ordered, and for how much ============
-- Fill in gelato_uid from your Gelato dashboard (product catalog), set your price,
-- then set active = true. Prices are in cents and include shipping in the US.
create table if not exists public.print_products (
  key         text primary key,                 -- matches the app: poster-large, poster-medium, ...
  name        text not null,
  kind        text not null check (kind in ('poster', 'book')),
  gelato_uid  text not null default '',
  price_cents int  not null check (price_cents >= 100),
  bleed_mm    numeric not null default 4 check (bleed_mm between 0 and 10),
  active      boolean not null default false
);
insert into public.print_products (key, name, kind, price_cents) values
  ('poster-large',  'Poster, 24 × 18 in', 'poster', 4500),
  ('poster-medium', 'Poster, 16 × 12 in', 'poster', 3200)
on conflict (key) do nothing;

alter table public.print_products enable row level security;
drop policy if exists "everyone signed in sees products" on public.print_products;
create policy "everyone signed in sees products" on public.print_products for select to authenticated using (true);
grant select on public.print_products to authenticated;

-- ============ Orders: people see their own; only the server changes them ============
create table if not exists public.print_orders (
  id              uuid primary key,
  user_id         uuid not null references auth.users(id) on delete cascade,
  product         text not null references public.print_products(key),
  title           text not null default '' check (char_length(title) <= 80),
  pdf_path        text not null,
  price_cents     int  not null,
  ship_to         jsonb not null,
  status          text not null default 'awaiting_payment'
                  check (status in ('awaiting_payment', 'paid', 'sent_to_printer', 'shipped', 'problem', 'cancelled')),
  stripe_session  text,
  gelato_order_id text,
  problem         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists print_orders_user on public.print_orders (user_id, created_at desc);

alter table public.print_orders enable row level security;
drop policy if exists "see your own orders" on public.print_orders;
create policy "see your own orders" on public.print_orders for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.app_owners o where o.user_id = auth.uid())); -- owners see all, to fix problems
grant select on public.print_orders to authenticated;
-- no insert/update/delete for people: the Edge Functions use the service role

-- ============ Storage for the PDFs being printed ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prints', 'prints', false, 31457280, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 31457280, allowed_mime_types = array['application/pdf'];

drop policy if exists "prints: upload own" on storage.objects;
drop policy if exists "prints: read own" on storage.objects;
create policy "prints: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'prints' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "prints: read own" on storage.objects for select to authenticated
  using (bucket_id = 'prints' and (storage.foldername(name))[1] = auth.uid()::text);
