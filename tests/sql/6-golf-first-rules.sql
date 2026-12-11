\set ON_ERROR_STOP 0
\pset tuples_only on
select 'starts golf only', life_events from public.app_settings;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo T1 Tom cannot turn life events on (error expected):
select public.set_life_events(true);
\echo T2 Tom votes, then changes his vote:
insert into public.interest_votes (life, sports, other) values (true, '{"Disc golf","Pickleball"}', 'Darts');
insert into public.interest_votes (life, sports) values (false, '{"Disc golf"}') on conflict (user_id) do update set life = excluded.life, sports = excluded.sports, other = null, updated_at = now();
select 'tom vote', life, sports, other from public.interest_votes;
\echo T3 Tom cannot vote as Trey (error expected):
insert into public.interest_votes (user_id, life) values ('11111111-1111-1111-1111-111111111111', true);
\echo T4 Tom cannot see totals (error expected):
select public.interest_summary();
reset role;
set role authenticated; set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
insert into public.interest_votes (life, sports, other) values (true, '{"Disc golf","Tennis"}', 'Bowling league');
select 'stranger sees only own', count(*) from public.interest_votes;
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.interest_votes (just_golf) values (true);
\echo T5 owner sees totals only:
select public.interest_summary();
select 'owner flips life on', public.set_life_events(true);
select 'owner flips life off', public.set_life_events(false);
reset role;
