-- 0027_assertions.sql - self-check for migration 0027_live_realtime.sql (Realtime broadcast of live scores, D-131). Run after 0001..0027.
-- It changes nothing: the behaviour tests run in a sub-transaction that is rolled back. A FAKE realtime.send (created inside that
-- sub-transaction when the database has no realtime schema, as on the local test database) records every message, so the check sees
-- exactly what would be broadcast. Fictional tournament and players. Ends with one row `ok`.

do $$
declare
  f oid;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = pg_my_temp_schema() loop
    execute format('drop function %s', f::regprocedure);
  end loop;
end
$$;

create function pg_temp.tap(p_actor text, p_match uuid, p_kind text, p_side text) returns jsonb language plpgsql as $f$
declare
  v_seq integer;
begin
  select coalesce(max(e.seq), 0) into v_seq from public.match_score_events e where e.match_id = p_match;
  return public.admin_live_score(p_actor, p_match, jsonb_build_object('kind', p_kind, 'side', p_side, 'key', 'k' || md5(random()::text), 'expectedSeq', v_seq));
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text;
begin
  foreach fn in array array['app.competition_live_broadcast(uuid)', 'app.competition_live_state_broadcast()', 'app.competition_match_broadcast()'] loop
    if has_function_privilege('anon', fn, 'execute') or has_function_privilege('authenticated', fn, 'execute') then
      raise exception 'ASSERT FAIL: % is callable by an API role', fn;
    end if;
    if not exists (select 1 from pg_proc where oid = fn::regprocedure and prosecdef and proconfig @> array['search_path=""']) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with an empty search_path', fn;
    end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgname = 'match_live_state_broadcast' and tgrelid = 'public.match_live_state'::regclass)
     or not exists (select 1 from pg_trigger where tgname = 'competition_matches_live_broadcast' and tgrelid = 'public.competition_matches'::regclass) then
    raise exception 'ASSERT FAIL: a broadcast trigger is missing';
  end if;
  -- the broadcast reads the PUBLIC view, never the private tables' names
  if position('api.public_competition_live' in pg_get_functiondef('app.competition_live_broadcast(uuid)'::regprocedure)) = 0 then
    raise exception 'ASSERT FAIL: the broadcast does not send the public view row';
  end if;
  if pg_get_functiondef('app.competition_live_broadcast(uuid)'::regprocedure) ~ '(display_name|phone|email|player1_name)' then
    raise exception 'ASSERT FAIL: the broadcast reads a name or contact column itself';
  end if;
  if not has_table_privilege('anon', 'api.public_competition_live', 'SELECT') then raise exception 'ASSERT FAIL: anon cannot read the live view'; end if;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back)
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  t1 uuid := 'c0270000-0000-4000-8000-000000000001';
  pa uuid := 'c0270000-0000-4000-8000-0000000000b1';  -- adult_confirmed, public: named
  pc uuid := 'c0270000-0000-4000-8000-0000000000b3';  -- unknown age: protected
  d jsonb := app.competition_default_ruleset();
  ev uuid;
  en_a uuid;
  en_c uuid;
  dr uuid;
  ct uuid;
  ct2 uuid;
  m1 uuid;
  rev integer;
  n integer;
  r record;
  v_fake boolean := to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null;
begin
  begin
    if not v_fake then
      -- a real Supabase database: do not send test messages; only the structure above is checked there
      raise exception 'ps_rollback';
    end if;
    create schema realtime;
    create table realtime.sent (payload jsonb, event text, topic text, private boolean);
    create function realtime.send(p_payload jsonb, p_event text, p_topic text, p_private boolean) returns void language sql as
      'insert into realtime.sent values (p_payload, p_event, p_topic, p_private)';

    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-rt-open-2026', 'Fake Realtime Open', 'fake realtime open', 2026, 'tamil_nadu', 'published', 'public');
    insert into public.players (id, display_name, name_normalized, identity_tier) values
      (pa, 'Fake Rt Alpha', 'fake rt alpha', 'multi_token'), (pc, 'Fake Rt Child', 'fake rt child', 'multi_token');
    execute 'set local role service_role';
    perform public.admin_set_age_status(v_actor, array[pa], 'adult_confirmed', 'fake admin review', 'test');
    perform public.admin_update_player(v_actor, pa, '{"is_provisional": false, "visibility": "public"}', 'test');
    ev := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 2, 'status', 'open'), 'test') ->> 'id')::uuid;
    en_a := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pa), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    en_c := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pc), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    ct := (public.admin_save_court(v_actor, null, jsonb_build_object('tournamentId', t1, 'venueId', null, 'label', 'Court 1', 'sort', 1), 'test') ->> 'id')::uuid;
    ct2 := (public.admin_save_court(v_actor, null, jsonb_build_object('tournamentId', t1, 'venueId', null, 'label', 'Court 2', 'sort', 2), 'test') ->> 'id')::uuid;
    m1 := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev, 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', en_a, 'sideB', en_c, 'scheduledAt', null, 'courtId', ct), null, 'test') ->> 'id')::uuid;
    dr := (public.admin_save_draw(v_actor, ev, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', en_a, 'group', null), jsonb_build_object('position', 2, 'entryId', en_c, 'group', null))), 'test') ->> 'id')::uuid;
    perform public.admin_publish_draw(v_actor, dr, 'test');
    rev := (select revision from public.competition_matches where id = m1);
    rev := (public.admin_live_match_status(v_actor, m1, '{"action": "start", "endStatus": null, "retiringSide": null}', rev, 'test') ->> 'revision')::integer;
    execute 'reset role';  -- the checks below read and clear the fake message table and move a match by hand

    -- the owner's live switch is OFF: a tap sends nothing
    perform pg_temp.tap(v_actor, m1, 'rally', 'A');
    if exists (select 1 from realtime.sent) then raise exception 'ASSERT FAIL: a message was sent while the live switch is off'; end if;

    -- switch on: every tap sends the public row to the match, event, court and all topics, publicly (private = false)
    perform public.admin_set_live_scores(v_actor, '{"public": true, "windowSeconds": 300}', 'test');
    delete from realtime.sent;
    perform pg_temp.tap(v_actor, m1, 'rally', 'B');
    if (select array_agg(topic order by topic) from realtime.sent where event = 'score')
       is distinct from array['live:all', 'live:court:' || ct, 'live:event:' || ev, 'live:match:' || m1] then
      raise exception 'ASSERT FAIL: the score went to the wrong topics: %', (select array_agg(topic) from realtime.sent);
    end if;
    if exists (select 1 from realtime.sent where private) then raise exception 'ASSERT FAIL: a message was sent on a private topic'; end if;
    select * into r from realtime.sent where topic = 'live:match:' || m1;
    if (r.payload ->> 'points_a')::integer <> 1 or (r.payload ->> 'points_b')::integer <> 1 or r.payload ->> 'court_id' <> ct::text then
      raise exception 'ASSERT FAIL: the broadcast row is not the live score: %', r.payload;
    end if;
    -- exactly the public view's columns, names masked by the view: the protected player is never in a message
    if (select array_agg(k order by k) from jsonb_object_keys(r.payload) k)
       is distinct from (select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'api' and table_name = 'public_competition_live') then
      raise exception 'ASSERT FAIL: the broadcast row is not exactly the public view row';
    end if;
    if exists (select 1 from realtime.sent where payload::text like '%Fake Rt Child%') then raise exception 'ASSERT FAIL: a protected player was named in a message'; end if;
    if r.payload ->> 'side_a_player1_name' <> 'Fake Rt Alpha' or (r.payload ->> 'side_b_protected')::boolean is not true then
      raise exception 'ASSERT FAIL: the named and protected sides are not as the view shows them: %', r.payload;
    end if;

    -- moving the match to another court: the old court hears 'gone', the new court the score
    delete from realtime.sent;
    update public.competition_matches set court_id = ct2 where id = m1;
    if not exists (select 1 from realtime.sent where event = 'gone' and topic = 'live:court:' || ct)
       or not exists (select 1 from realtime.sent where event = 'score' and topic = 'live:court:' || ct2) then
      raise exception 'ASSERT FAIL: a court change was not broadcast to both courts: %', (select jsonb_agg(to_jsonb(s)) from realtime.sent s);
    end if;

    -- ending the match: 'gone' with ids only
    delete from realtime.sent;
    rev := (select revision from public.competition_matches where id = m1);
    perform public.admin_live_match_status(v_actor, m1, '{"action": "end", "endStatus": "abandoned", "retiringSide": null}', rev, 'test');
    if not exists (select 1 from realtime.sent where event = 'gone' and topic = 'live:match:' || m1) then raise exception 'ASSERT FAIL: the end was not broadcast'; end if;
    if exists (select 1 from realtime.sent where event = 'gone' and (select count(*) from jsonb_object_keys(payload)) <> 3) then
      raise exception 'ASSERT FAIL: a gone message carries more than the three ids';
    end if;

    -- Realtime failing never blocks scoring
    create or replace function realtime.send(p_payload jsonb, p_event text, p_topic text, p_private boolean) returns void language plpgsql as
      $b$ begin raise exception 'fake realtime outage'; end $b$;
    n := app.competition_live_broadcast(m1);
    if n <> 0 then raise exception 'ASSERT FAIL: a failed send was counted'; end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0027_live_realtime assertions passed' as result;
