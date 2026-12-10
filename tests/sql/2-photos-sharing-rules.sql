\set ON_ERROR_STOP 0
insert into auth.users (id,email,raw_user_meta_data) values
 ('22222222-2222-2222-2222-222222222222','tom@x.com','{"name":"Tom"}'),
 ('33333333-3333-3333-3333-333333333333','x@x.com','{"name":"Stranger"}');
select 'defaults', name, share_golf, share_life from profiles order by name;
-- Trey and Tom become friends
select code as tomcode from profiles where name='Tom' \gset
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select add_friend(:'tomcode');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select respond_friend('11111111-1111-1111-1111-111111111111', true);

-- Trey: a life event (private), and photos on his shared golf round and his life event
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into entries (id,date,kind,title,place,private) values ('b0000000-0000-0000-0000-000000000001','2026-12-05','life','Drew''s wedding','Cincinnati',true);
select 'life event without title (should fail)';
insert into entries (id,date,kind,private) values ('b0000000-0000-0000-0000-000000000002','2026-12-05','life',true);
insert into photos (id,entry_id,path,thumb_path) values
 ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/a1/p1.jpg','11111111-1111-1111-1111-111111111111/a1/p1_t.jpg'),
 ('c0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/b1/p2.jpg','11111111-1111-1111-1111-111111111111/b1/p2_t.jpg');
insert into storage.objects (bucket_id,name) values ('photos','11111111-1111-1111-1111-111111111111/a1/p1.jpg'),('photos','11111111-1111-1111-1111-111111111111/a1/p1_t.jpg'),('photos','11111111-1111-1111-1111-111111111111/b1/p2.jpg'),('photos','11111111-1111-1111-1111-111111111111/b1/p2_t.jpg');
select 'trey sees own files', count(*) from storage.objects;
select 'trey changes his defaults'; update profiles set share_life = true where id = auth.uid() returning share_life;
update profiles set share_life = false where id = auth.uid();

-- Tom (friend)
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'tom sees entries', string_agg(coalesce(course,title), ', ') from entries;
select 'tom sees photo rows', count(*) from photos;
select 'tom sees files', string_agg(name, ', ') from storage.objects;
select 'tom: upload into trey folder (should fail)';
insert into storage.objects (bucket_id,name) values ('photos','11111111-1111-1111-1111-111111111111/a1/evil.jpg');
select 'tom: photo row on trey entry (should fail)';
insert into photos (id,entry_id,path,thumb_path) values ('c0000000-0000-0000-0000-000000000009','a0000000-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222/x.jpg','22222222-2222-2222-2222-222222222222/x_t.jpg');
select 'tom: delete trey files (0 rows)'; delete from storage.objects where name like '1111%';

-- Stranger
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select 'stranger sees', (select count(*) from entries), (select count(*) from photos), (select count(*) from storage.objects);

-- Trey shares all life events
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select 'share all life events, changed:', set_category_sharing('life', true);
select 'again, changed:', set_category_sharing('life', true);
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'tom now sees', string_agg(coalesce(course,title), ', ' order by coalesce(course,title)) from entries;
select 'tom now sees files', count(*) from storage.objects;

-- photo limit
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into photos (id,entry_id,path,thumb_path) select gen_random_uuid(),'a0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/a1/n'||g||'.jpg','11111111-1111-1111-1111-111111111111/a1/n'||g||'_t.jpg' from generate_series(1,5) g;
select 'photos on round', count(*) from photos where entry_id='a0000000-0000-0000-0000-000000000001';
select '7th photo (should fail)';
insert into photos (id,entry_id,path,thumb_path) values (gen_random_uuid(),'a0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/a1/z.jpg','11111111-1111-1111-1111-111111111111/a1/z_t.jpg');
-- deleting an entry removes its photo rows
delete from entries where id='a0000000-0000-0000-0000-000000000001';
select 'photo rows left', count(*) from photos;
