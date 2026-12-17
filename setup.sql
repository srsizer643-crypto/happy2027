-- setup.sql | ظرف نص الليل | آمن تشغّله أكتر من مرة
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.secrets(
  id boolean primary key default true check (id), salt text not null);
insert into private.secrets(salt) values (extensions.gen_salt('bf',10))
  on conflict (id) do nothing;

create table if not exists private.messages(
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  recipient_name text not null check (char_length(recipient_name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 600),
  design smallint not null check (design between 1 and 5),
  lookup_hash text not null unique,
  created_at timestamptz not null default now());
create table if not exists private.tickets(
  message_id uuid primary key references private.messages(id) on delete cascade,
  token uuid not null unique,
  expires_at timestamptz not null,
  window_start timestamptz not null default now(),
  used int not null default 0);
create table if not exists private.attempts(
  bucket text not null, at timestamptz not null default now());
create index if not exists attempts_idx on private.attempts(bucket, at);

alter table private.secrets enable row level security;
alter table private.messages enable row level security;
alter table private.tickets enable row level security;
alter table private.attempts enable row level security;

create or replace function private.clean(t text) returns text
language sql immutable set search_path='' as $$
  select translate(regexp_replace(normalize(coalesce(t,''), NFKC),
    E'[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]','','g'),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789') $$;

create or replace function private.name_key(t text) returns text
language sql immutable set search_path='' as $$
  select btrim(regexp_replace(translate(lower(private.clean(t)),
    'أإآٱىة','ااااي'||'ه'), '\s+', ' ', 'g')) $$;

create or replace function private.code_key(t text) returns text
language sql immutable set search_path='' as $$
  select upper(regexp_replace(private.clean(t), '[\s_-]', '', 'g')) $$;

create or replace function private.lookup(p_name text, p_code text) returns text
language sql stable set search_path='' as $$
  select extensions.crypt(encode(sha256(convert_to(
    private.name_key(p_name)||chr(31)||private.code_key(p_code),'UTF8')),'base64'), s.salt)
  from private.secrets s $$;

create or replace function private.weak_code(p_name text, p_code text) returns boolean
language sql immutable set search_path='' as $$
  select length(c) < 8 or length(c) > 40
    or c ~ '^[0-9]+$' or c ~ '^(.)\1+$'
    or strpos('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', c) > 0
    or strpos('ZYXWVUTSRQPONMLKJIHGFEDCBA9876543210', c) > 0
    or c ~ '^(2026|2027)\D+$' or c ~ '^\D+(2026|2027)$'
    or c in ('PASSWORD','PASSWORD1','QWERTYUI','QWERTY123','ABCD1234','1234ABCD','HAPPYNEWYEAR','ASDFGHJK')
    or (length(n) >= 3 and strpos(private.name_key(c), n) > 0)
  from (select private.code_key(p_code) c,
               replace(private.name_key(p_name),' ','') n) x $$;

create or replace function private.add_message(
  p_recipient text, p_code text, p_sender text, p_body text, p_design int)
returns text language plpgsql set search_path='' as $$
declare
  r text := btrim(coalesce(p_recipient,''), E' \n\r\t');
  s text := btrim(coalesce(p_sender,''), E' \n\r\t');
  b text := btrim(coalesce(p_body,''), E' \n\r\t');
  h text;
begin
  if char_length(r) not between 1 and 40 or char_length(s) not between 1 and 40
     or char_length(b) not between 1 and 600
     or p_design is null or p_design not between 1 and 5
     or private.name_key(r) = '' then return 'invalid_input'; end if;
  if char_length(coalesce(p_code,'')) > 64 or private.weak_code(r, p_code) then
    return 'weak_code'; end if;
  h := private.lookup(r, p_code);
  insert into private.messages(sender_name,recipient_name,body,design,lookup_hash)
    values (s,r,b,p_design,h) on conflict (lookup_hash) do nothing;
  if not found then return 'code_taken'; end if;
  return 'ok';
end $$;

create or replace function public.open_message(p_name text, p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  hdr json := nullif(current_setting('request.headers', true), '')::json;
  ib text; nb text; h text; tk uuid; rem int;
  m private.messages%rowtype;
begin
  if p_name is null or p_code is null or char_length(p_name) > 40
     or char_length(p_code) > 64 then
    return jsonb_build_object('ok',false,'error','invalid_input'); end if;
  ib := 'i:'||md5(coalesce(hdr->>'cf-connecting-ip',
                           split_part(hdr->>'x-forwarded-for',',',1), 'local'));
  nb := 'n:'||md5(private.name_key(p_name));
  perform pg_advisory_xact_lock(hashtext(ib));
  delete from private.attempts where at < now() - interval '1 day';
  if (select count(*) from private.attempts where bucket=ib and at > now()-interval '15 minutes') >= 5
  or (select count(*) from private.attempts where bucket=nb and at > now()-interval '15 minutes') >= 30
  then return jsonb_build_object('ok',false,'error','too_many_attempts'); end if;

  h := private.lookup(p_name, p_code);
  select * into m from private.messages where lookup_hash = h;
  if not found then
    insert into private.attempts(bucket) values (ib), (nb);
    return jsonb_build_object('ok',false,'error','not_found');
  end if;

  insert into private.tickets as k (message_id, token, expires_at)
  values (m.id, gen_random_uuid(), now()+interval '1 hour')
  on conflict (message_id) do update set
    token = excluded.token, expires_at = excluded.expires_at,
    used = case when k.window_start < now()-interval '1 day' then 0 else k.used end,
    window_start = case when k.window_start < now()-interval '1 day' then now() else k.window_start end
  returning k.token, greatest(10 - k.used, 0) into tk, rem;

  return jsonb_build_object('ok',true,'sender',m.sender_name,'recipient',m.recipient_name,
    'body',replace(m.body,'[اسم الصديق]',m.recipient_name),
    'design',m.design,'ticket',tk,'remaining',rem);
end $$;

create or replace function public.create_message(
  p_ticket uuid, p_recipient text, p_code text, p_sender text, p_body text, p_design int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k private.tickets%rowtype; res text;
begin
  select * into k from private.tickets
    where token = p_ticket and expires_at > now() for update;
  if not found then return jsonb_build_object('ok',false,'error','bad_ticket'); end if;
  if k.window_start <= now()-interval '1 day' then k.used := 0; k.window_start := now(); end if;
  if k.used >= 10 then return jsonb_build_object('ok',false,'error','limit_reached'); end if;
  if (select count(*) from private.messages where created_at > now()-interval '1 day') >= 1000 then
    return jsonb_build_object('ok',false,'error','busy'); end if;
  res := private.add_message(p_recipient,p_code,p_sender,p_body,p_design);
  if res in ('ok','code_taken') then k.used := k.used + 1; end if;
  update private.tickets set used=k.used, window_start=k.window_start
    where message_id = k.message_id;
  return jsonb_build_object('ok', res='ok', 'error', nullif(res,'ok'), 'remaining', 10-k.used);
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.open_message(text,text),
  public.create_message(uuid,text,text,text,text,int) from public;
grant execute on function public.open_message(text,text),
  public.create_message(uuid,text,text,text,text,int) to anon, authenticated;
notify pgrst, 'reload schema';
