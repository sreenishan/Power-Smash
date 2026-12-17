-- 0028_owner_tournament_setup.sql: the owner sets up tournaments without an organizer form (tournament management, step 1, 2026-12-17).
--
--   public.admin_create_tournament  NEW: the owner adds a tournament straight from the admin. The same record and the same checks as
--                                   admin_add_submitted_tournament (0015) without a lead: source 'admin', status 'pending', visibility
--                                   'hidden', so it still goes through Approve (More, Tournaments) before anyone sees it.
--   public.admin_create_player      NEW: the owner adds a player by name. Safe defaults of the players table (D-012): unknown age,
--                                   hidden, noindex, opaque address; shown as "Protected player" until the owner confirms an adult.
--   public.admin_delete_player      NEW: the owner deletes a player who is in nothing: no entry, match, alias of another player, request,
--                                   ranking or registration. Every reference to players is ON DELETE RESTRICT, so the database itself
--                                   refuses a player still in use; that refusal becomes a plain sentence. The player's own aliases go too.
--   public.admin_delete_event       NEW: the owner deletes an event that has nothing yet: no entry, draw, match or registration (all
--                                   RESTRICT). An event with any of these is cancelled instead (Edit event, status), never deleted.
--
-- AUDIT: every call writes audit_log (ids, the address or the name only; never contact data). Owner only (app.require_owner).
-- Privileges: service_role only, like every admin_* function. No table grant changes: the functions are SECURITY DEFINER.
-- Apply after 0027, then run supabase/checks/0028_assertions.sql.

-- ------------------------------------------------------------------------------------------------------------------
-- admin_create_tournament
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_create_tournament(p_actor text, p_record jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array['slug', 'name', 'seriesKey', 'editionYear', 'region', 'city', 'district', 'venue', 'startDate', 'endDate'];
  v_key text;
  v_id uuid := gen_random_uuid();
  v_name text;
  v_series text;
  v_year smallint;
  v_city text;
  v_district text;
  v_venue text;
  v_start date;
  v_end date;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: adding a tournament needs a reason' using errcode = '22023'; end if;
  if p_record is null or jsonb_typeof(p_record) <> 'object' then raise exception 'INVALID: the tournament must be an object' using errcode = '22023'; end if;
  for v_key in select jsonb_object_keys(p_record) loop
    if not v_key = any (v_allowed) then raise exception 'INVALID: unknown tournament field %', v_key using errcode = '22023'; end if;
  end loop;
  foreach v_key in array v_allowed loop
    if not p_record ? v_key then raise exception 'INVALID: the tournament field % is missing', v_key using errcode = '22023'; end if;
  end loop;
  if jsonb_typeof(p_record -> 'slug') <> 'string' or jsonb_typeof(p_record -> 'name') <> 'string' or jsonb_typeof(p_record -> 'seriesKey') <> 'string'
     or jsonb_typeof(p_record -> 'region') <> 'string' or jsonb_typeof(p_record -> 'editionYear') not in ('number', 'null') then
    raise exception 'INVALID: a tournament field has the wrong type' using errcode = '22023';
  end if;
  foreach v_key in array array['city', 'district', 'venue', 'startDate', 'endDate'] loop
    if jsonb_typeof(p_record -> v_key) not in ('string', 'null') then raise exception 'INVALID: the tournament field % has the wrong type', v_key using errcode = '22023'; end if;
  end loop;

  if (p_record ->> 'slug') !~ '^[a-z0-9][a-z0-9-]{0,100}$' or (p_record ->> 'slug') in ('submit', 'page', 'index') then
    raise exception 'INVALID: the tournament address is not valid' using errcode = '22023';
  end if;
  if exists (select 1 from public.tournaments where slug = p_record ->> 'slug') then raise exception 'INVALID: the tournament address is taken' using errcode = '22023'; end if;
  v_name := btrim(p_record ->> 'name');
  if length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then raise exception 'INVALID: the name must be 2 to 120 characters with no control characters' using errcode = '22023'; end if;
  v_series := btrim(p_record ->> 'seriesKey');
  if length(v_series) not between 1 and 200 or v_series ~ '[[:cntrl:]]' then raise exception 'INVALID: the series key is not valid' using errcode = '22023'; end if;
  if (p_record ->> 'region') not in ('tamil_nadu', 'unknown') then raise exception 'INVALID: a new tournament is placed in Tamil Nadu or not known' using errcode = '22023'; end if;
  v_city := nullif(btrim(coalesce(p_record ->> 'city', '')), '');
  v_district := nullif(btrim(coalesce(p_record ->> 'district', '')), '');
  v_venue := nullif(btrim(coalesce(p_record ->> 'venue', '')), '');
  if (v_city is not null and (length(v_city) > 60 or v_city ~ '[[:cntrl:]]'))
     or (v_district is not null and (length(v_district) > 60 or v_district ~ '[[:cntrl:]]'))
     or (v_venue is not null and (length(v_venue) > 160 or v_venue ~ '[[:cntrl:]]')) then
    raise exception 'INVALID: city and district up to 60, venue up to 160 characters, with no control characters' using errcode = '22023';
  end if;
  foreach v_key in array array['startDate', 'endDate'] loop
    if jsonb_typeof(p_record -> v_key) = 'string' then
      if (p_record ->> v_key) !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'INVALID: % must be YYYY-MM-DD', v_key using errcode = '22023'; end if;
      begin
        perform (p_record ->> v_key)::date;
      exception when others then
        raise exception 'INVALID: % is not a real date', v_key using errcode = '22023';
      end;
      if to_char((p_record ->> v_key)::date, 'YYYY-MM-DD') <> (p_record ->> v_key) then raise exception 'INVALID: % is not a real date', v_key using errcode = '22023'; end if;
    end if;
  end loop;
  v_start := (p_record ->> 'startDate')::date;
  v_end := (p_record ->> 'endDate')::date;
  if v_start is null then raise exception 'INVALID: a new tournament needs its first day' using errcode = '22023'; end if;
  if v_end is not null and v_end < v_start then raise exception 'INVALID: the last day is before the first day' using errcode = '22023'; end if;
  if jsonb_typeof(p_record -> 'editionYear') = 'number' then
    if (p_record ->> 'editionYear')::numeric <> trunc((p_record ->> 'editionYear')::numeric) then raise exception 'INVALID: the year must be a whole number' using errcode = '22023'; end if;
    v_year := (p_record ->> 'editionYear')::smallint;
  end if;
  if v_year is distinct from extract(year from v_start)::smallint then raise exception 'INVALID: the year must be the first day''s year' using errcode = '22023'; end if;
  if exists (select 1 from public.tournaments where series_key = v_series and edition_year is not distinct from v_year) then
    raise exception 'INVALID: a tournament with the same name and year is already in the list' using errcode = '22023';
  end if;

  insert into public.tournaments (id, slug, name, series_key, edition_year, region, city, district, venue, start_date, end_date, source, status, visibility)
    values (v_id, p_record ->> 'slug', v_name, v_series, v_year, p_record ->> 'region', v_city, v_district, v_venue, v_start, v_end, 'admin', 'pending', 'hidden');
  perform app.audit(p_actor, 'create_tournament', 'tournaments', v_id::text,
    jsonb_build_object('slug', p_record ->> 'slug', 'region', p_record ->> 'region'), p_reason);
  return jsonb_build_object('id', v_id, 'slug', p_record ->> 'slug');
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_create_player
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_create_player(p_actor text, p_record jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_norm text;
  v_id uuid;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: adding a player needs a reason' using errcode = '22023'; end if;
  if p_record is null or jsonb_typeof(p_record) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_record) k where k not in ('name', 'nameNormalized'))
     or jsonb_typeof(p_record -> 'name') is distinct from 'string' or jsonb_typeof(p_record -> 'nameNormalized') is distinct from 'string' then
    raise exception 'INVALID: a new player needs a name of 2 to 80 characters' using errcode = '22023';
  end if;
  v_name := btrim(p_record ->> 'name');
  v_norm := p_record ->> 'nameNormalized';
  if length(v_name) not between 2 and 80 or v_name ~ '[[:cntrl:]]'
     or length(btrim(v_norm)) = 0 or length(v_norm) > 120 or v_norm <> lower(btrim(v_norm)) or v_norm ~ '[[:cntrl:]]' then
    raise exception 'INVALID: a new player needs a name of 2 to 80 characters' using errcode = '22023';
  end if;
  if position('@' in v_name) > 0 or length(regexp_replace(v_name, '[^0-9]', '', 'g')) >= 7 then
    raise exception 'INVALID: type the player''s name only, no phone number or email' using errcode = '22023';
  end if;
  if exists (select 1 from public.players p where p.name_normalized = v_norm and p.merged_into is null) then
    raise exception 'INVALID: a player with this name is already in the list; find them under Find players' using errcode = '22023';
  end if;
  -- D-012: the table's safe defaults (age unknown, hidden, noindex, opaque address, provisional)
  insert into public.players (display_name, name_normalized, identity_tier, created_source)
    values (v_name, v_norm, case when v_norm ~ ' ' then 'multi_token' else 'single_token' end, 'admin')
    returning id into v_id;
  perform app.audit(p_actor, 'create_player', 'players', v_id::text, jsonb_build_object('fields', jsonb_build_array('display_name', 'name_normalized')), p_reason);
  return jsonb_build_object('id', v_id, 'displayName', v_name);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_delete_player
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_delete_player(p_actor text, p_player uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: deleting a player needs a reason' using errcode = '22023'; end if;
  select display_name into v_name from public.players where id = p_player for update;
  if not found then raise exception 'NOT_FOUND: player not found' using errcode = 'P0002'; end if;
  begin
    delete from public.player_aliases where player_id = p_player;
    delete from public.players where id = p_player;
  exception when foreign_key_violation then
    raise exception 'INVALID: this player is in entries, matches, rankings or requests, so they cannot be deleted. Rename or merge them instead' using errcode = '22023';
  end;
  perform app.audit(p_actor, 'delete_player', 'players', p_player::text, '{}'::jsonb, p_reason);
  return jsonb_build_object('id', p_player);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_delete_event
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_delete_event(p_actor text, p_event uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: deleting an event needs a reason' using errcode = '22023'; end if;
  select tournament_id into v_tournament from public.tournament_events where id = p_event for update;
  if not found then raise exception 'NOT_FOUND: event not found' using errcode = 'P0002'; end if;
  begin
    delete from public.tournament_events where id = p_event;
  exception when foreign_key_violation then
    raise exception 'INVALID: this event already has entries, a draw, matches or registrations, so it cannot be deleted. Change its status to Cancelled instead' using errcode = '22023';
  end;
  perform app.audit(p_actor, 'delete_event', 'tournament_events', p_event::text, jsonb_build_object('tournament_id', v_tournament), p_reason);
  return jsonb_build_object('id', p_event, 'tournamentId', v_tournament);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- Privileges: service_role only
-- ------------------------------------------------------------------------------------------------------------------
revoke all on function public.admin_create_tournament(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_create_player(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_delete_player(text, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_delete_event(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_create_tournament(text, jsonb, text) to service_role;
grant execute on function public.admin_create_player(text, jsonb, text) to service_role;
grant execute on function public.admin_delete_player(text, uuid, text) to service_role;
grant execute on function public.admin_delete_event(text, uuid, text) to service_role;
