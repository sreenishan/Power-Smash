-- 0030_assertions.sql - self-check for migration 0030_tournament_posters.sql (poster buckets and admin_set_tournament_poster).
-- Run it after applying 0001..0030 on the Supabase project (it reads storage.buckets, which plain PostgreSQL does not have). It changes
-- nothing: the behaviour tests run in a sub-transaction that is rolled back, with FICTIONAL tournaments. Ends with one row `ok`.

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

-- A. buckets: uploads private, posters public, both JPEG only and 1.5 MB; no storage policy names either bucket
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'poster-uploads' and not public and file_size_limit = 1500000 and allowed_mime_types = array['image/jpeg']) then
    raise exception 'ASSERT FAIL: bucket poster-uploads is missing, public, or has the wrong limits';
  end if;
  if not exists (select 1 from storage.buckets where id = 'tournament-posters' and public and file_size_limit = 1500000 and allowed_mime_types = array['image/jpeg']) then
    raise exception 'ASSERT FAIL: bucket tournament-posters is missing, not public, or has the wrong limits';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and (coalesce(qual, '') ~ '(poster-uploads|tournament-posters)' or coalesce(with_check, '') ~ '(poster-uploads|tournament-posters)')) then
    raise exception 'ASSERT FAIL: a storage policy names a poster bucket (uploads must go through the service role only)';
  end if;
end
$$;

-- B. structure: SECURITY DEFINER, empty search_path, owner check first, service_role only
do $$
declare
  fn text := 'public.admin_set_tournament_poster(text,uuid,text,text)';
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

-- C. behaviour (rolled back)
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  rec jsonb := jsonb_build_object('slug', 'fake-poster-cup-2026', 'name', 'Fake Poster Cup', 'seriesKey', 'fake poster cup', 'editionYear', 2026,
    'region', 'tamil_nadu', 'city', 'Fake Town', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-27', 'endDate', null);
  good text := '0123456789abcdef0123456789abcdef.jpg';
  t uuid;
  j jsonb;
  r text := 'fake 0030 check';
  n_audit bigint;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';

    j := public.admin_create_tournament(v_actor, rec, r);
    t := (j ->> 'id')::uuid;
    select count(*) into n_audit from public.audit_log;
    perform public.admin_set_tournament_poster(v_actor, t, good, r);
    if not exists (select 1 from public.tournaments where id = t and poster_path = good) then raise exception 'ASSERT FAIL: the poster was not set'; end if;
    if (select count(*) from public.audit_log) <> n_audit + 1 then raise exception 'ASSERT FAIL: setting the poster did not write exactly one audit row'; end if;
    perform public.admin_set_tournament_poster(v_actor, t, null, r);
    if not exists (select 1 from public.tournaments where id = t and poster_path is null) then raise exception 'ASSERT FAIL: the poster was not cleared'; end if;

    perform pg_temp.expect_code(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, t, '../creatives/x.jpg', r), 'INVALID', 'a path outside the bucket');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, t, 'https://example.com/x.jpg', r), 'INVALID', 'a link');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, t, good, ''), 'INVALID', 'no reason');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, gen_random_uuid(), good, r), 'NOT_FOUND', 'an unknown tournament');
    execute 'reset role';

    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, t, good, r), 'anon setting a poster');
    execute 'reset role';
    execute 'set local role authenticated';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_poster(%L, %L, %L, %L)', v_actor, t, good, r), 'authenticated setting a poster');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0030_tournament_posters assertions passed' as result;
