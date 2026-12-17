-- 0026_assertions.sql - self-check for migration 0026_live_corrections.sql (score corrections, D-130). Run it after applying 0001..0026.
-- It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with a FICTIONAL tournament and players. It
-- raises an exception naming the first broken rule and ends with one row `ok`.

do $$
declare
  f oid;
begin
  -- drop helpers a combined run of the checks may have left in this session
  for f in select p.oid from pg_proc p where p.pronamespace = pg_my_temp_schema() loop
    execute format('drop function %s', f::regprocedure);
  end loop;
end
$$;

create function pg_temp.expect_code(p_sql text, p_code text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_code || ':%' then return; end if;
    raise exception 'ASSERT FAIL: % failed with the wrong error: %', p_label, sqlerrm;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

-- one tap (or correction) with a fresh key at the current sequence, the way the console sends it
create function pg_temp.tap(p_actor text, p_match uuid, p_kind text, p_side text, p_a integer default null, p_b integer default null)
returns jsonb language plpgsql as $f$
declare
  v_seq integer;
  v_rec jsonb;
begin
  select coalesce(max(e.seq), 0) into v_seq from public.match_score_events e where e.match_id = p_match;
  v_rec := jsonb_build_object('kind', p_kind, 'side', p_side, 'key', 'k' || md5(random()::text), 'expectedSeq', v_seq);
  if p_kind = 'correction' then v_rec := v_rec || jsonb_build_object('pointsA', p_a, 'pointsB', p_b); end if;
  return public.admin_live_score(p_actor, p_match, v_rec);
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text;
begin
  if not exists (select 1 from pg_constraint where conname = 'match_score_events_correction_points' and conrelid = 'public.match_score_events'::regclass) then
    raise exception 'ASSERT FAIL: the correction points constraint is missing';
  end if;
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'match_score_events_kind_check' and conrelid = 'public.match_score_events'::regclass)) not like '%correction%' then
    raise exception 'ASSERT FAIL: the kind check does not allow a correction';
  end if;
  foreach fn in array array['app.competition_live_split(text,jsonb)', 'app.competition_live_correct(text,text,integer,integer,text,jsonb)',
                            'app.competition_live_replay(uuid,jsonb)', 'public.admin_live_score(text,uuid,jsonb)'] loop
    if has_function_privilege('anon', fn, 'execute') or has_function_privilege('authenticated', fn, 'execute') then
      raise exception 'ASSERT FAIL: % is callable by an API role', fn;
    end if;
  end loop;
  if not has_function_privilege('service_role', 'public.admin_live_score(text,uuid,jsonb)', 'execute') then
    raise exception 'ASSERT FAIL: service_role cannot call admin_live_score';
  end if;
  if not exists (select 1 from pg_proc where oid = 'public.admin_live_score(text,uuid,jsonb)'::regprocedure and prosecdef
                 and proconfig @> array['search_path=""']) then
    raise exception 'ASSERT FAIL: admin_live_score is not SECURITY DEFINER with an empty search_path';
  end if;
  -- the pure correction: level first, then the leader, then the server's point; finished games kept
  if app.competition_live_correct('', 'A', 3, 1, 'A', app.competition_default_ruleset()) <> 'ABAA' then
    raise exception 'ASSERT FAIL: the correction run for 3-1 A serving is not ABAA: %', app.competition_live_correct('', 'A', 3, 1, 'A', app.competition_default_ruleset());
  end if;
  if app.competition_live_correct(repeat('A', 21) || 'B', 'A', 2, 2, 'B', app.competition_default_ruleset()) <> repeat('A', 21) || 'ABAB' then
    raise exception 'ASSERT FAIL: a correction in game 2 changed game 1';
  end if;
end
$$;

-- every score 0..30 x 0..30 x server: accepted exactly when the rules allow it (the same sweep as tests/live-scores/corrections.test.ts),
-- and an accepted run lands on the score with the named server, without ending the game on the way
do $$
declare
  d jsonb := app.competition_default_ruleset();
  a integer;
  b integer;
  sv text;
  run text;
  ok boolean;
  expect boolean;
  x integer;
  y integer;
  i integer;
begin
  for a in 0 .. 30 loop
    for b in 0 .. 30 loop
      foreach sv in array array['A', 'B'] loop
        continue when a + b = 0 and sv = 'A';  -- "already the score" (first server A, nothing played)
        begin
          run := app.competition_live_correct('', 'A', a, b, sv, d);
          ok := true;
        exception when others then
          ok := false;
        end;
        expect := not app.competition_game_over(a, b, d) and (case when a + b = 0 then sv = 'A' else
          (case when sv = 'A' then a else b end) > 0
          and not app.competition_game_over(a - (case when sv = 'A' then 1 else 0 end), b - (case when sv = 'B' then 1 else 0 end), d) end);
        if ok <> expect then raise exception 'ASSERT FAIL: correction to %-% with % serving: accepted %, expected %', a, b, sv, ok, expect; end if;
        if ok then
          x := 0;
          y := 0;
          for i in 1 .. length(run) loop
            if substr(run, i, 1) = 'A' then x := x + 1; else y := y + 1; end if;
            if app.competition_game_over(x, y, d) then raise exception 'ASSERT FAIL: the run for %-% ends the game at %-%', a, b, x, y; end if;
          end loop;
          if x <> a or y <> b or (a + b > 0 and right(run, 1) <> sv) then raise exception 'ASSERT FAIL: the run for %-% % is %', a, b, sv, run; end if;
        end if;
      end loop;
    end loop;
  end loop;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back)
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_editor uuid := '22222222-2222-4222-8222-222222222222';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  t1 uuid := 'c0260000-0000-4000-8000-000000000001';
  t9 uuid := 'c0260000-0000-4000-8000-000000000009';
  v_sco text := 'c0260000-0000-4000-8000-0000000000e1';
  v_sco9 text := 'c0260000-0000-4000-8000-0000000000e9';
  pa uuid := 'c0260000-0000-4000-8000-0000000000b1';
  pb uuid := 'c0260000-0000-4000-8000-0000000000b2';
  d jsonb := app.competition_default_ruleset();
  ev uuid;
  en_a uuid;
  en_b uuid;
  dr uuid;
  m1 uuid;
  rev integer;
  j jsonb;
  n integer;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner'), (v_editor, 'editor', 'Fake Editor');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-fix-open-2026', 'Fake Fix Open', 'fake fix open', 2026, 'tamil_nadu', 'published', 'public'),
      (t9, 'fake-fix-other-2026', 'Fake Fix Other', 'fake fix other', 2026, 'tamil_nadu', 'published', 'public');
    insert into public.players (id, display_name, name_normalized, identity_tier) values
      (pa, 'Fake Fix Alpha', 'fake fix alpha', 'multi_token'), (pb, 'Fake Fix Beta', 'fake fix beta', 'multi_token');
    execute 'set local role service_role';
    ev := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 2, 'status', 'open'), 'test') ->> 'id')::uuid;
    en_a := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pa), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    en_b := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pb), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    m1 := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev, 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', en_a, 'sideB', en_b, 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    dr := (public.admin_save_draw(v_actor, ev, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', en_a, 'group', null), jsonb_build_object('position', 2, 'entryId', en_b, 'group', null))), 'test') ->> 'id')::uuid;
    perform public.admin_publish_draw(v_actor, dr, 'test');
    perform public.admin_live_score(v_actor, m1, '{"kind": "first_server", "side": "A", "key": "fake-fix-fs01", "expectedSeq": 0}');

    -- before the start: no correction
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": "A", "key": "fake-fix-0001", "expectedSeq": 1, "pointsA": 3, "pointsB": 1}')$q$, v_actor, m1), 'INVALID', 'a correction before the start');
    rev := (select revision from public.competition_matches where id = m1);
    rev := (public.admin_live_match_status(v_actor, m1, '{"action": "start", "endStatus": null, "retiringSide": null}', rev, 'test') ->> 'revision')::integer;

    -- record shape
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": "A", "key": "fake-fix-0001", "expectedSeq": 1}')$q$, v_actor, m1), 'INVALID', 'a correction without scores');
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "rally", "side": "A", "key": "fake-fix-0001", "expectedSeq": 1, "pointsA": 3, "pointsB": 1}')$q$, v_actor, m1), 'INVALID', 'a rally with scores');
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": null, "key": "fake-fix-0001", "expectedSeq": 1, "pointsA": 3, "pointsB": 1}')$q$, v_actor, m1), 'INVALID', 'a correction without a server');
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": "A", "key": "fake-fix-0001", "expectedSeq": 1, "pointsA": 31, "pointsB": 1}')$q$, v_actor, m1), 'INVALID', 'a score above 30');
    -- the rules (nothing is stored when refused)
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 21, 5)$q$, v_actor, m1), 'INVALID', 'a score that ends the game');
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 0, 4)$q$, v_actor, m1), 'INVALID', 'a server with no points');
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 20, 21)$q$, v_actor, m1), 'INVALID', 'A serving at 20-21');
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 0, 0)$q$, v_actor, m1), 'INVALID', 'a correction that changes nothing');
    if (select count(*) from public.match_score_events where match_id = m1) <> 1 then raise exception 'ASSERT FAIL: a refused correction was stored'; end if;

    -- a correction, play on, undo the point, undo the correction
    perform pg_temp.tap(v_actor, m1, 'rally', 'A');
    perform pg_temp.tap(v_actor, m1, 'rally', 'B');
    j := pg_temp.tap(v_actor, m1, 'correction', 'B', 9, 11);
    if (j #>> '{state,pointsA}')::integer <> 9 or (j #>> '{state,pointsB}')::integer <> 11 or j #>> '{state,server}' <> 'B'
       or j #>> '{state,entryKinds}' <> 'rrc' or j #>> '{state,correctionBefore}' <> 'AB' then
      raise exception 'ASSERT FAIL: the correction did not set 9-11 with B serving: %', j;
    end if;
    if (select points_a from public.match_live_state where match_id = m1) <> 9 then raise exception 'ASSERT FAIL: the live row was not updated by the correction'; end if;
    j := pg_temp.tap(v_actor, m1, 'rally', 'A');
    if (j #>> '{state,pointsA}')::integer <> 10 or j #>> '{state,server}' <> 'A' then raise exception 'ASSERT FAIL: play after a correction: %', j; end if;
    j := pg_temp.tap(v_actor, m1, 'undo', null);
    j := pg_temp.tap(v_actor, m1, 'undo', null);
    if (j #>> '{state,pointsA}')::integer <> 1 or (j #>> '{state,pointsB}')::integer <> 1 or (j #>> '{state,entries}')::integer <> 2 then
      raise exception 'ASSERT FAIL: undo did not take back the whole correction: %', j;
    end if;

    -- idempotent retry of a correction, and the same key for a different correction
    n := (select max(seq) from public.match_score_events where match_id = m1);
    j := public.admin_live_score(v_actor, m1, jsonb_build_object('kind', 'correction', 'side', 'A', 'key', 'fake-fix-same', 'expectedSeq', n, 'pointsA', 5, 'pointsB', 3));
    j := public.admin_live_score(v_actor, m1, jsonb_build_object('kind', 'correction', 'side', 'A', 'key', 'fake-fix-same', 'expectedSeq', n, 'pointsA', 5, 'pointsB', 3));
    if (j ->> 'duplicate')::boolean is not true then raise exception 'ASSERT FAIL: a retried correction was not a duplicate: %', j; end if;
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": "A", "key": "fake-fix-same", "expectedSeq": %s, "pointsA": 6, "pointsB": 3}')$q$, v_actor, m1, n), 'INVALID', 'the same key for another correction');
    -- another device: STALE
    perform pg_temp.expect_code(format($q$select public.admin_live_score(%L, %L, '{"kind": "correction", "side": "A", "key": "fake-fix-0002", "expectedSeq": %s, "pointsA": 7, "pointsB": 3}')$q$, v_actor, m1, n), 'STALE', 'a correction from a device with an old score');

    -- who may correct: an assigned scorer yes, a scorer of another tournament and an editor no
    perform public.admin_create_account(v_actor, v_sco::uuid, jsonb_build_object('role', 'scorer', 'displayName', 'Fake Fix Scorer', 'tournamentIds', jsonb_build_array(t1)), 'test');
    perform public.admin_create_account(v_actor, v_sco9::uuid, jsonb_build_object('role', 'scorer', 'displayName', 'Fake Other Scorer', 'tournamentIds', jsonb_build_array(t9)), 'test');
    perform public.admin_set_organizer_access(v_actor, true, 'test');
    j := pg_temp.tap(v_sco, m1, 'correction', 'B', 5, 6);
    if (j #>> '{state,pointsB}')::integer <> 6 then raise exception 'ASSERT FAIL: an assigned scorer could not correct: %', j; end if;
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 7, 6)$q$, v_sco9, m1), 'FORBIDDEN', 'a scorer of another tournament correcting');
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'correction', 'A', 7, 6)$q$, v_editor, m1), 'FORBIDDEN', 'an editor correcting');

    -- paused: a correction is allowed, a rally is not
    rev := (public.admin_live_match_status(v_actor, m1, '{"action": "pause", "endStatus": null, "retiringSide": null}', rev, 'test') ->> 'revision')::integer;
    j := pg_temp.tap(v_actor, m1, 'correction', 'A', 8, 6);
    if (j #>> '{state,pointsA}')::integer <> 8 then raise exception 'ASSERT FAIL: a correction while paused: %', j; end if;
    perform pg_temp.expect_code(format($q$select pg_temp.tap(%L, %L, 'rally', 'A')$q$, v_actor, m1), 'INVALID', 'a rally while paused');

    -- audit: corrections with numbers, never a name; the log is still append-only
    if (select count(*) from public.audit_log where action = 'live_correction' and entity_id = m1::text) < 3 then
      raise exception 'ASSERT FAIL: corrections are not audited';
    end if;
    if exists (select 1 from public.audit_log where action = 'live_correction' and (diff::text like '%Fake%')) then
      raise exception 'ASSERT FAIL: a correction audit row holds a name';
    end if;
    begin
      update public.match_score_events set points_a = 1 where match_id = m1;
      raise exception 'ASSERT FAIL: the rally log could be changed';
    exception when insufficient_privilege then null;
    end;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0026_live_corrections assertions passed' as result;
