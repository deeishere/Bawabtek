-- Bawabtek — name + PIN sync
-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query → Run).
-- It is safe to run again: it only replaces the functions.
--
-- How it is protected:
--   * The tables have row-level security on and no policies, so the public
--     (anon) key cannot read or write them directly.
--   * The website only calls the functions below. Each one checks the PIN or
--     a per-device sign-in token before touching an account.
--   * PINs are stored as bcrypt hashes; device tokens as SHA-256 hashes.
--   * Five wrong PINs lock PIN sign-in for that name for 15 minutes.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.sync_accounts (
  name_key     text primary key,               -- lower-cased name, the login id
  name         text not null,                  -- name as the person typed it
  pin_hash     text not null,
  data         jsonb not null default '{}'::jsonb,
  version      bigint not null default 1,      -- +1 on every save
  fails        int not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.sync_sessions (
  token_hash text primary key,
  name_key   text not null references public.sync_accounts(name_key) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists sync_sessions_name_key on public.sync_sessions(name_key);

alter table public.sync_accounts enable row level security;
alter table public.sync_sessions enable row level security;
revoke all on public.sync_accounts, public.sync_sessions from anon, authenticated;

-- ---------- internal helpers (not callable from the website) ----------

create or replace function public._sync_key(p_name text) returns text
language sql immutable set search_path = public, extensions, pg_temp as $$
  select lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'))
$$;

create or replace function public._sync_hash(p_token text) returns text
language sql immutable set search_path = public, extensions, pg_temp as $$
  select encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- Returns why the notes can't be stored, or null when they are fine.
create or replace function public._sync_bad_data(p_data jsonb) returns text
language sql immutable set search_path = public, extensions, pg_temp as $$
  select case
    when p_data is null or jsonb_typeof(p_data) <> 'object' then 'bad_data'
    when length(p_data::text) > 400000 then 'too_big'
  end
$$;

-- Opens a session for an account and returns its token. Keeps the newest 20.
create or replace function public._sync_open(p_key text) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_token text := encode(gen_random_bytes(24), 'hex');
begin
  insert into sync_sessions(token_hash, name_key) values (_sync_hash(v_token), p_key);
  delete from sync_sessions s where s.name_key = p_key and s.token_hash not in (
    select token_hash from sync_sessions where name_key = p_key order by created_at desc limit 20);
  return v_token;
end $$;

-- ---------- functions the website calls ----------

create or replace function public.sync_signup(p_name text, p_pin text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_key  text := _sync_key(p_name);
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_bad  text := _sync_bad_data(p_data);
begin
  if length(v_key) < 1 or length(v_name) > 40 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{6,8}$' then return jsonb_build_object('ok', false, 'error', 'bad_pin'); end if;
  if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;

  insert into sync_accounts(name_key, name, pin_hash, data)
  values (v_key, v_name, crypt(p_pin, gen_salt('bf', 10)), p_data)
  on conflict (name_key) do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'name_taken'); end if;

  return jsonb_build_object('ok', true, 'name', v_name, 'version', 1, 'token', _sync_open(v_key));
end $$;

create or replace function public.sync_login(p_name text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_key text := _sync_key(p_name);
  a     sync_accounts%rowtype;
begin
  select * into a from sync_accounts where name_key = v_key for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', ceil(extract(epoch from a.locked_until - now()) / 60)::int);
  end if;

  if a.pin_hash <> crypt(coalesce(p_pin, ''), a.pin_hash) then
    if a.fails + 1 >= 5 then
      update sync_accounts set fails = 0, locked_until = now() + interval '15 minutes' where name_key = v_key;
      return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
    end if;
    update sync_accounts set fails = a.fails + 1 where name_key = v_key;
    return jsonb_build_object('ok', false, 'error', 'wrong_pin', 'left', 4 - a.fails);
  end if;

  update sync_accounts set fails = 0, locked_until = null where name_key = v_key;
  return jsonb_build_object('ok', true, 'name', a.name, 'version', a.version, 'data', a.data,
    'token', _sync_open(v_key));
end $$;

-- Returns the notes only when they changed since p_version.
create or replace function public.sync_pull(p_token text, p_version bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare a sync_accounts%rowtype;
begin
  select acc.* into a from sync_sessions s join sync_accounts acc using (name_key)
   where s.token_hash = _sync_hash(p_token);
  if not found then return jsonb_build_object('ok', false, 'error', 'signed_out'); end if;
  if a.version = p_version then return jsonb_build_object('ok', true, 'version', a.version); end if;
  return jsonb_build_object('ok', true, 'version', a.version, 'data', a.data);
end $$;

-- Saves only if nobody else saved since p_base; otherwise hands back the newer notes.
create or replace function public.sync_push(p_token text, p_data jsonb, p_base bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  a     sync_accounts%rowtype;
  v_bad text := _sync_bad_data(p_data);
begin
  select acc.* into a from sync_sessions s join sync_accounts acc using (name_key)
   where s.token_hash = _sync_hash(p_token) for update of acc;
  if not found then return jsonb_build_object('ok', false, 'error', 'signed_out'); end if;
  if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
  if a.version <> p_base then
    return jsonb_build_object('ok', false, 'error', 'conflict', 'version', a.version, 'data', a.data);
  end if;
  update sync_accounts set data = p_data, version = a.version + 1, updated_at = now()
   where name_key = a.name_key;
  return jsonb_build_object('ok', true, 'version', a.version + 1);
end $$;

create or replace function public.sync_logout(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  delete from sync_sessions where token_hash = _sync_hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.sync_delete(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_key text;
begin
  select name_key into v_key from sync_sessions where token_hash = _sync_hash(p_token);
  if not found then return jsonb_build_object('ok', false, 'error', 'signed_out'); end if;
  delete from sync_accounts where name_key = v_key;   -- sessions go with it
  return jsonb_build_object('ok', true);
end $$;

-- ---------- who may call what ----------

revoke all on function
  public._sync_key(text), public._sync_hash(text), public._sync_bad_data(jsonb), public._sync_open(text)
  from public, anon, authenticated;

revoke all on function
  public.sync_signup(text, text, jsonb), public.sync_login(text, text),
  public.sync_pull(text, bigint), public.sync_push(text, jsonb, bigint),
  public.sync_logout(text), public.sync_delete(text)
  from public;

grant execute on function
  public.sync_signup(text, text, jsonb), public.sync_login(text, text),
  public.sync_pull(text, bigint), public.sync_push(text, jsonb, bigint),
  public.sync_logout(text), public.sync_delete(text)
  to anon, authenticated;
