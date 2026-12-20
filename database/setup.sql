-- Only the restricted RPC below is reachable through the Data API.
create schema if not exists academy_private;
revoke all on schema academy_private from public, anon, authenticated;

create table if not exists academy_private.people (
  id uuid primary key default gen_random_uuid(),
  key_hash bytea not null unique,
  name text not null check(length(name) between 1 and 46),
  academy text not null check(academy in ('Sligo','Mayo','Letterkenny','Ballinasloe')),
  destinations text[] not null check(cardinality(destinations) between 1 and 3
    and not (academy=any(destinations))
    and destinations <@ array['Sligo','Mayo','Letterkenny','Ballinasloe']::text[]),
  cohort text not null check(length(cohort)<=42),
  note text not null check(length(note)<=180),
  updated bigint not null
);
create table if not exists academy_private.offers (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references academy_private.people on delete cascade,
  recipient uuid not null references academy_private.people on delete cascade,
  status text not null check(status in ('pending','accepted','declined','closed')),
  updated bigint not null,
  unique(sender,recipient), check(sender<>recipient)
);
create index if not exists incoming on academy_private.offers(recipient,status);
create table if not exists academy_private.bookmarks (
  owner uuid references academy_private.people on delete cascade,
  listing uuid references academy_private.people on delete cascade,
  primary key(owner,listing),check(owner<>listing)
);
create table if not exists academy_private.messages (
  id bigint generated always as identity primary key,
  thread uuid not null references academy_private.offers on delete cascade,
  author uuid not null references academy_private.people on delete cascade,
  body text not null check(length(body) between 1 and 1000),
  created bigint not null
);
create index if not exists thread_time on academy_private.messages(thread,id);
alter table academy_private.people enable row level security;
alter table academy_private.offers enable row level security;
alter table academy_private.bookmarks enable row level security;
alter table academy_private.messages enable row level security;
revoke all on all tables in schema academy_private from public, anon, authenticated;

create or replace function academy_private.card(p academy_private.people)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',p.id,'name',p.name,'academy',p.academy,
  'destinations',p.destinations,'cohort',p.cohort,'note',p.note,'updated',p.updated,'avatar',0)
$$;
revoke all on function academy_private.card(academy_private.people) from public,anon,authenticated;

create or replace function public.academy_swap(access_code text, command jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  verb text := coalesce(command->>'action','board');
  fingerprint bytea;
  mine uuid;
  target uuid;
  stamp bigint;
  dest text[];
  place text;
  year_group text;
  note_text text;
  nickname text;
  message_text text;
begin
  if access_code is null or access_code !~ '^[a-f0-9]{64}$' then
    raise exception 'Please enter a valid access code.';
  end if;
  if command is null or jsonb_typeof(command)<>'object' or length(command::text)>8192 then
    raise exception 'Invalid request.';
  end if;
  fingerprint:=sha256(convert_to(access_code,'UTF8'));
  -- A short transaction lock keeps two overlapping offers from both being accepted.
  if verb not in ('board','chat') then
    perform pg_advisory_xact_lock(16072181,782);
  end if;
  stamp:=floor(extract(epoch from clock_timestamp())*1000);
  select p.id into mine from academy_private.people p where p.key_hash=fingerprint;
  if mine is null and verb<>'profile' then raise exception 'No placement found for that code.'; end if;
  if command ? 'id' then target:=(command->>'id')::uuid; end if;
  if verb='profile' then
    place:=command->>'academy';
    nickname:=btrim(command->>'name');
    year_group:=btrim(coalesce(command->>'cohort',''));
    note_text:=btrim(coalesce(command->>'note',''));
    dest:=array(select jsonb_array_elements_text(command->'destinations'));
    if nickname is null or length(nickname) not between 1 and 46 or place is null
       or place not in ('Sligo','Mayo','Letterkenny','Ballinasloe')
       or length(year_group)>42 or length(note_text)>180
       or cardinality(dest) not between 1 and 3 or place=any(dest)
       or cardinality(dest)<>(select count(distinct d) from unnest(dest) d)
       or not dest <@ array['Sligo','Mayo','Letterkenny','Ballinasloe']::text[]
    then raise exception 'Check your name, academy and destinations.'; end if;
    if mine is null then
      insert into academy_private.people(key_hash,name,academy,destinations,cohort,note,updated)
      values(fingerprint,nickname,place,dest,year_group,note_text,stamp) returning id into mine;
    else
      if exists(select from academy_private.offers o where mine in(o.sender,o.recipient)
            and o.status in ('pending','accepted'))
        and exists(select from academy_private.people p where p.id=mine and
            (p.academy<>place or p.destinations<>dest or p.cohort<>year_group))
      then raise exception 'Resolve open requests before changing placement details.'; end if;
      update academy_private.people set name=nickname,academy=place,destinations=dest,
        cohort=year_group,note=note_text,updated=stamp where id=mine;
    end if;
  elsif verb='remove' then
    if exists(select from academy_private.offers where mine in(sender,recipient) and status='accepted')
    then raise exception 'End the swap before removing your placement.'; end if;
    delete from academy_private.people where id=mine;
    return '{"me":null,"listings":[],"offers":[],"saved":[]}'::jsonb;
  elsif verb='save' then
    insert into academy_private.bookmarks(owner,listing)
      select mine,p.id from academy_private.people p where p.id=target and p.id<>mine
        and not exists(select from academy_private.offers where p.id in(sender,recipient) and status='accepted')
      on conflict do nothing;
  elsif verb='unsave' then
    delete from academy_private.bookmarks where owner=mine and listing=target;
  elsif verb='request' then
    if not exists(select from academy_private.people a,academy_private.people b
      where a.id=mine and b.id=target and a.academy<>b.academy and b.updated=(command->>'version')::bigint)
      or exists(select from academy_private.offers o where
        (o.status='accepted' and (mine in(o.sender,o.recipient) or target in(o.sender,o.recipient))) or
        (o.sender=target and o.recipient=mine and o.status='pending') or
        (o.sender=mine and o.recipient=target and o.status in('pending','declined')))
    then raise exception 'This placement changed or a request already exists.'; end if;
    insert into academy_private.offers(sender,recipient,status,updated)
      values(mine,target,'pending',stamp)
      on conflict(sender,recipient) do update set id=gen_random_uuid(),status='pending',updated=stamp
      where academy_private.offers.status='closed';
  elsif verb='withdraw' then
    delete from academy_private.offers where id=target and sender=mine and status='pending';
    if not found then raise exception 'Only the sender can withdraw a pending request.'; end if;
  elsif verb='accept' or verb='decline' then
    update academy_private.offers set status=case when verb='accept' then 'accepted' else 'declined' end,
      updated=stamp where recipient=mine and id=target and status='pending';
    if not found then raise exception 'Only the recipient can answer a pending request.'; end if;
    if verb='accept' then
      update academy_private.offers other set status='closed',updated=stamp
        from academy_private.offers chosen where chosen.id=target and other.status='pending'
        and (other.sender in(chosen.sender,chosen.recipient) or other.recipient in(chosen.sender,chosen.recipient));
    end if;
  elsif verb='end' then
    delete from academy_private.offers where mine in(sender,recipient) and status='accepted' and id=target;
    if not found then raise exception 'This swap is no longer available.'; end if;
  elsif verb='message' or verb='chat' then
    if not exists(select from academy_private.offers where mine in(sender,recipient) and status='accepted' and id=target)
      then raise exception 'This conversation is unavailable.'; end if;
    if verb='message' then
      message_text:=btrim(command->>'body');
      if message_text is null or length(message_text) not between 1 and 1000 then raise exception 'Check your message length.'; end if;
      insert into academy_private.messages(thread,author,body,created) values(target,mine,message_text,stamp);
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'mine',m.author=mine,
      'body',m.body,'created',m.created) order by m.id) from academy_private.messages m where thread=target),'[]');
  elsif verb<>'board' then
    raise exception 'Unknown action.';
  end if;
  return jsonb_build_object(
    'me',(select academy_private.card(p) from academy_private.people p where p.id=mine),
    'listings',coalesce((select jsonb_agg(academy_private.card(p) order by p.updated desc) from academy_private.people p
      where p.id<>mine and not exists(select from academy_private.offers where status='accepted' and p.id in(sender,recipient))),'[]'),
    'saved',coalesce((select jsonb_agg(listing) from academy_private.bookmarks where owner=mine),'[]'),
    'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'incoming',o.recipient=mine,
      'other',academy_private.card(p),'status',o.status,'updated',o.updated) order by o.updated desc)
      from academy_private.offers o join academy_private.people p on p.id=case when o.sender=mine then o.recipient else o.sender end
      where mine in(o.sender,o.recipient)),'[]')
  );
end;
$$;
revoke all on function public.academy_swap(text,jsonb) from public;
grant execute on function public.academy_swap(text,jsonb) to anon,authenticated;
