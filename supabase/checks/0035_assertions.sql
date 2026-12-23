-- 0035_assertions.sql - self-check for migration 0035_draw_replacement.sql (a replacement in a published draw, D-155).
-- Run it after applying 0001..0035. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with a
-- FICTIONAL tournament and players. Ends with one row `ok`.

do $$
declare
  f oid;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = pg_my_temp_schema() loop
    execute format('drop function %s', f::regprocedure);
  end loop;
end
$$;

create function pg_temp.expect_fail(p_sql text, p_like text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_like then return; end if;
    raise exception 'ASSERT FAIL: % failed with the wrong error: %', p_label, sqlerrm;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text := 'public.admin_replace_draw_entry(text,uuid,uuid,text)';
begin
  if not exists (select 1 from pg_proc where oid = fn::regprocedure and prosecdef and proconfig @> array['search_path=""']) then
    raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with an empty search_path', fn;
  end if;
  if has_function_privilege('anon', fn, 'execute') or has_function_privilege('authenticated', fn, 'execute') then
    raise exception 'ASSERT FAIL: anon or authenticated can run %', fn;
  end if;
  if not has_function_privilege('service_role', fn, 'execute') then raise exception 'ASSERT FAIL: service_role cannot run %', fn; end if;
  if (select prosrc from pg_proc where oid = fn::regprocedure) !~ '\mbegin\s+perform app\.require_competition_access\(p_actor, ' then
    raise exception 'ASSERT FAIL: % does not check access first', fn;
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'draw_slots_guard' and tgrelid = 'public.draw_slots'::regclass) then
    raise exception 'ASSERT FAIL: the draw slots guard trigger is missing';
  end if;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back)
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  t1 uuid := 'c0350000-0000-4000-8000-000000000001';
  p uuid[] := array['c0350000-0000-4000-8000-0000000000a1', 'c0350000-0000-4000-8000-0000000000a2', 'c0350000-0000-4000-8000-0000000000a3',
                    'c0350000-0000-4000-8000-0000000000a4', 'c0350000-0000-4000-8000-0000000000a5', 'c0350000-0000-4000-8000-0000000000a6']::uuid[];
  d jsonb := app.competition_default_ruleset();
  ev uuid;
  ev2 uuid;
  en uuid[] := array[]::uuid[];
  other uuid;
  dr uuid;
  m1 uuid;
  m2 uuid;
  rev integer;
  j jsonb;
  i integer;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-replace-open-2026', 'Fake Replace Open', 'fake replace open', 2026, 'tamil_nadu', 'published', 'public');
    for i in 1..6 loop
      insert into public.players (id, display_name, name_normalized, identity_tier)
        values (p[i], 'Fake Replace ' || i, 'fake replace ' || i, 'multi_token');
    end loop;
    ev := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 5, 'status', 'open'), 'test') ->> 'id')::uuid;
    ev2 := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'WS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 4, 'status', 'open'), 'test') ->> 'id')::uuid;
    -- four confirmed entries, a fifth on the waiting list, a sixth player entered in another event
    for i in 1..4 loop
      en := en || (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    end loop;
    en := en || (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(p[5]), 'seed', null, 'status', 'waitlisted'), 'test') ->> 'id')::uuid;
    other := (public.admin_add_entry(v_actor, ev2, jsonb_build_object('players', jsonb_build_array(p[6]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    m1 := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev, 'roundCode', 'SF', 'matchNumber', 1, 'groupLabel', null, 'sideA', en[1], 'sideB', en[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m2 := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev, 'roundCode', 'SF', 'matchNumber', 2, 'groupLabel', null, 'sideA', en[3], 'sideB', en[4], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    dr := (public.admin_save_draw(v_actor, ev, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', en[1], 'group', null), jsonb_build_object('position', 2, 'entryId', en[2], 'group', null),
      jsonb_build_object('position', 3, 'entryId', en[3], 'group', null), jsonb_build_object('position', 4, 'entryId', en[4], 'group', null))), 'test') ->> 'id')::uuid;

    -- a draft draw: refused (change places by hand instead)
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[1], en[5], 'test'), 'INVALID: the draw is not published%', 'draft draw');
    perform public.admin_publish_draw(v_actor, dr, 'test');

    -- the guard still refuses any other change of a published draw's slots
    perform pg_temp.expect_fail(format('update public.draw_slots set entry_id = %L where draw_id = %L and position = 1', en[5], dr), 'INVALID: the slots of a published draw cannot change%', 'direct slot change');
    perform pg_temp.expect_fail(format('select set_config(''app.draw_replace'', ''on'', true); update public.draw_slots set position = 9 where draw_id = %L and position = 1', dr), 'INVALID: the slots of a published draw cannot change%', 'position change with the switch on');
    perform set_config('app.draw_replace', 'off', true);

    -- refused: an entry of another event, an entry already in the draw, a missing reason
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[1], other, 'test'), 'INVALID: the replacement must be an entry of the same event%', 'other event');
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[1], en[3], 'test'), 'INVALID: the replacement is already in the draw%', 'already in the draw');
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[1], en[5], ''), '%', 'no reason');

    -- the replacement: entry 1 (still active) leaves, the waiting-list entry 5 takes place 1 and match 1
    rev := (select revision from public.competition_matches where id = m1);
    j := public.admin_replace_draw_entry(v_actor, en[1], en[5], 'fake 0035 check');
    if (j ->> 'position')::integer <> 1 or not (j ->> 'oldWithdrawn')::boolean or (j ->> 'matchesChanged')::integer <> 1 then
      raise exception 'ASSERT FAIL: unexpected result %', j;
    end if;
    if (select status from public.event_entries where id = en[1]) <> 'withdrawn'
       or exists (select 1 from public.event_entry_players where entry_id = en[1]) then
      raise exception 'ASSERT FAIL: the leaving entry was not withdrawn';
    end if;
    if (select status from public.event_entries where id = en[5]) <> 'confirmed' then raise exception 'ASSERT FAIL: the replacement is not confirmed'; end if;
    if (select entry_id from public.draw_slots where draw_id = dr and position = 1) <> en[5] then raise exception 'ASSERT FAIL: the slot was not changed'; end if;
    if (select side_a_entry from public.competition_matches where id = m1) <> en[5]
       or (select revision from public.competition_matches where id = m1) <> rev + 1 then
      raise exception 'ASSERT FAIL: match 1 does not show the replacement with a new revision';
    end if;
    if (select status from public.draws where id = dr) <> 'published' then raise exception 'ASSERT FAIL: the draw status changed'; end if;
    if not exists (select 1 from public.audit_log a where a.action = 'replace_draw_entry' and a.entity_id = dr::text and a.reason = 'fake 0035 check') then
      raise exception 'ASSERT FAIL: no audit row';
    end if;
    if coalesce(current_setting('app.draw_replace', true), '') = 'on' then raise exception 'ASSERT FAIL: the replacement switch was left on'; end if;

    -- a withdrawn entry can no longer be put back in; a leaving entry that is no longer in the draw is refused
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[5], en[1], 'test'), 'INVALID: the replacement entry is withdrawn%', 'withdrawn replacement');
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[1], en[5], 'test'), 'INVALID: the entry is not in the draw%', 'not in the draw');

    -- once match 2 has a result recorded, its entries cannot be replaced (record a walkover instead)
    perform public.admin_withdraw_entry(v_actor, en[4], 'test');
    rev := (select revision from public.competition_matches where id = m2);
    perform public.admin_record_result(v_actor, m2, jsonb_build_object('status', 'walkover', 'games', '[]'::jsonb, 'walkoverWinner', 'A', 'retiringSide', null), rev, 'test');
    en := en || (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(p[1]), 'seed', null, 'status', 'waitlisted'), 'test') ->> 'id')::uuid;
    perform pg_temp.expect_fail(format('select public.admin_replace_draw_entry(%L, %L, %L, %L)', v_actor, en[4], en[6], 'test'), 'INVALID: the entry has already started or played a match%', 'played match');

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0035_draw_replacement assertions passed' as result;
