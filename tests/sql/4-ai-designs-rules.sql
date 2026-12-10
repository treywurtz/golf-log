\set ON_ERROR_STOP 0
\set QUIET 1
\pset tuples_only on
-- as Tom (not an owner)
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo T1 switch starts off for Tom:
select public.take_ai_design(10);
\echo T2 Tom cannot turn it on (error expected):
select public.set_ai_designs(true);
\echo T3 Tom cannot refund (permission denied expected):
select public.refund_ai_design('22222222-2222-2222-2222-222222222222');
\echo T4 Tom cannot read usage (permission denied or 0):
select count(*) from public.ai_usage;
reset role;
-- Trey (owner) turns it on
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo T5 owner turns on:
select public.set_ai_designs(true);
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo T6 Tom takes 10 then the 11th is refused:
select string_agg((public.take_ai_design(10))->>'ok', ',') from generate_series(1,11);
\echo T7 asking for a bigger limit is capped at 25:
select (public.take_ai_design(1000))->>'used';
\echo T8 Tom saves a look:
insert into public.custom_looks (name, recipe) values ('Augusta', '{"paper":"#FFFFFF"}');
select count(*) from public.custom_looks;
\echo T9 Tom cannot save a look as Trey (error expected):
insert into public.custom_looks (user_id, name, recipe) values ('11111111-1111-1111-1111-111111111111','x','{}');
\echo T10 21st look refused:
insert into public.custom_looks (name, recipe) select 'L'||g, '{}' from generate_series(2,20) g;
insert into public.custom_looks (name, recipe) values ('one too many', '{}');
select count(*) from public.custom_looks;
\echo T11 recipe must be an object:
insert into public.custom_looks (name, recipe) values ('bad', '[1,2]');
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo T12 Trey sees none of Toms looks:
select count(*) from public.custom_looks;
\echo T13 Trey cannot delete Toms looks:
delete from public.custom_looks; 
reset role;
select 'T13b tom still has', count(*) from public.custom_looks where user_id='22222222-2222-2222-2222-222222222222';
set role service_role;
\echo T14 server refund works:
select public.refund_ai_design('22222222-2222-2222-2222-222222222222');
reset role;
select 'T14b used now', used from public.ai_usage where user_id='22222222-2222-2222-2222-222222222222';
