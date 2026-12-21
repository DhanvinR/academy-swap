-- Only the restricted account and board functions are accessible to clients.
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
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
alter table academy_private.people add column if not exists contact_method text not null default 'In-app chat';
alter table academy_private.people add column if not exists contact_value text not null default '';

create table if not exists academy_private.accounts (
  owner_hash bytea primary key default sha256(extensions.gen_random_bytes(32)),
  username text not null unique check(username ~ '^[a-z0-9_][a-z0-9_.-]{2,31}$'),
  verifier text not null,
  failures int not null default 0,
  retry_after timestamptz
);
create table if not exists academy_private.sessions (
  token_hash bytea primary key,
  account bytea not null references academy_private.accounts on delete cascade,
  expires timestamptz not null default (now()+interval '7 days')
);
create index if not exists by_account on academy_private.sessions(account);
create index if not exists by_expiry on academy_private.sessions(expires);
alter table academy_private.accounts enable row level security;
alter table academy_private.sessions enable row level security;
revoke all on all tables in schema academy_private from public, anon, authenticated;

-- Disable the earlier device-code endpoint even on an in-place upgrade.
do $$ begin
  if to_regprocedure('public.academy_swap(text,jsonb)') is not null then
    revoke all on function public.academy_swap(text,jsonb) from public,anon,authenticated;
  end if;
end $$;

create or replace function public.academy_auth(mode text,handle text,credential text,legacy text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uname text:=lower(btrim(handle));
  acc academy_private.accounts%rowtype;
  old_owner bytea;
  session_id text;
begin
  if uname is null or uname !~ '^[a-z0-9_][a-z0-9_.-]{2,31}$' or
     credential is null or credential !~ '^[a-f0-9]{64}$' or mode is null or mode not in('register','login')
    then raise exception 'Check your username and password.'; end if;
  if mode='register' then
    -- A device with an existing listing can move it to an account once.
    if legacy ~ '^[a-f0-9]{64}$' then
      select p.key_hash into old_owner from academy_private.people p
      where p.key_hash=sha256(convert_to(legacy,'UTF8'))
      and not exists(select from academy_private.accounts a where a.owner_hash=p.key_hash);
    end if;
    insert into academy_private.accounts(owner_hash,username,verifier)
      values(coalesce(old_owner,sha256(extensions.gen_random_bytes(32))),uname,
             extensions.crypt(credential,extensions.gen_salt('bf',10)))
      on conflict do nothing returning * into acc;
    if not found then raise exception 'That username is taken. Try another or sign in.'; end if;
  else
    select * into acc from academy_private.accounts where username=uname for update;
    if acc.retry_after>now() then
      return jsonb_build_object('error','Too many attempts. Try again in a few minutes.');
    end if;
    if acc.owner_hash is null or extensions.crypt(credential,acc.verifier)<>acc.verifier then
      update academy_private.accounts set failures=case when failures>=4 then 0 else failures+1 end,
        retry_after=case when failures>=4 then now()+interval '5 minutes' end
        where owner_hash=acc.owner_hash;
      return jsonb_build_object('error','Username or password is incorrect.');
    end if;
    update academy_private.accounts set failures=0,retry_after=null where owner_hash=acc.owner_hash;
  end if;
  delete from academy_private.sessions where expires<=now();
  session_id:=encode(extensions.gen_random_bytes(32),'hex');
  insert into academy_private.sessions(token_hash,account) values(sha256(convert_to(session_id,'UTF8')),acc.owner_hash);
  return jsonb_build_object('session',session_id,'username',uname);
end;
$$;
revoke all on function public.academy_auth(text,text,text,text) from public;
grant execute on function public.academy_auth(text,text,text,text) to anon,authenticated;

create or replace function academy_private.card(p academy_private.people)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',p.id,'name',p.name,'academy',p.academy,
  'destinations',p.destinations,'contactMethod',p.contact_method,'updated',p.updated)
$$;
revoke all on function academy_private.card(academy_private.people) from public,anon,authenticated;

create or replace function public.academy_board(session_token text, command jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  verb text := coalesce(command->>'action','board');
  fingerprint bytea;
  mine uuid;
  target uuid;
  stamp bigint;
  dest text[];
  place text;
  uname text;
  method text;
  detail text;
  session_digest bytea;
  nickname text;
  message_text text;
begin
  if command is null or jsonb_typeof(command)<>'object' or length(command::text)>8192 then
    raise exception 'Invalid request.';
  end if;
  if session_token is null or session_token !~ '^[a-f0-9]{64}$' then raise exception 'Please sign in again.'; end if;
  session_digest:=sha256(convert_to(session_token,'UTF8'));
  -- A short transaction lock keeps two overlapping offers from both being accepted.
  if verb not in ('board','chat') then
    perform pg_advisory_xact_lock(16072181,782);
  end if;
  select a.owner_hash,a.username into fingerprint,uname from academy_private.accounts a
    join academy_private.sessions s on s.account=a.owner_hash where s.token_hash=session_digest and s.expires>now();
  if not found then raise exception 'Please sign in again.'; end if;
  if verb='logout' then
    delete from academy_private.sessions where token_hash=session_digest;
    return '{}'::jsonb;
  end if;
  stamp:=floor(extract(epoch from clock_timestamp())*1000);
  select p.id into mine from academy_private.people p where p.key_hash=fingerprint;
  if verb='delete_account' then
    if mine is not null then raise exception 'Remove your placement first.'; end if;
    delete from academy_private.accounts where owner_hash=fingerprint;
    return '{}'::jsonb;
  end if;
  if mine is null and verb not in ('profile','board') then raise exception 'Add a placement first.'; end if;
  if command ? 'id' then target:=(command->>'id')::uuid; end if;
  if verb='profile' then
    place:=command->>'academy';
    nickname:=btrim(command->>'name');
    method:=command->>'contactMethod';
    detail:=btrim(coalesce(command->>'contact',''));
    if method is null or length(detail)>160 or detail ~ '[[:cntrl:]]' or not (
      (method='In-app chat' and detail='') or
      (method='WhatsApp' and detail ~ '^[+0-9][0-9 ()-]{6,28}$' and length(regexp_replace(detail,'[^0-9]','','g')) between 7 and 15) or
      (method='Instagram' and detail ~ '^@?[A-Za-z0-9_.]{1,30}$') or
      (method='Email' and detail ~ '^[^@[:space:]?&#]+@[^@[:space:]?&#]+[.][^@[:space:]?&#]+$')
    ) then raise exception 'Check the details for your preferred contact method.'; end if;
    dest:=array(select jsonb_array_elements_text(command->'destinations'));
    if nickname is null or length(nickname) not between 1 and 46 or place is null
       or place not in ('Sligo','Mayo','Letterkenny','Ballinasloe')
       or nickname ~ '[[:cntrl:]]'
       or cardinality(dest) not between 1 and 3 or place=any(dest)
       or cardinality(dest)<>(select count(distinct d) from unnest(dest) d)
       or not dest <@ array['Sligo','Mayo','Letterkenny','Ballinasloe']::text[]
    then raise exception 'Check your name, academy and destinations.'; end if;
    if mine is null then
      insert into academy_private.people(key_hash,name,academy,destinations,cohort,note,contact_method,contact_value,updated)
      values(fingerprint,nickname,place,dest,'','',method,detail,stamp) returning id into mine;
    else
      if exists(select from academy_private.offers o where mine in(o.sender,o.recipient)
            and o.status in ('pending','accepted'))
        and exists(select from academy_private.people p where p.id=mine and
            (p.academy<>place or p.destinations<>dest))
      then raise exception 'Resolve open requests before changing placement details.'; end if;
      update academy_private.people set name=nickname,academy=place,destinations=dest,
        contact_method=method,contact_value=detail,updated=stamp where id=mine;
    end if;
  elsif verb='remove' then
    if exists(select from academy_private.offers where mine in(sender,recipient) and status='accepted')
    then raise exception 'End the swap before removing your placement.'; end if;
    delete from academy_private.people where id=mine;
    mine:=null;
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
    'username',uname,
    'me',(select academy_private.card(p)||jsonb_build_object('contact',p.contact_value) from academy_private.people p where p.id=mine),
    'listings',coalesce((select jsonb_agg(academy_private.card(p) order by p.updated desc) from academy_private.people p
      where p.id<>mine and not exists(select from academy_private.offers where status='accepted' and p.id in(sender,recipient))),'[]'),
    'saved',coalesce((select jsonb_agg(listing) from academy_private.bookmarks where owner=mine),'[]'),
    'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'incoming',o.recipient=mine,
      'other',academy_private.card(p)||case when o.status='accepted' then jsonb_build_object('contact',p.contact_value)
        else '{}'::jsonb end,'status',o.status,'updated',o.updated) order by o.updated desc)
      from academy_private.offers o join academy_private.people p on p.id=case when o.sender=mine then o.recipient else o.sender end
      where mine in(o.sender,o.recipient)),'[]')
  );
end;
$$;
revoke all on function public.academy_board(text,jsonb) from public;
grant execute on function public.academy_board(text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
