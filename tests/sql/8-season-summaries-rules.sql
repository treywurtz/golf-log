\set ON_ERROR_STOP 0
\pset tuples_only on
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo T1 Tom writes his 2026 season, then changes it:
insert into public.season_summaries (year, summary) values (2026, 'Broke 80 twice.');
insert into public.season_summaries (year, summary) values (2026, 'Broke 80 three times.') on conflict (user_id, year) do update set summary = excluded.summary, updated_at = now();
select 'tom 2026', summary from public.season_summaries;
\echo T2 Tom cannot write one for Trey (error expected):
insert into public.season_summaries (user_id, year, summary) values ('11111111-1111-1111-1111-111111111111', 2026, 'x');
\echo T3 an empty summary is refused (error expected):
insert into public.season_summaries (year, summary) values (2025, '');
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.season_summaries (year, summary) values (2026, 'Trey''s year.');
\echo T4 Trey (even a friend or the owner) sees only his own:
select 'trey sees', count(*), min(summary) from public.season_summaries;
\echo T5 Trey cannot change or remove Tom’s:
update public.season_summaries set summary = 'hacked' where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.season_summaries where user_id = '22222222-2222-2222-2222-222222222222';
reset role;
select 'tom still has', summary from public.season_summaries where user_id = '22222222-2222-2222-2222-222222222222';
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo T6 Tom removes his:
delete from public.season_summaries where year = 2026;
select 'tom left', count(*) from public.season_summaries;
reset role;
