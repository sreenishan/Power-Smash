-- 0037_platform_completion.sql: the database side of the missing tournament platform parts (D-159 to D-161, 2026-12-23).
--
--   public.admin_save_event            REPLACED (0019 body): the scoring rules can also not change while a match of the event is live or
--                                       paused, or once a rally is in the live score log. Until now only finished games blocked it, so
--                                       the log of a running match could be replayed under other rules.
--   draws.advance_per_group            NEW column (null, or 1 to 64): how many go through from each group. Stored with a groups +
--                                       knockout draft, frozen with the draw when it is published (app.competition_draw_guard REPLACED).
--   public.admin_save_draw             REPLACED (0019 body): takes the OPTIONAL key advancePerGroup. A caller that does not know the key
--                                       works as before; the number is then empty.
--   public.admin_make_knockout         NEW: 'run' access. Stores all knockout matches of a groups + knockout event in one transaction,
--                                       only when every group match is confirmed and no knockout match exists yet.
--   public.competition_match_videos    NEW table, admin_set_match_video (OWNER only: nothing here can prove that a video belongs to the
--                                       channel) and api.public_competition_match_videos: the YouTube id of a match, only when the
--                                       public may see the match and BOTH sides may be named. Its own table because a confirmed match
--                                       never changes, and videos usually come after the match.
--   public.competition_entry_payments  NEW table and admin_set_entry_payment ('run' access): the mark "paid" or "waived" on an entry.
--                                       No row = not settled. No amount, no reference, no api view.
--   public.tournament_rules            NEW table, admin_set_tournament_rules (OWNER only) and api.public_tournament_rules: the rules
--                                       text and the last day to register (India calendar day; that day still counts).
--   api.public_competition_entry_counts  NEW: how many entries of a public event are confirmed. A number only.
--   competition_settings.player_pages_public  NEW switch, FALSE: pages of players made from entered results. Beside rankings_public
--                                       (0017), read by the api view through an app view. admin_set_player_pages_public (OWNER only).
--   api.public_competition_players     NEW: the players of named entries in published draws, ONLY while that switch is on. Names are
--                                       decided by app.competition_entry_faces (0018), as everywhere. A tournament shown without player
--                                       pages (D-018) gives no row.
--
-- House rules: SECURITY DEFINER, search_path '', access check first, one audit_log row per change (ids, codes and numbers, never a name
-- or a text), EXECUTE for service_role only; RLS on with NO policies, everything revoked, service_role SELECT only on the new tables;
-- explicit-column security_barrier api views. Safe to apply while the older site code runs: no function changes its arguments and no view
-- changes its columns. Apply after 0036, then run supabase/checks/0037_assertions.sql. To undo the migration itself, run the 0019 bodies
-- of admin_save_event and admin_save_draw and the 0017 body of app.competition_draw_guard again, and (this deletes what the owner typed):
--   drop view api.public_competition_players, api.public_competition_entry_counts, api.public_tournament_rules, api.public_competition_match_videos;
--   drop view app.competition_player_pages_public;
--   drop function public.admin_set_player_pages_public(text, boolean, text);
--   drop function public.admin_set_tournament_rules(text, uuid, text, date, text);
--   drop function public.admin_set_entry_payment(text, uuid, text, text);
--   drop function public.admin_set_match_video(text, uuid, text, integer, text);
--   drop function public.admin_make_knockout(text, uuid, jsonb, text);
--   drop table public.tournament_rules, public.competition_entry_payments, public.competition_match_videos;
--   alter table public.competition_settings drop column player_pages_public;
--   alter table public.draws drop column advance_per_group;
-- (undo 0038 first: its registration functions read public.tournament_rules)

-- ------------------------------------------------------------------------------------------------------------------
-- admin_save_event: the 0019 body; the ruleset also locks with live scoring. The matches are locked first, so a rally that is being
-- stored at the same moment is either seen here or waits and then reads the new rules.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_save_event(p_actor text, p_id uuid, p_record jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array['tournamentId', 'category', 'ageGroup', 'format', 'ruleset', 'capacity', 'status'];
  v_tournament uuid;
  v_age text;
  v_capacity integer;
  v_problem text;
  e public.tournament_events%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_fields text[];
  v_id uuid;
begin
  perform app.require_competition_access(p_actor, app.competition_record_uuid(p_record, 'tournamentId'), 'run');
  if p_id is not null then perform app.require_competition_access(p_actor, app.competition_tournament_of('event', p_id), 'run'); end if;
  perform app.competition_reason(p_reason);
  perform app.competition_keys(p_record, v_allowed, 'event');
  v_tournament := app.competition_uuid(p_record -> 'tournamentId', 'tournamentId');
  if v_tournament is null then raise exception 'INVALID: the event needs its tournament' using errcode = '22023'; end if;
  if jsonb_typeof(p_record -> 'category') <> 'string' or (p_record ->> 'category') not in ('MS', 'WS', 'MD', 'WD', 'XD', 'BS', 'GS', 'BD', 'GD') then
    raise exception 'INVALID: unknown category' using errcode = '22023';
  end if;
  if jsonb_typeof(p_record -> 'ageGroup') not in ('string', 'null') then raise exception 'INVALID: the age group must be text or null' using errcode = '22023'; end if;
  v_age := nullif(btrim(coalesce(p_record ->> 'ageGroup', '')), '');
  if not app.competition_age_group_ok(v_age) then
    raise exception 'INVALID: the age group must be one of U<n>, <n>+, senior, open, veterans, masters, sub_junior, junior, youth, cadet, mini' using errcode = '22023';
  end if;
  if jsonb_typeof(p_record -> 'format') <> 'string' or (p_record ->> 'format') not in ('knockout', 'round_robin', 'groups_knockout') then
    raise exception 'INVALID: unknown format' using errcode = '22023';
  end if;
  if jsonb_typeof(p_record -> 'status') <> 'string' or (p_record ->> 'status') not in ('draft', 'open', 'closed') then
    raise exception 'INVALID: the status must be draft, open or closed' using errcode = '22023';
  end if;
  v_problem := app.competition_ruleset_problem(p_record -> 'ruleset');
  if v_problem is not null then raise exception 'INVALID: %', v_problem using errcode = '22023'; end if;
  v_capacity := app.competition_int(p_record -> 'capacity', 'capacity', 2, 1024);
  if not exists (select 1 from public.tournaments t where t.id = v_tournament) then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;

  v_new := jsonb_build_object('category', p_record ->> 'category', 'ageGroup', v_age, 'format', p_record ->> 'format', 'ruleset', p_record -> 'ruleset',
    'capacity', v_capacity, 'status', p_record ->> 'status');

  if p_id is null then
    begin
      insert into public.tournament_events (tournament_id, category, age_group, format, ruleset, capacity, status)
        values (v_tournament, p_record ->> 'category', v_age, p_record ->> 'format', p_record -> 'ruleset', v_capacity, p_record ->> 'status')
        returning id into v_id;
    exception when unique_violation then
      raise exception 'INVALID: this tournament already has that category and age group' using errcode = '22023';
    end;
    perform app.audit(p_actor, 'create_event', 'tournament_events', v_id::text,
      jsonb_build_object('tournament_id', v_tournament, 'category', p_record ->> 'category', 'format', p_record ->> 'format', 'status', p_record ->> 'status'), p_reason);
    if (p_record ->> 'status') <> 'draft' then perform app.mark_dirty('competition event', false); end if;
    return jsonb_build_object('id', v_id, 'created', true, 'fields', to_jsonb(array['category', 'ageGroup', 'format', 'ruleset', 'capacity', 'status']));
  end if;

  select * into e from public.tournament_events where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: event not found' using errcode = 'P0002'; end if;
  if e.tournament_id <> v_tournament then raise exception 'INVALID: an event cannot move to another tournament' using errcode = '22023'; end if;
  v_old := jsonb_build_object('category', e.category, 'ageGroup', e.age_group, 'format', e.format, 'ruleset', e.ruleset, 'capacity', e.capacity, 'status', e.status);
  select coalesce(array_agg(k order by array_position(v_allowed, k)), '{}') into v_fields
    from unnest(v_allowed) k where k <> 'tournamentId' and (v_old -> k) is distinct from (v_new -> k);
  if cardinality(v_fields) = 0 then return jsonb_build_object('id', e.id, 'created', false, 'fields', '[]'::jsonb); end if;
  if 'ruleset' = any (v_fields) and exists (select 1 from public.match_games g join public.competition_matches m on m.id = g.match_id where m.event_id = e.id) then
    raise exception 'INVALID: the scoring rules cannot change once a game is recorded' using errcode = '22023';
  end if;
  if 'ruleset' = any (v_fields) then
    perform 1 from public.competition_matches m where m.event_id = e.id order by m.id for update;
    if exists (select 1 from public.competition_matches m where m.event_id = e.id
                and (m.status in ('live', 'paused') or exists (select 1 from public.match_score_events x where x.match_id = m.id))) then
      raise exception 'INVALID: the scoring rules cannot change once live scoring of a match has started' using errcode = '22023';
    end if;
  end if;
  if (v_fields && array['format', 'category']) and exists (select 1 from public.draws d where d.event_id = e.id and d.status <> 'draft') then
    raise exception 'INVALID: the format and category cannot change once the draw is published' using errcode = '22023';
  end if;
  if 'category' = any (v_fields) and exists (select 1 from public.event_entries en where en.event_id = e.id) then
    raise exception 'INVALID: the category cannot change once the event has entries' using errcode = '22023';
  end if;
  if v_capacity is not null and (select count(*) from public.event_entries en where en.event_id = e.id and en.status in ('pending', 'confirmed')) > v_capacity then
    raise exception 'INVALID: the capacity is below the entries already accepted' using errcode = '22023';
  end if;
  begin
    update public.tournament_events
       set category = p_record ->> 'category', age_group = v_age, format = p_record ->> 'format', ruleset = p_record -> 'ruleset',
           capacity = v_capacity, status = p_record ->> 'status'
     where id = e.id;
  exception when unique_violation then
    raise exception 'INVALID: this tournament already has that category and age group' using errcode = '22023';
  end;
  perform app.audit(p_actor, 'update_event', 'tournament_events', e.id::text,
    jsonb_build_object('fields', to_jsonb(v_fields), 'old_status', e.status, 'new_status', p_record ->> 'status'), p_reason);
  if e.status <> 'draft' or (p_record ->> 'status') <> 'draft' then perform app.mark_dirty('competition event', false); end if;
  return jsonb_build_object('id', e.id, 'created', false, 'fields', to_jsonb(v_fields));
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- draws.advance_per_group, frozen after publishing
-- ------------------------------------------------------------------------------------------------------------------
alter table public.draws add column advance_per_group integer check (advance_per_group is null or advance_per_group between 1 and 64);
comment on column public.draws.advance_per_group is 'Groups + knockout only: how many go through from each group. Null = not stored. Frozen once the draw is published.';

create or replace function app.competition_draw_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'INVALID: a published draw cannot be deleted or regenerated' using errcode = '42501'; end if;
    return old;
  end if;
  if new.event_id <> old.event_id then raise exception 'INVALID: a draw cannot move to another event' using errcode = '42501'; end if;
  if old.status = 'draft' then
    if new.status = 'locked' then raise exception 'INVALID: a draft draw is published before it locks' using errcode = '42501'; end if;
    return new;
  end if;
  -- published or locked: only published -> locked, nothing else changes
  if not (old.status = 'published' and new.status = 'locked' and new.seed = old.seed and new.published_at = old.published_at
          and new.advance_per_group is not distinct from old.advance_per_group)
     and not (new.status = old.status and new.seed = old.seed and new.published_at = old.published_at
              and new.advance_per_group is not distinct from old.advance_per_group) then
    raise exception 'INVALID: a published draw cannot be regenerated or changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.admin_save_draw(p_actor text, p_event uuid, p_record jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.tournament_events%rowtype;
  d public.draws%rowtype;
  v_seed bigint;
  v_slots jsonb;
  n integer;
  i integer;
  s jsonb;
  v_pos integer[] := '{}';
  v_entries uuid[] := '{}';
  v_groups text[] := '{}';
  v_entry uuid;
  v_group text;
  v_byes integer := 0;
  v_id uuid;
  v_advance integer;
begin
  perform app.require_competition_access(p_actor, app.competition_tournament_of('event', p_event), 'run');
  perform app.competition_reason(p_reason);
  -- advancePerGroup is optional: a caller that does not send it stores no number
  perform app.competition_keys(case when jsonb_typeof(p_record) = 'object' then p_record - 'advancePerGroup' else p_record end, array['seed', 'slots'], 'draw');
  v_advance := app.competition_int(p_record -> 'advancePerGroup', 'the number that goes through from each group', 1, 64);
  v_seed := app.competition_int(p_record -> 'seed', 'seed', 0, 4294967295);
  if v_seed is null then raise exception 'INVALID: the draw needs the seed it used' using errcode = '22023'; end if;
  v_slots := p_record -> 'slots';
  if jsonb_typeof(v_slots) <> 'array' or jsonb_array_length(v_slots) not between 2 and 1024 then
    raise exception 'INVALID: a draw has 2 to 1024 slots' using errcode = '22023';
  end if;
  n := jsonb_array_length(v_slots);

  select * into e from public.tournament_events where id = p_event for update;
  if not found then raise exception 'NOT_FOUND: event not found' using errcode = 'P0002'; end if;
  select * into d from public.draws where event_id = e.id for update;
  if found and d.status <> 'draft' then raise exception 'INVALID: the draw is published and cannot be regenerated' using errcode = '22023'; end if;

  for i in 0 .. n - 1 loop
    s := v_slots -> i;
    perform app.competition_keys(s, array['position', 'entryId', 'group'], 'slot');
    if jsonb_typeof(s -> 'position') <> 'number' then raise exception 'INVALID: each slot needs a position' using errcode = '22023'; end if;
    v_pos := v_pos || app.competition_int(s -> 'position', 'position', 1, 1024)::integer;
    v_entry := app.competition_uuid(s -> 'entryId', 'entryId');
    if jsonb_typeof(s -> 'group') not in ('string', 'null') or (jsonb_typeof(s -> 'group') = 'string' and (s ->> 'group') !~ '^[A-Z]{1,2}$') then
      raise exception 'INVALID: a group is 1 or 2 capital letters, or null' using errcode = '22023';
    end if;
    v_group := s ->> 'group';
    if v_entry is null then
      v_byes := v_byes + 1;
    else
      if v_entry = any (v_entries) then raise exception 'INVALID: an entry is placed twice' using errcode = '22023'; end if;
      if not exists (select 1 from public.event_entries en where en.id = v_entry and en.event_id = e.id and en.status = 'confirmed') then
        raise exception 'INVALID: a slot holds an entry that is not a confirmed entry of this event' using errcode = '22023';
      end if;
      v_entries := v_entries || v_entry;
    end if;
    if (e.format = 'groups_knockout') <> (v_group is not null) then
      raise exception 'INVALID: groups belong to a groups + knockout draw, on every slot' using errcode = '22023';
    end if;
    v_groups := v_groups || v_group;
  end loop;
  if (select array_agg(x order by x) from unnest(v_pos) x) <> (select array_agg(x order by x) from generate_series(1, n) x) then
    raise exception 'INVALID: the positions must be 1 to % with no gaps or repeats', n using errcode = '22023';
  end if;
  if exists (select 1 from public.event_entries en where en.event_id = e.id and en.status = 'confirmed' and en.id <> all (v_entries)) then
    raise exception 'INVALID: every confirmed entry must be placed in the draw' using errcode = '22023';
  end if;
  if cardinality(v_entries) < 2 then raise exception 'INVALID: a draw needs at least 2 entries' using errcode = '22023'; end if;
  if e.format = 'knockout' and (n & (n - 1)) <> 0 then raise exception 'INVALID: a knockout draw has a power-of-two size (byes fill the rest)' using errcode = '22023'; end if;
  if e.format <> 'knockout' and v_byes > 0 then raise exception 'INVALID: only a knockout draw has byes' using errcode = '22023'; end if;
  if e.format = 'groups_knockout' and exists (select 1 from unnest(v_groups) g group by g having count(*) < 2) then
    raise exception 'INVALID: every group needs at least 2 entries' using errcode = '22023';
  end if;
  if v_advance is not null and e.format <> 'groups_knockout' then
    raise exception 'INVALID: only a groups + knockout draw has a number that goes through from each group' using errcode = '22023';
  end if;
  if v_advance is not null and exists (select 1 from unnest(v_groups) g group by g having count(*) < v_advance) then
    raise exception 'INVALID: more go through from each group than the smallest group holds' using errcode = '22023';
  end if;

  if d.id is null then
    insert into public.draws (event_id, seed, advance_per_group) values (e.id, v_seed, v_advance) returning id into v_id;
  else
    v_id := d.id;
    update public.draws set seed = v_seed, advance_per_group = v_advance where id = v_id;
    delete from public.draw_slots where draw_id = v_id;
  end if;
  insert into public.draw_slots (draw_id, position, entry_id, group_label)
    select v_id, (x ->> 'position')::integer, app.competition_uuid(x -> 'entryId', 'entryId'), x ->> 'group' from jsonb_array_elements(v_slots) x;
  perform app.audit(p_actor, 'save_draw', 'draws', v_id::text,
    jsonb_build_object('event_id', e.id, 'seed', v_seed, 'slots', n, 'byes', v_byes, 'replaced', d.id is not null, 'advance_per_group', v_advance), p_reason);
  return jsonb_build_object('id', v_id, 'status', 'draft', 'slots', n);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_make_knockout: the knockout matches after the groups, all or nothing. p_matches: [{roundCode, matchNumber, sideA, sideB}], a side
-- null while it is not known. Who goes through is worked out by the server (src/lib/admin/competition); this checks what it can: the
-- groups are finished, the sides are confirmed entries of the draw, a round is not larger than its name says.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_make_knockout(p_actor text, p_event uuid, p_matches jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.tournament_events%rowtype;
  d public.draws%rowtype;
  x jsonb;
  v_round text;
  v_number integer;
  v_sides uuid[];
  v_side uuid;
  v_seen text[] := '{}';
  v_rounds text[] := '{}';
  v_numbers integer[] := '{}';
  v_created integer;
begin
  perform app.require_competition_access(p_actor, app.competition_tournament_of('event', p_event), 'run');
  perform app.competition_reason(p_reason);
  if p_matches is null or jsonb_typeof(p_matches) <> 'array' or jsonb_array_length(p_matches) not between 1 and 128 then
    raise exception 'INVALID: a knockout has 1 to 128 matches' using errcode = '22023';
  end if;

  select * into e from public.tournament_events where id = p_event for update;
  if not found then raise exception 'NOT_FOUND: event not found' using errcode = 'P0002'; end if;
  if e.format <> 'groups_knockout' then raise exception 'INVALID: only a groups + knockout event has a knockout after the groups' using errcode = '22023'; end if;
  select * into d from public.draws where event_id = e.id;
  if not found or d.status not in ('published', 'locked') then raise exception 'INVALID: publish the draw before making the knockout' using errcode = '22023'; end if;
  if exists (select 1 from public.competition_matches m where m.event_id = e.id and m.round_code <> 'group') then
    raise exception 'INVALID: the knockout of this event is already made' using errcode = '22023';
  end if;
  if not exists (select 1 from public.competition_matches m where m.event_id = e.id and m.round_code = 'group') then
    raise exception 'INVALID: this event has no group matches yet' using errcode = '22023';
  end if;
  if exists (select 1 from public.competition_matches m where m.event_id = e.id and m.round_code = 'group' and not m.confirmed) then
    raise exception 'INVALID: confirm every group match before making the knockout' using errcode = '22023';
  end if;
  if exists (select 1 from public.competition_matches m where m.event_id = e.id and m.round_code = 'group' and m.status = 'abandoned') then
    raise exception 'INVALID: a group match was abandoned, so the groups have no final order' using errcode = '22023';
  end if;

  for x in select value from jsonb_array_elements(p_matches) loop
    perform app.competition_keys(x, array['roundCode', 'matchNumber', 'sideA', 'sideB'], 'knockout match');
    v_round := x ->> 'roundCode';
    if jsonb_typeof(x -> 'roundCode') <> 'string' or v_round not in ('F', 'SF', 'QF', 'R16', 'R32', 'R64', 'R128', '3P') then
      raise exception 'INVALID: a knockout match needs a knockout round' using errcode = '22023';
    end if;
    v_number := app.competition_int(x -> 'matchNumber', 'matchNumber', 1, 9999);
    if v_number is null then raise exception 'INVALID: the match needs a number' using errcode = '22023'; end if;
    if v_number = any (v_numbers) then raise exception 'INVALID: match number % is used twice', v_number using errcode = '22023'; end if;
    v_numbers := v_numbers || v_number;
    v_rounds := v_rounds || v_round;
    v_sides := array[app.competition_uuid(x -> 'sideA', 'sideA'), app.competition_uuid(x -> 'sideB', 'sideB')];
    foreach v_side in array v_sides loop
      continue when v_side is null;
      -- once per round: this also refuses an entry against itself
      if (v_round || ':' || v_side::text) = any (v_seen) then raise exception 'INVALID: an entry is placed twice in one round' using errcode = '22023'; end if;
      v_seen := v_seen || (v_round || ':' || v_side::text);
      if not exists (select 1 from public.event_entries en where en.id = v_side and en.event_id = e.id and en.status = 'confirmed') then
        raise exception 'INVALID: each side must be a confirmed entry of this event' using errcode = '22023';
      end if;
      if not exists (select 1 from public.draw_slots s where s.draw_id = d.id and s.entry_id = v_side) then
        raise exception 'INVALID: a side is not in the draw of this event' using errcode = '22023';
      end if;
    end loop;
  end loop;
  if exists (
    select 1 from unnest(v_rounds) r group by r
    having count(*) > case r when 'F' then 1 when '3P' then 1 when 'SF' then 2 when 'QF' then 4 when 'R16' then 8 when 'R32' then 16 when 'R64' then 32 else 64 end) then
    raise exception 'INVALID: a round has more matches than it can hold' using errcode = '22023';
  end if;

  begin
    insert into public.competition_matches (event_id, round_code, match_number, side_a_entry, side_b_entry)
      select e.id, m.value ->> 'roundCode', (m.value ->> 'matchNumber')::integer, (m.value ->> 'sideA')::uuid, (m.value ->> 'sideB')::uuid
        from jsonb_array_elements(p_matches) m;
  exception when unique_violation then
    raise exception 'INVALID: a match number of the knockout is already used in this event' using errcode = '22023';
  end;
  get diagnostics v_created = row_count;
  perform app.audit(p_actor, 'make_knockout', 'tournament_events', e.id::text,
    jsonb_build_object('draw_id', d.id, 'matches', v_created, 'advance_per_group', d.advance_per_group), p_reason);
  perform app.mark_dirty('competition knockout made', false);
  return jsonb_build_object('eventId', e.id, 'created', v_created);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- competition_match_videos: the video of one match (D-160). An id and a start second, never a title or a picture (D-016).
-- ------------------------------------------------------------------------------------------------------------------
create table public.competition_match_videos (
  match_id       uuid        primary key references public.competition_matches (id) on delete cascade,
  video_id       text        not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  start_seconds  integer     check (start_seconds is null or start_seconds between 0 and 86400),
  updated_at     timestamptz not null default now(),
  updated_by     text        not null
);
comment on table public.competition_match_videos is 'The YouTube video of a match, set by the owner. Public only through api.public_competition_match_videos (both sides nameable). Written only by admin_set_match_video.';

alter table public.competition_match_videos enable row level security;
revoke all on table public.competition_match_videos from public, anon, authenticated, service_role;
grant select on public.competition_match_videos to service_role;

create or replace function public.admin_set_match_video(p_actor text, p_match uuid, p_video_id text, p_start_seconds integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.competition_match_videos%rowtype;
  v_had boolean;
begin
  perform app.require_owner(p_actor);
  perform app.competition_reason(p_reason);
  if p_video_id is not null and p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'INVALID: this is not a YouTube video id' using errcode = '22023'; end if;
  if p_video_id is null and p_start_seconds is not null then raise exception 'INVALID: a start time needs a video' using errcode = '22023'; end if;
  if p_start_seconds is not null and p_start_seconds not between 0 and 86400 then raise exception 'INVALID: the start time must be within 24 hours' using errcode = '22023'; end if;
  -- the match row is locked, never written: a confirmed match keeps its video editable
  perform 1 from public.competition_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND: match not found' using errcode = 'P0002'; end if;
  if p_video_id is not null and app.is_suppressed('youtube_id', p_video_id) then
    raise exception 'INVALID: this video was removed on request, so it cannot be linked' using errcode = '22023';
  end if;
  select * into v_old from public.competition_match_videos where match_id = p_match;
  v_had := found;
  if v_old.video_id is not distinct from p_video_id and v_old.start_seconds is not distinct from p_start_seconds then
    return jsonb_build_object('id', p_match, 'videoId', p_video_id, 'startSeconds', p_start_seconds, 'changed', false);
  end if;
  if p_video_id is null then
    delete from public.competition_match_videos where match_id = p_match;
  else
    insert into public.competition_match_videos (match_id, video_id, start_seconds, updated_at, updated_by)
      values (p_match, p_video_id, p_start_seconds, now(), p_actor)
      on conflict (match_id) do update set video_id = excluded.video_id, start_seconds = excluded.start_seconds, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  end if;
  perform app.audit(p_actor, 'set_match_video', 'competition_matches', p_match::text,
    jsonb_build_object('video_id', p_video_id, 'start_seconds', p_start_seconds, 'old_video_id', v_old.video_id, 'replaced', v_had), p_reason);
  perform app.mark_dirty('match video', false);
  return jsonb_build_object('id', p_match, 'videoId', p_video_id, 'startSeconds', p_start_seconds, 'changed', true);
end;
$$;

-- both sides known and not protected (the 0018 faces decide: a junior event protects everyone), the video not removed on request, and,
-- when the archive knows the video, only while the archive shows it too (the rule of api.public_videos, 0006)
create view api.public_competition_match_videos with (security_barrier = true) as
select
  mv.match_id,
  mv.video_id,
  mv.start_seconds
from public.competition_match_videos mv
join app.competition_public_match_ids pm on pm.id = mv.match_id
join public.competition_matches m on m.id = mv.match_id
join app.competition_public_events pe on pe.id = m.event_id
join app.competition_entry_faces fa on fa.entry_id = m.side_a_entry
join app.competition_entry_faces fb on fb.entry_id = m.side_b_entry
where pe.is_junior = false
  and fa.is_protected = false
  and fb.is_protected = false
  and not exists (select 1 from app.suppressed_keys k where k.kind = 'youtube_id' and k.value = mv.video_id)
  and (
    not exists (select 1 from public.videos v where v.youtube_id = mv.video_id)
    or exists (select 1 from api.public_videos pv where pv.youtube_id = mv.video_id)
  );
comment on view api.public_competition_match_videos is 'Public. The YouTube id of a match whose two sides may both be named (D-160, D-012).';
grant select on api.public_competition_match_videos to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- competition_entry_payments: is the entry fee settled? PRIVATE (no api view). No row = pending. The money itself is never recorded here.
-- ------------------------------------------------------------------------------------------------------------------
create table public.competition_entry_payments (
  entry_id    uuid        primary key references public.event_entries (id) on delete cascade,
  status      text        not null check (status in ('paid', 'waived')),
  updated_at  timestamptz not null default now(),
  updated_by  text        not null
);
comment on table public.competition_entry_payments is 'Private. The mark that an entry fee is paid or waived; no row = pending. No amount and no payment data. Written only by admin_set_entry_payment.';

alter table public.competition_entry_payments enable row level security;
revoke all on table public.competition_entry_payments from public, anon, authenticated, service_role;
grant select on public.competition_entry_payments to service_role;

create or replace function public.admin_set_entry_payment(p_actor text, p_entry uuid, p_status text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  en public.event_entries%rowtype;
  v_old text;
begin
  perform app.require_competition_access(p_actor, app.competition_tournament_of('entry', p_entry), 'run');
  perform app.competition_reason(p_reason);
  if p_status is null or p_status not in ('pending', 'paid', 'waived') then raise exception 'INVALID: the payment is pending, paid or waived' using errcode = '22023'; end if;
  select * into en from public.event_entries where id = p_entry for update;
  if not found then raise exception 'NOT_FOUND: entry not found' using errcode = 'P0002'; end if;
  v_old := coalesce((select ep.status from public.competition_entry_payments ep where ep.entry_id = en.id), 'pending');
  if v_old = p_status then return jsonb_build_object('id', en.id, 'status', p_status, 'changed', false); end if;
  if p_status = 'pending' then
    delete from public.competition_entry_payments where entry_id = en.id;
  else
    insert into public.competition_entry_payments (entry_id, status, updated_at, updated_by) values (en.id, p_status, now(), p_actor)
      on conflict (entry_id) do update set status = excluded.status, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  end if;
  perform app.audit(p_actor, 'set_entry_payment', 'event_entries', en.id::text,
    jsonb_build_object('event_id', en.event_id, 'old_status', v_old, 'new_status', p_status), p_reason);
  return jsonb_build_object('id', en.id, 'status', p_status, 'changed', true);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- tournament_rules: the rules text and the last day to register. Its own table: the listing details of 0031 keep their six fields.
-- ------------------------------------------------------------------------------------------------------------------
create table public.tournament_rules (
  tournament_id          uuid        primary key references public.tournaments (id) on delete restrict,
  rules_text             text        check (rules_text is null or (length(rules_text) between 1 and 3000 and app.listing_text_ok(rules_text))),
  registration_deadline  date,
  updated_at             timestamptz not null default now()
);
comment on table public.tournament_rules is 'Public after approval (through api.public_tournament_rules). Rules text with no contact data, and the last day to register (India calendar day, inclusive). Written only by admin_set_tournament_rules.';

alter table public.tournament_rules enable row level security;
revoke all on table public.tournament_rules from public, anon, authenticated, service_role;
grant select on public.tournament_rules to service_role;

create or replace function public.admin_set_tournament_rules(p_actor text, p_id uuid, p_rules text, p_deadline date, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.tournament_rules%rowtype;
  v_rules text := nullif(btrim(p_rules, E' \t\r\n'), '');
  v_changed text[] := '{}';
begin
  perform app.require_owner(p_actor);
  perform app.competition_reason(p_reason);
  if v_rules is not null and length(v_rules) > 3000 then raise exception 'INVALID: keep the rules under 3000 characters' using errcode = '22023'; end if;
  if not app.listing_text_ok(v_rules) then
    raise exception 'INVALID: the rules have a phone number, email address, web address or characters that cannot be shown' using errcode = '22023';
  end if;
  if p_deadline is not null and (not isfinite(p_deadline) or extract(year from p_deadline) not between 2000 and 2100) then
    raise exception 'INVALID: the last day to register is not a usable date' using errcode = '22023';
  end if;
  perform 1 from public.tournaments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;
  select * into v_old from public.tournament_rules where tournament_id = p_id;
  if v_old.rules_text is distinct from v_rules then v_changed := array_append(v_changed, 'rulesText'); end if;
  if v_old.registration_deadline is distinct from p_deadline then v_changed := array_append(v_changed, 'registrationDeadline'); end if;
  if cardinality(v_changed) = 0 then return jsonb_build_object('id', p_id, 'changed', '[]'::jsonb); end if;
  insert into public.tournament_rules (tournament_id, rules_text, registration_deadline, updated_at) values (p_id, v_rules, p_deadline, now())
    on conflict (tournament_id) do update set rules_text = excluded.rules_text, registration_deadline = excluded.registration_deadline, updated_at = excluded.updated_at;
  perform app.audit(p_actor, 'set_tournament_rules', 'tournaments', p_id::text,
    jsonb_build_object('changed', to_jsonb(v_changed), 'registration_deadline', p_deadline), p_reason);
  perform app.mark_dirty('tournament rules', false);
  return jsonb_build_object('id', p_id, 'changed', to_jsonb(v_changed));
end;
$$;

create view api.public_tournament_rules with (security_barrier = true) as
select
  r.tournament_id,
  r.rules_text,
  r.registration_deadline
from public.tournament_rules r
join app.public_tournament_ids pt on pt.id = r.tournament_id;
comment on view api.public_tournament_rules is 'Public. The rules text and last day to register of a tournament the site shows. No contact data.';
grant select on api.public_tournament_rules to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- how many entries are confirmed: a number only, no id and no name of an entry
-- ------------------------------------------------------------------------------------------------------------------
create view api.public_competition_entry_counts with (security_barrier = true) as
select
  pe.id as event_id,
  (select count(*)::integer from public.event_entries en where en.event_id = pe.id and en.status = 'confirmed') as confirmed_entries
from app.competition_public_events pe;
comment on view api.public_competition_entry_counts is 'Public. The number of confirmed entries of an event the site shows. A number only.';
grant select on api.public_competition_entry_counts to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- player pages from entered results: the owner's switch (off) and the view
-- ------------------------------------------------------------------------------------------------------------------
alter table public.competition_settings add column player_pages_public boolean not null default false;
comment on column public.competition_settings.player_pages_public is 'Pages of players made from entered results. Off until the owner switches it on (admin_set_player_pages_public).';

create view app.competition_player_pages_public as
select cs.player_pages_public as on_now
from public.competition_settings cs
where cs.id = 1;
revoke all on app.competition_player_pages_public from public, anon, authenticated;

create or replace function public.admin_set_player_pages_public(p_actor text, p_on boolean, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old boolean;
begin
  perform app.require_owner(p_actor);
  perform app.competition_reason(p_reason);
  if p_on is null then raise exception 'INVALID: the switch is on or off' using errcode = '22023'; end if;
  select cs.player_pages_public into v_old from public.competition_settings cs where cs.id = 1 for update;
  if v_old = p_on then return jsonb_build_object('on', p_on, 'changed', false); end if;
  update public.competition_settings set player_pages_public = p_on where id = 1;
  perform app.audit(p_actor, 'set_player_pages_public', 'competition_settings', '1', jsonb_build_object('old', v_old, 'new', p_on), p_reason);
  perform app.mark_dirty('player pages switch', false);
  return jsonb_build_object('on', p_on, 'changed', true);
end;
$$;

-- a pair with one protected player has no row at all. players.slug is never null: every player gets an opaque address (0004) and a
-- readable one only when the owner renames an adult; the filter keeps the promise if that ever changes.
create view api.public_competition_players with (security_barrier = true) as
select
  en.id as entry_id,
  x.player_position,
  p.slug as player_slug,
  p.display_name,
  p.district,
  p.academy,
  p.bio
from public.event_entries en
join app.competition_entry_faces f on f.entry_id = en.id
join app.competition_public_events pe on pe.id = en.event_id
cross join lateral (values (1, en.player1_id), (2, en.player2_id)) as x (player_position, player_id)
join public.players p on p.id = x.player_id
where coalesce((select pp.on_now from app.competition_player_pages_public pp), false)
  and f.is_protected = false
  and pe.is_junior = false
  and not pe.no_player_pages
  and p.slug is not null
  and exists (select 1 from app.competition_named_players np where np.id = p.id)
  and exists (
    select 1
    from public.draw_slots s
    join public.draws d on d.id = s.draw_id
    where s.entry_id = en.id and d.event_id = en.event_id and d.status in ('published', 'locked')
  );
comment on view api.public_competition_players is 'Public, only while competition_settings.player_pages_public is on. Named adults in published draws (D-012, D-116).';
grant select on api.public_competition_players to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- Privileges: the guard for nobody; the RPCs for service_role only (create or replace keeps the old ones; restated)
-- ------------------------------------------------------------------------------------------------------------------
revoke all on function app.competition_draw_guard() from public, anon, authenticated;
revoke all on function public.admin_save_event(text, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_save_draw(text, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_make_knockout(text, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_set_match_video(text, uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.admin_set_entry_payment(text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_set_tournament_rules(text, uuid, text, date, text) from public, anon, authenticated;
revoke all on function public.admin_set_player_pages_public(text, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_save_event(text, uuid, jsonb, text) to service_role;
grant execute on function public.admin_save_draw(text, uuid, jsonb, text) to service_role;
grant execute on function public.admin_make_knockout(text, uuid, jsonb, text) to service_role;
grant execute on function public.admin_set_match_video(text, uuid, text, integer, text) to service_role;
grant execute on function public.admin_set_entry_payment(text, uuid, text, text) to service_role;
grant execute on function public.admin_set_tournament_rules(text, uuid, text, date, text) to service_role;
grant execute on function public.admin_set_player_pages_public(text, boolean, text) to service_role;
