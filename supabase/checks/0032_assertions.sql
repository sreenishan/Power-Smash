-- 0032_assertions.sql - self-check for migration 0032_tournament_status.sql (mark a tournament completed or cancelled, D-146).
-- Run it after applying 0001..0032. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with
-- FICTIONAL data. Ends with one row `ok`.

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

-- A. structure: SECURITY DEFINER, search_path '', service_role only, owner check first
do $$
declare
  fn text := 'public.admin_set_tournament_status(text,uuid,text,text)';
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
  rec jsonb := jsonb_build_object('slug', 'fake-status-cup-2026', 'name', 'Fake Status Cup', 'seriesKey', 'fake status cup', 'editionYear', 2026,
    'region', 'tamil_nadu', 'city', 'Fake Town', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-27', 'endDate', null);
  t uuid;
  j jsonb;
  r text := 'fake 0032 check';
  n_audit bigint;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';

    j := public.admin_create_tournament(v_actor, rec, r);
    t := (j ->> 'id')::uuid;
    -- a tournament that is not approved yet is refused
    perform pg_temp.expect_code(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, t, 'completed', r), 'INVALID', 'a pending tournament');
    perform public.admin_decide_tournament(v_actor, t, 'promote', r);
    select count(*) into n_audit from public.audit_log;
    j := public.admin_set_tournament_status(v_actor, t, 'completed', r);
    if (select status from public.tournaments where id = t) <> 'completed' then raise exception 'ASSERT FAIL: not completed'; end if;
    if (select count(*) from public.audit_log) <> n_audit + 1 then raise exception 'ASSERT FAIL: expected exactly one audit row'; end if;
    j := public.admin_set_tournament_status(v_actor, t, 'completed', r);
    if (j ->> 'changed')::boolean then raise exception 'ASSERT FAIL: the same status reported a change'; end if;
    perform public.admin_set_tournament_status(v_actor, t, 'cancelled', r);
    perform public.admin_set_tournament_status(v_actor, t, 'published', r);
    if (select status from public.tournaments where id = t) <> 'published' then raise exception 'ASSERT FAIL: not set back to published'; end if;

    perform pg_temp.expect_code(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, t, 'rejected', r), 'INVALID', 'a status outside the three');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, t, 'completed', ''), 'INVALID', 'no reason');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, gen_random_uuid(), 'completed', r), 'NOT_FOUND', 'an unknown tournament');
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', '22222222-2222-4222-8222-222222222222', t, 'completed', r), 'an actor who is not the owner');
    execute 'reset role';

    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, t, 'completed', r), 'anon');
    execute 'reset role';
    execute 'set local role authenticated';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_status(%L, %L, %L, %L)', v_actor, t, 'completed', r), 'authenticated');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0032_tournament_status assertions passed' as result;
