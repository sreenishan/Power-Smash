-- 0033_assertions.sql - self-check for migration 0033_owner_checks.sql (owner checks in the archive functions, D-153).
-- Run it after applying 0001..0033. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with
-- FICTIONAL data. Ends with one row `ok`.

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

-- A. structure: the nine functions check the owner first and are still service_role only
do $$
declare
  fn text;
  seq text;
begin
  foreach fn in array array[
    'public.admin_merge_players(text,uuid,uuid,text,boolean)',
    'public.admin_rename_player(text,uuid,text,text,text,text)',
    'public.admin_set_age_status(text,uuid[],text,text,text,boolean)',
    'public.admin_release_suppression(text,uuid,text)',
    'public.admin_update_video(text,text,jsonb,boolean,text)',
    'public.admin_update_match(text,uuid,jsonb,boolean,text)',
    'public.admin_update_player(text,uuid,jsonb,text)'
  ] loop
    if to_regprocedure(fn) is null then raise exception 'ASSERT FAIL: % is missing (check the argument types)', fn; end if;
  end loop;
  for fn in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('admin_merge_players', 'admin_split_player', 'admin_rename_player', 'admin_set_age_status',
              'admin_emergency_hide', 'admin_release_suppression', 'admin_update_video', 'admin_update_match', 'admin_update_player') loop
    if (select pr.prosrc from pg_proc pr where pr.oid = fn::regprocedure) !~ '\mbegin\s+perform app\.require_owner\(p_actor\);' then
      raise exception 'ASSERT FAIL: % does not call app.require_owner first', fn;
    end if;
    if not (select pr.prosecdef and 'search_path=""' = any (pr.proconfig) from pg_proc pr where pr.oid = fn::regprocedure) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with search_path = ''''', fn;
    end if;
    if has_function_privilege('anon', fn, 'EXECUTE') or has_function_privilege('authenticated', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: anon or authenticated can run %', fn; end if;
    if not has_function_privilege('service_role', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: service_role cannot run %', fn; end if;
  end loop;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('admin_merge_players', 'admin_split_player', 'admin_rename_player', 'admin_set_age_status',
      'admin_emergency_hide', 'admin_release_suppression', 'admin_update_video', 'admin_update_match', 'admin_update_player')) <> 9 then
    raise exception 'ASSERT FAIL: expected exactly nine archive admin functions';
  end if;
  foreach seq in array array[pg_get_serial_sequence('public.video_title_history', 'id'), pg_get_serial_sequence('public.audit_log', 'id'), pg_get_serial_sequence('public.match_score_events', 'id')] loop
    if seq is null then raise exception 'ASSERT FAIL: a sequence is missing'; end if;
    if has_sequence_privilege('anon', seq, 'USAGE') or has_sequence_privilege('authenticated', seq, 'USAGE') then raise exception 'ASSERT FAIL: anon or authenticated can use %', seq; end if;
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'tournaments_entry_info_text_check' and conrelid = 'public.tournaments'::regclass) then
    raise exception 'ASSERT FAIL: the entry_info check is missing';
  end if;
end
$$;

-- B. behaviour (rolled back)
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  t uuid := 'd3300000-0000-4000-8000-000000000001';
  p uuid := 'd3300000-0000-4000-8000-000000000002';
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, visibility, status)
      values (t, 'fake-0033-cup-2026', 'Fake 0033 Cup', 'fake 0033 cup', 2026, 'tamil_nadu', 'hidden', 'pending');
    insert into public.players (id, display_name, name_normalized) values (p, 'Fake Zeroes', 'fake zeroes');

    -- the entry info check: a phone number or email is refused, plain text passes
    update public.tournaments set entry_info = 'Entry Rs 300, last date 15 January' where id = t;
    perform pg_temp.expect_fail(format('update public.tournaments set entry_info = %L where id = %L', 'Call 90000 00000', t), 'a phone number in entry_info');
    perform pg_temp.expect_fail(format('update public.tournaments set entry_info = %L where id = %L', 'mail fake@example.com', t), 'an email in entry_info');

    execute 'set local role service_role';
    -- the owner may rename; anyone else, a made-up name or an empty one is refused
    perform public.admin_rename_player(v_actor, p, 'Fake Zeroes Two', 'fake zeroes two', 'fake 0033 check', null);
    perform pg_temp.expect_fail(format('select public.admin_rename_player(%L, %L, %L, %L, %L, null)', '22222222-2222-4222-8222-222222222222', p, 'Fake X', 'fake x', 'r'), 'a rename by someone who is not the owner');
    perform pg_temp.expect_fail(format('select public.admin_rename_player(%L, %L, %L, %L, %L, null)', 'fake-admin', p, 'Fake X', 'fake x', 'r'), 'a rename with a made-up actor');
    perform pg_temp.expect_fail(format('select public.admin_update_player(%L, %L, %L::jsonb, %L)', 'fake-admin', p, '{"district": "Fake"}', 'r'), 'an update with a made-up actor');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0033_owner_checks assertions passed' as result;
