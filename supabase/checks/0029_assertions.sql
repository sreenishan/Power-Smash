-- 0029_assertions.sql - self-check for migration 0029_tournament_region.sql (the owner says an organizer's tournament is in Tamil Nadu).
-- Run it after applying 0001..0029. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with FICTIONAL
-- tournaments. It raises an exception naming the first broken rule and ends with one row `ok`.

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

-- A. structure: SECURITY DEFINER, empty search_path, owner check first, service_role only
do $$
declare
  fn text := 'public.admin_set_tournament_region(text,uuid,text,text)';
begin
  if not (select pr.prosecdef and 'search_path=""' = any (pr.proconfig) from pg_proc pr where pr.oid = fn::regprocedure) then
    raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with search_path = ''''', fn;
  end if;
  if has_function_privilege('anon', fn, 'EXECUTE') or has_function_privilege('authenticated', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: anon or authenticated can run %', fn; end if;
  if not has_function_privilege('service_role', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: service_role cannot run %', fn; end if;
  if (select pr.prosrc from pg_proc pr where pr.oid = fn::regprocedure) !~ '\mbegin\s+perform app\.require_owner\(p_actor\);' then
    raise exception 'ASSERT FAIL: % does not call app.require_owner first', fn;
  end if;
end
$$;

-- B. behaviour (rolled back)
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  o1 text := 'c0290000-0000-4000-8000-0000000000e1';
  rec jsonb := jsonb_build_object('slug', 'fake-region-cup-2026', 'name', 'Fake Region Cup', 'seriesKey', 'fake region cup', 'editionYear', 2026,
    'region', 'unknown', 'city', 'Fake Town', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-27', 'endDate', null);
  t uuid;
  p uuid := gen_random_uuid();
  j jsonb;
  r text := 'fake 0029 check';
  n_audit bigint;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';

    -- an approved tournament of unknown place: listed without a page; moved to Tamil Nadu it becomes public, and back again
    j := public.admin_create_tournament(v_actor, rec, r);
    t := (j ->> 'id')::uuid;
    perform public.admin_decide_tournament(v_actor, t, 'promote', r);
    if not exists (select 1 from public.tournaments where id = t and region = 'unknown' and visibility = 'listed_no_player_pages') then
      raise exception 'ASSERT FAIL: an approved unknown-place tournament is not listed_no_player_pages';
    end if;
    select count(*) into n_audit from public.audit_log;
    j := public.admin_set_tournament_region(v_actor, t, 'tamil_nadu', r);
    if not exists (select 1 from public.tournaments where id = t and region = 'tamil_nadu' and visibility = 'public') then
      raise exception 'ASSERT FAIL: moved to Tamil Nadu, an approved tournament is not public';
    end if;
    if (select count(*) from public.audit_log) <> n_audit + 1 then raise exception 'ASSERT FAIL: setting the region did not write exactly one audit row'; end if;
    execute 'reset role';  -- the app schema is not readable by service_role
    if not exists (select 1 from app.public_tournament_ids where id = t) then raise exception 'ASSERT FAIL: the tournament is not in the public list after the move'; end if;
    execute 'set local role service_role';
    perform public.admin_set_tournament_region(v_actor, t, 'unknown', r);
    if not exists (select 1 from public.tournaments where id = t and region = 'unknown' and visibility = 'listed_no_player_pages') then
      raise exception 'ASSERT FAIL: moved back, the tournament is not listed_no_player_pages';
    end if;

    -- a hidden one stays hidden; a pending one stays hidden
    perform public.admin_decide_tournament(v_actor, t, 'hide', r);
    perform public.admin_set_tournament_region(v_actor, t, 'tamil_nadu', r);
    if not exists (select 1 from public.tournaments where id = t and region = 'tamil_nadu' and visibility = 'hidden') then
      raise exception 'ASSERT FAIL: a hidden tournament was made visible by a region change';
    end if;
    j := public.admin_create_tournament(v_actor, rec || '{"slug": "fake-region-two", "seriesKey": "fake region two"}', r);
    perform public.admin_set_tournament_region(v_actor, (j ->> 'id')::uuid, 'tamil_nadu', r);
    if not exists (select 1 from public.tournaments where id = (j ->> 'id')::uuid and status = 'pending' and visibility = 'hidden') then
      raise exception 'ASSERT FAIL: a pending tournament was shown by a region change';
    end if;

    -- refused: international, an unknown tournament, no reason, a tournament read from video titles
    perform pg_temp.expect_code(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, t, 'international', r), 'INVALID', 'international');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, gen_random_uuid(), 'tamil_nadu', r), 'NOT_FOUND', 'an unknown tournament');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, t, 'tamil_nadu', ''), 'INVALID', 'no reason');
    execute 'reset role';
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility, source)
      values (p, 'fake-parsed-region-2026', 'Fake Parsed Region', 'fake parsed region', 2026, 'unknown', 'published', 'listed_no_player_pages', 'parsed');
    execute 'set local role service_role';
    perform pg_temp.expect_code(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, p, 'tamil_nadu', r), 'INVALID', 'a parsed tournament');

    -- only the owner: an organizer is refused; anon and authenticated cannot run it
    perform public.admin_create_account(v_actor, o1::uuid, jsonb_build_object('role', 'organizer', 'displayName', 'Fake Org', 'tournamentIds', jsonb_build_array(t)), r);
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', o1, t, 'tamil_nadu', r), 'an organizer setting the region');
    execute 'reset role';
    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, t, 'tamil_nadu', r), 'anon setting the region');
    execute 'reset role';
    execute 'set local role authenticated';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_region(%L, %L, %L, %L)', v_actor, t, 'tamil_nadu', r), 'authenticated setting the region');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0029_tournament_region assertions passed' as result;
