-- Fairway Folio, upgrade 9: a switch for Posters & books
-- Run ONCE in Supabase → SQL Editor, after scripts 1–8. Running it twice is safe.
-- Starts OFF: Posters & books are hidden from everyone except app owners, who can keep working on them.
-- Turn it on in the app under Friends → Owner settings → Posters & books.
alter table public.app_settings add column if not exists posters boolean not null default false;

create or replace function public.set_posters(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_owners where user_id = auth.uid()) then
    raise exception 'Only the app owner can change this';
  end if;
  update public.app_settings set posters = p_on, updated_at = now() where id = 1;
  return p_on;
end;
$$;
revoke execute on function public.set_posters(boolean) from public, anon;
grant execute on function public.set_posters(boolean) to authenticated;
