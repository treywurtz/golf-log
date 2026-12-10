\set ON_ERROR_STOP 0
insert into auth.users (id,email,raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','trey@x.com','{"name":"Trey"}'),
 ('22222222-2222-2222-2222-222222222222','tom@x.com','{"name":"Tom"}'),
 ('33333333-3333-3333-3333-333333333333','stranger@x.com','{}');
select 'profiles', name, length(code) from profiles order by name;

-- act as Trey
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into rounds (id,date,course,total,note) values ('a0000000-0000-0000-0000-000000000001','2026-12-01','Devou Park',86,'Birdie on 7');
insert into rounds (id,date,course,total,private) values ('a0000000-0000-0000-0000-000000000002','2026-12-02','Secret Course',99,true);
-- try to write a round as Tom: must fail
insert into rounds (id,user_id,date,course) values ('a0000000-0000-0000-0000-000000000003','22222222-2222-2222-2222-222222222222','2026-12-03','Forged');
select 'trey sees profiles', count(*) from profiles;
-- try to change own friend code: must fail
update profiles set code='AAAAAA';
update profiles set name='Trey B' returning 'renamed', name;
select 'bad code', add_friend('ZZZZZZ');
reset role;
select code from profiles where name='Tom' \gset
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select 'self', add_friend((select code from profiles where id=auth.uid()));
select 'send to tom', add_friend(lower(:'code'));
select 'send again', add_friend(:'code');

-- act as Tom: before accepting he can't see Trey's rounds
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'tom sees before accept', count(*) from rounds;
select 'tom list', name, status, incoming from list_friends();
select respond_friend('11111111-1111-1111-1111-111111111111', true);
select 'tom sees after accept', course from rounds order by course;
-- Tom tries to edit/delete Trey's round: no rows affected
update rounds set total=60 where course='Devou Park';
delete from rounds where course='Devou Park';

-- stranger can't see anything and can't accept on someone's behalf
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select 'stranger sees rounds', count(*) from rounds;
select 'stranger friendships', count(*) from friendships;

-- anon can't call friend functions
reset role; set role anon;
select add_friend('X');
reset role;
select 'devou total still', total from rounds where course='Devou Park';

-- Trey removes Tom: Tom loses access
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select remove_friend('22222222-2222-2222-2222-222222222222');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'tom sees after removal', count(*) from rounds;
