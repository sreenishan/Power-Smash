-- 0028_assertions.sql - self-check for migration 0028_owner_tournament_setup.sql (the owner adds a tournament or a player, deletes an
-- unused player or event). Run it after applying 0001..0028. It changes nothing: the behaviour tests run in a sub-transaction that is
-- rolled back, with FICTIONAL people and tournaments. It raises an exception naming the first broken rule and ends with one row `ok`.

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

create function pg_temp.expect_fail(p_sql text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    return;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure: SECURITY DEFINER, empty search_path, owner check first, service_role only
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text;
  rpcs text[] := array['public.admin_create_tournament(text,jsonb,text)', 'public.admin_create_player(text,jsonb,text)',
    'public.admin_delete_player(text,uuid,text)', 'public.admin_delete_event(text,uuid,text)'];
begin
  foreach fn in array rpcs loop
    if not (select pr.prosecdef and 'search_path=""' = any (pr.proconfig) from pg_proc pr where pr.oid = fn::regprocedure) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with search_path = ''''', fn;
    end if;
    if has_function_privilege('anon', fn, 'EXECUTE') or has_function_privilege('authenticated', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: anon or authenticated can run %', fn; end if;
    if not has_function_privilege('service_role', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: service_role cannot run %', fn; end if;
    if (select pr.prosrc from pg_proc pr where pr.oid = fn::regprocedure) !~ '\mbegin\s+perform app\.require_owner\(p_actor\);' then
      raise exception 'ASSERT FAIL: % does not call app.require_owner first', fn;
    end if;
  end loop;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back)
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  o1 text := 'c0280000-0000-4000-8000-0000000000e1';
  d jsonb := app.competition_default_ruleset();
  rec jsonb := jsonb_build_object('slug', 'fake-setup-cup-2026', 'name', 'Fake Setup Cup', 'seriesKey', 'fake setup cup', 'editionYear', 2026,
    'region', 'tamil_nadu', 'city', 'Fake City', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-20', 'endDate', '2026-12-21');
  t uuid;
  e_empty uuid;
  e_used uuid;
  p_new uuid;
  p_used uuid;
  j jsonb;
  r text := 'fake 0028 check';
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';

    -- a tournament: created pending and hidden, source admin; the same address or the same name and year is refused
    j := public.admin_create_tournament(v_actor, rec, r);
    t := (j ->> 'id')::uuid;
    if not exists (select 1 from public.tournaments where id = t and source = 'admin' and status = 'pending' and visibility = 'hidden' and start_date = '2026-12-20') then
      raise exception 'ASSERT FAIL: a new tournament is not pending, hidden and from the admin';
    end if;
    perform pg_temp.expect_code(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', v_actor, rec, r), 'INVALID', 'the same tournament twice');
    perform pg_temp.expect_code(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', v_actor, rec || '{"slug": "fake-setup-x", "startDate": null, "editionYear": null}', r), 'INVALID', 'no first day');
    perform pg_temp.expect_code(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', v_actor, rec || '{"slug": "fake-setup-y", "seriesKey": "fake y", "endDate": "2026-12-01"}', r), 'INVALID', 'last day before the first');
    perform pg_temp.expect_code(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', v_actor, rec || '{"slug": "fake-setup-z", "seriesKey": "fake z", "phone": "1"}', r), 'INVALID', 'an unknown field');
    perform pg_temp.expect_code(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', v_actor, rec || '{"slug": "fake-setup-w", "seriesKey": "fake w"}', ''), 'INVALID', 'no reason');
    execute 'reset role';
    update public.tournaments set status = 'published', visibility = 'public' where id = t;
    execute 'set local role service_role';

    -- a player: protected defaults; a duplicate name and a phone number refused
    j := public.admin_create_player(v_actor, '{"name": "Fake Setup Player", "nameNormalized": "fake setup player"}', r);
    p_new := (j ->> 'id')::uuid;
    if not exists (select 1 from public.players where id = p_new and age_status = 'unknown' and visibility = 'hidden' and noindex and created_source = 'admin') then
      raise exception 'ASSERT FAIL: a new player does not start protected';
    end if;
    perform pg_temp.expect_code(format('select public.admin_create_player(%L, %L::jsonb, %L)', v_actor, '{"name": "Fake Setup Player", "nameNormalized": "fake setup player"}', r), 'INVALID', 'the same name twice');
    perform pg_temp.expect_code(format('select public.admin_create_player(%L, %L::jsonb, %L)', v_actor, '{"name": "Fake 9876543210", "nameNormalized": "fake 9876543210"}', r), 'INVALID', 'a phone number as a name');
    j := public.admin_create_player(v_actor, '{"name": "Fake Setup Used", "nameNormalized": "fake setup used"}', r);
    p_used := (j ->> 'id')::uuid;

    -- events: one left empty, one with an entry
    e_empty := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t, 'category', 'WS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 8, 'status', 'open'), r) ->> 'id')::uuid;
    e_used := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 8, 'status', 'open'), r) ->> 'id')::uuid;
    perform public.admin_add_entry(v_actor, e_used, jsonb_build_object('players', jsonb_build_array(p_used), 'seed', null, 'status', 'confirmed'), r);

    -- deletes: in use = refused with a plain sentence and nothing removed; unused = gone, with an audit row
    perform pg_temp.expect_code(format('select public.admin_delete_event(%L, %L, %L)', v_actor, e_used, r), 'INVALID', 'deleting an event with an entry');
    perform pg_temp.expect_code(format('select public.admin_delete_player(%L, %L, %L)', v_actor, p_used, r), 'INVALID', 'deleting a player with an entry');
    if not exists (select 1 from public.tournament_events where id = e_used) or not exists (select 1 from public.players where id = p_used) then
      raise exception 'ASSERT FAIL: a refused delete removed something';
    end if;
    perform public.admin_delete_event(v_actor, e_empty, r);
    perform public.admin_delete_player(v_actor, p_new, r);
    if exists (select 1 from public.tournament_events where id = e_empty) or exists (select 1 from public.players where id = p_new) then
      raise exception 'ASSERT FAIL: an unused event or player was not deleted';
    end if;
    if (select count(*) from public.audit_log where action in ('create_tournament', 'create_player', 'delete_player', 'delete_event') and reason = r) < 5 then
      raise exception 'ASSERT FAIL: a call left no audit row';
    end if;
    if exists (select 1 from public.audit_log where action in ('create_player', 'delete_player') and diff::text ~* 'fake setup') then
      raise exception 'ASSERT FAIL: a player audit row holds a name';
    end if;
    perform pg_temp.expect_code(format('select public.admin_delete_event(%L, %L, %L)', v_actor, e_empty, r), 'NOT_FOUND', 'deleting an event twice');

    -- only the owner: an organizer of this very tournament is refused every call
    perform public.admin_create_account(v_actor, o1::uuid, jsonb_build_object('role', 'organizer', 'displayName', 'Fake Org', 'tournamentIds', jsonb_build_array(t)), r);
    perform pg_temp.expect_fail(format('select public.admin_create_tournament(%L, %L::jsonb, %L)', o1, rec || '{"slug": "fake-setup-o", "seriesKey": "fake o"}', r), 'an organizer adding a tournament');
    perform pg_temp.expect_fail(format('select public.admin_create_player(%L, %L::jsonb, %L)', o1, '{"name": "Fake Org Made", "nameNormalized": "fake org made"}', r), 'an organizer adding a player');
    perform pg_temp.expect_fail(format('select public.admin_delete_event(%L, %L, %L)', o1, e_used, r), 'an organizer deleting an event');
    perform pg_temp.expect_fail(format('select public.admin_delete_player(%L, %L, %L)', o1, p_used, r), 'an organizer deleting a player');
    execute 'reset role';

    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.admin_delete_event(%L, %L, %L)', v_actor, e_used, r), 'anon deleting an event');
    execute 'reset role';
    execute 'set local role authenticated';
    perform pg_temp.expect_fail(format('select public.admin_create_player(%L, %L::jsonb, %L)', v_actor, '{"name": "Fake Anon", "nameNormalized": "fake anon"}', r), 'authenticated adding a player');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0028_owner_tournament_setup assertions passed' as result;
