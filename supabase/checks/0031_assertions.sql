-- 0031_assertions.sql - self-check for migration 0031_tournament_listing_details.sql (organizer details on the tournament page, D-141).
-- Run it after applying 0001..0031. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with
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

-- A. structure: RLS on, nothing for anon or authenticated on the table, the view readable, the function owner-only
do $$
declare
  fn text := 'public.admin_set_tournament_listing_details(text,uuid,jsonb,text)';
begin
  if not (select relrowsecurity from pg_class where oid = 'public.tournament_listing_details'::regclass) then raise exception 'ASSERT FAIL: RLS is off on tournament_listing_details'; end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tournament_listing_details') then raise exception 'ASSERT FAIL: tournament_listing_details has a policy'; end if;
  if has_table_privilege('anon', 'public.tournament_listing_details', 'SELECT') or has_table_privilege('authenticated', 'public.tournament_listing_details', 'SELECT') then
    raise exception 'ASSERT FAIL: anon or authenticated can read the table';
  end if;
  if not has_table_privilege('anon', 'api.public_tournament_listing_details', 'SELECT') then raise exception 'ASSERT FAIL: anon cannot read the public view'; end if;
  if has_table_privilege('anon', 'api.public_tournament_listing_details', 'INSERT') then raise exception 'ASSERT FAIL: anon can write the public view'; end if;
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

-- B. the text check
do $$
begin
  if not app.listing_text_ok('Rs 500 per player') then raise exception 'ASSERT FAIL: a fee was refused'; end if;
  if not app.listing_text_ok('Last date 15-01-2027, ask at the venue desk') then raise exception 'ASSERT FAIL: a date was refused'; end if;
  if not app.listing_text_ok(null) then raise exception 'ASSERT FAIL: null was refused'; end if;
  if app.listing_text_ok('Call 90000 00000') then raise exception 'ASSERT FAIL: a mobile number passed'; end if;
  if app.listing_text_ok('WhatsApp +91-90000-00000') then raise exception 'ASSERT FAIL: a +91 number passed'; end if;
  if app.listing_text_ok('Landline 0424 2000000') then raise exception 'ASSERT FAIL: a landline passed'; end if;
  if app.listing_text_ok('mail fake@example.com') then raise exception 'ASSERT FAIL: an email passed'; end if;
  if app.listing_text_ok('mail fake [at] example') then raise exception 'ASSERT FAIL: an [at] email passed'; end if;
  if app.listing_text_ok('see www.example.com') then raise exception 'ASSERT FAIL: a web address passed'; end if;
  if app.listing_text_ok('Fake' || chr(8238) || 'Cup') then raise exception 'ASSERT FAIL: a direction override passed'; end if;
end
$$;

-- C. behaviour (rolled back)
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  rec jsonb := jsonb_build_object('slug', 'fake-details-cup-2026', 'name', 'Fake Details Cup', 'seriesKey', 'fake details cup', 'editionYear', 2026,
    'region', 'tamil_nadu', 'city', 'Fake Town', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-27', 'endDate', null);
  good jsonb := jsonb_build_object('organization', 'Fake Association', 'categories', 'U13 boys singles, Open doubles', 'ageGroups', 'U13, Open',
    'entryFee', 'Rs 500 per player', 'registrationDetails', 'Last date 15-01-2027.', 'registrationLink', 'https://forms.example.com/fake');
  t uuid;
  j jsonb;
  r text := 'fake 0031 check';
  n_audit bigint;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';

    j := public.admin_create_tournament(v_actor, rec, r);
    t := (j ->> 'id')::uuid;
    select count(*) into n_audit from public.audit_log;
    j := public.admin_set_tournament_listing_details(v_actor, t, good, r);
    if jsonb_array_length(j -> 'changed') <> 6 then raise exception 'ASSERT FAIL: expected six changed fields, got %', j -> 'changed'; end if;
    if not exists (select 1 from public.tournament_listing_details where tournament_id = t and entry_fee = 'Rs 500 per player' and registration_url = 'https://forms.example.com/fake') then
      raise exception 'ASSERT FAIL: the details were not stored';
    end if;
    if (select count(*) from public.audit_log) <> n_audit + 1 then raise exception 'ASSERT FAIL: setting the details did not write exactly one audit row'; end if;
    j := public.admin_set_tournament_listing_details(v_actor, t, good - 'entryFee', r);
    if (j -> 'changed') <> '["entryFee"]'::jsonb then raise exception 'ASSERT FAIL: clearing one field reported %', j -> 'changed'; end if;
    if (select entry_fee from public.tournament_listing_details where tournament_id = t) is not null then raise exception 'ASSERT FAIL: the fee was not cleared'; end if;

    perform pg_temp.expect_code(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, jsonb_build_object('registrationDetails', 'Call 90000 00000'), r), 'INVALID', 'a phone number');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, jsonb_build_object('registrationLink', 'http://example.com'), r), 'INVALID', 'an http link');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, jsonb_build_object('registrationLink', 'https://user@example.com'), r), 'INVALID', 'a link with a user name');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, good, ''), 'INVALID', 'no reason');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, gen_random_uuid(), good, r), 'NOT_FOUND', 'an unknown tournament');
    execute 'reset role';

    -- the public view shows only tournaments the site shows: this one is pending and hidden
    if exists (select 1 from api.public_tournament_listing_details where tournament_id = t) then raise exception 'ASSERT FAIL: a hidden tournament''s details are public'; end if;

    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, good, r), 'anon setting details');
    perform pg_temp.expect_fail('select * from public.tournament_listing_details', 'anon reading the table');
    execute 'reset role';
    execute 'set local role authenticated';
    perform pg_temp.expect_fail(format('select public.admin_set_tournament_listing_details(%L, %L, %L::jsonb, %L)', v_actor, t, good, r), 'authenticated setting details');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0031_tournament_listing_details assertions passed' as result;
