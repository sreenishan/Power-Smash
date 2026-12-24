-- 0038_assertions.sql - self-check for migration 0038_registration_groups.sql (one registration for several events, club and district,
-- the last day to register).
-- Run it after applying 0001..0038. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with
-- FICTIONAL tournaments, names and phone numbers. Safe on the live project (like 0036). Ends with one row `ok`.

create or replace function pg_temp.expect_code(p_sql text, p_code text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_code || '%' then return; end if;
    raise exception 'ASSERT FAIL: % failed with the wrong error: %', p_label, sqlerrm;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

create or replace function pg_temp.expect_fail(p_sql text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    return;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

create or replace function pg_temp.expect_outcome(p jsonb, p_outcome text, p_reason text, p_label text) returns void language plpgsql as $f$
begin
  if p ->> 'outcome' is distinct from p_outcome or p ->> 'reason' is distinct from p_reason then raise exception 'ASSERT FAIL: %: got %', p_label, p; end if;
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure and grants
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text;
  c text;
begin
  foreach c in array array['club', 'district', 'partner_club', 'partner_district', 'group_ref'] loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'event_registrations' and column_name = c and data_type = 'text' and is_nullable = 'YES' and column_default is null) then
      raise exception 'ASSERT FAIL: event_registrations.% is missing or not an optional text', c;
    end if;
  end loop;
  if exists (select 1 from information_schema.view_table_usage where view_schema = 'api' and table_schema = 'public' and table_name = 'event_registrations') then
    raise exception 'ASSERT FAIL: an api view reads the registrations';
  end if;
  foreach fn in array array['public.registration_submit(jsonb)', 'public.registration_submit_group(jsonb)', 'public.registration_lookup_group(uuid,uuid[],text)',
                            'app.registration_refusal(uuid,text,text,text)', 'app.platform_retention(text,boolean,timestamptz)'] loop
    if not (select pr.prosecdef and 'search_path=""' = any (pr.proconfig) from pg_proc pr where pr.oid = fn::regprocedure) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with search_path = ''''', fn;
    end if;
    if has_function_privilege('anon', fn, 'EXECUTE') or has_function_privilege('authenticated', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: an API role can run %', fn; end if;
    if has_function_privilege('service_role', fn, 'EXECUTE') <> (fn like 'public.%') then raise exception 'ASSERT FAIL: service_role on % is wrong', fn; end if;
  end loop;
  foreach fn in array array['public.registration_submit(jsonb)', 'public.registration_submit_group(jsonb)'] loop
    if (select pr.prosrc from pg_proc pr where pr.oid = fn::regprocedure) !~ '\mbegin\s+--[^\n]*\n\s+if not coalesce\(\(select s\.registration_enabled from public\.competition_settings' then
      raise exception 'ASSERT FAIL: % does not check the owner''s switch first', fn;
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
  t1 uuid := 'c0380000-0000-4000-8000-000000000001';
  t2 uuid := 'c0380000-0000-4000-8000-000000000002';
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  rec jsonb;
  ms uuid;
  md uuid;
  xd uuid;
  bs uuid;
  o2 uuid;
  k1 uuid := 'c0380000-0000-4000-8000-0000000000b1';
  one jsonb;
  grp jsonb;
  g jsonb;
  j jsonb;
  j2 jsonb;
  r public.event_registrations%rowtype;
  n bigint;
  a bigint;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    update public.competition_settings set payment_mode = 'off', registration_enabled = false where id = 1;
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility, start_date, end_date) values
      (t1, 'fake-0038-open', 'Fake 0038 Open', 'fake 0038 open', 2026, 'tamil_nadu', 'published', 'public', v_today, v_today + 1),
      (t2, 'fake-0038-other', 'Fake 0038 Other', 'fake 0038 other', 2026, 'tamil_nadu', 'published', 'public', null, null);
    rec := jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', app.competition_default_ruleset(), 'capacity', null, 'status', 'open');
    ms := (public.admin_save_event(v_actor, null, rec, 'test') ->> 'id')::uuid;
    md := (public.admin_save_event(v_actor, null, rec || '{"category": "MD", "capacity": 2}', 'test') ->> 'id')::uuid;
    xd := (public.admin_save_event(v_actor, null, rec || '{"category": "XD"}', 'test') ->> 'id')::uuid;
    bs := (public.admin_save_event(v_actor, null, rec || '{"category": "BS"}', 'test') ->> 'id')::uuid;
    o2 := (public.admin_save_event(v_actor, null, rec || jsonb_build_object('tournamentId', t2), 'test') ->> 'id')::uuid;
    perform public.admin_set_event_registration(v_actor, ms, '{"open": true, "entryFeePaise": 30000}', 'test');
    perform public.admin_set_event_registration(v_actor, md, '{"open": true, "entryFeePaise": 50000}', 'test');
    perform public.admin_set_event_registration(v_actor, xd, '{"open": true, "entryFeePaise": null}', 'test');
    perform public.admin_set_event_registration(v_actor, o2, '{"open": true, "entryFeePaise": null}', 'test');
    update public.tournament_events set registration_open = true where id = bs;

    one := jsonb_build_object('ref', 'PSR-2026-BBBBBA', 'idempotencyKey', gen_random_uuid(), 'eventId', ms, 'player1Name', 'Fake Grp Alpha', 'player2Name', null, 'phone', '910000000381',
      'email', null, 'whatsappOk', false, 'paymentReference', null, 'consentId', 'fake-registration', 'consentVersion', 'fake-0038', 'consentText', 'Fake consent text for the 0038 check only.', 'ipHash', null);
    grp := jsonb_build_object('groupRef', 'PSG-2026-AAAAAA', 'idempotencyKey', k1, 'playerName', 'Fake Grp Bravo', 'club', 'Fake Shuttle Club', 'district', 'Fake District', 'phone', '910000000382',
      'email', 'fake@example.test', 'whatsappOk', true, 'paymentReference', 'FAKE123456', 'consentId', 'fake-registration', 'consentVersion', 'fake-0038', 'consentText', 'Fake consent text for the 0038 check only.', 'ipHash', 'fakeiphash0038',
      'items', jsonb_build_array(
        jsonb_build_object('eventId', md, 'ref', 'PSR-2026-BBBBBC', 'partnerName', 'Fake Grp Charlie', 'partnerClub', 'Fake Partner Club', 'partnerDistrict', null),
        jsonb_build_object('eventId', ms, 'ref', 'PSR-2026-BBBBBB', 'partnerName', null, 'partnerClub', null, 'partnerDistrict', null)));

    -- ---------------------------------------------------------------- the owner's switch first
    select count(*) into n from public.event_registrations;
    perform pg_temp.expect_outcome(public.registration_submit_group(grp), 'closed', null, 'a group while registration is off');
    perform pg_temp.expect_outcome(public.registration_submit_group(null), 'closed', null, 'the switch is not the first thing checked');
    perform public.admin_set_registration_settings(v_actor, '{"enabled": true, "paymentInstructions": null, "upiId": null, "payeeName": null}', 'test');

    -- ---------------------------------------------------------------- malformed requests
    perform pg_temp.expect_code(format('select public.registration_submit_group(%L::jsonb)', x), 'INVALID:', label) from (values
      (grp - 'club', 'a missing field'), (grp || '{"age": 17}', 'an unknown field'), (grp || '{"items": []}', 'no events'), (grp || '{"items": {}}', 'events that are not a list'),
      (grp || '{"idempotencyKey": null}', 'no key'), (grp || '{"groupRef": "PSR-2026-AAAAAA"}', 'a group code of the wrong shape'), (grp || '{"phone": "+91 1"}', 'a bad phone'),
      (grp || '{"playerName": "<b>"}', 'a bad name'), (grp || '{"whatsappOk": "yes"}', 'a bad yes or no'), (grp || '{"consentText": "short"}', 'a short consent text'),
      (grp || '{"paymentReference": "4111111111111111"}', 'a card number'), (grp || jsonb_build_object('club', repeat('x', 121)), 'a long club'), (grp || jsonb_build_object('district', repeat('x', 61)), 'a long district'),
      (grp || jsonb_build_object('club', 'Call ' || repeat('9', 10)), 'a phone number as the club'), (grp || '{"district": "www.example.com"}', 'a web address as the district'),
      (grp || '{"club": " spaces "}', 'an untrimmed club'), (grp || '{"club": 5}', 'a number as the club'),
      (jsonb_set(grp, '{items,1,eventId}', to_jsonb(md)), 'the same event twice'), (jsonb_set(grp, '{items,1,ref}', '"PSR-2026-BBBBBC"'), 'the same reference twice'),
      (jsonb_set(grp, '{items,1,eventId}', to_jsonb(o2)), 'events of two tournaments'), (jsonb_set(grp, '{items,1,partnerClub}', '"Fake Club"'), 'a partner club without a partner'),
      (jsonb_set(grp, '{items,0,partnerName}', '"x"'), 'a partner name that is too short'), (jsonb_set(grp, '{items,0,seed}', '1'), 'an unknown event field'),
      (grp || jsonb_build_object('items', (select jsonb_agg(grp -> 'items' -> 0 || jsonb_build_object('eventId', gen_random_uuid(), 'ref', 'PSR-2026-CCCCC' || i)) from generate_series(1, 7) i)), 'seven events')) as q (x, label);

    -- ---------------------------------------------------------------- refused as a whole
    j := public.registration_submit_group(jsonb_set(grp, '{items,0,partnerName}', 'null') #- '{items,0,partnerClub}' || jsonb_build_object('items', jsonb_build_array(grp -> 'items' -> 0 || '{"partnerName": null, "partnerClub": null}', grp -> 'items' -> 1)));
    perform pg_temp.expect_outcome(j, 'partner_required', null, 'doubles without a partner');
    if (j ->> 'eventId')::uuid <> md then raise exception 'ASSERT FAIL: the answer does not name the event: %', j; end if;
    perform pg_temp.expect_outcome(public.registration_submit_group(jsonb_set(grp, '{items,1,partnerName}', '"Fake Grp Delta"')), 'partner_not_allowed', null, 'singles with a partner');
    perform pg_temp.expect_outcome(public.registration_submit_group(jsonb_set(grp, '{items,1,eventId}', to_jsonb(bs))), 'closed', null, 'a junior event in a group');
    perform pg_temp.expect_outcome(public.registration_submit_group(jsonb_set(grp, '{items,1,eventId}', to_jsonb(gen_random_uuid()))), 'closed', null, 'an unknown event in a group');
    update public.tournament_events set capacity = 2 where id = ms;
    insert into public.players (id, display_name, name_normalized, identity_tier) values
      ('c0380000-0000-4000-8000-0000000000a1', 'Fake Grp Full One', 'fake grp full one', 'multi_token'), ('c0380000-0000-4000-8000-0000000000a2', 'Fake Grp Full Two', 'fake grp full two', 'multi_token');
    insert into public.event_entries (event_id, player1_id, status) values (ms, 'c0380000-0000-4000-8000-0000000000a1', 'confirmed'), (ms, 'c0380000-0000-4000-8000-0000000000a2', 'pending');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp), 'full', null, 'one full event');
    update public.tournament_events set capacity = null where id = ms;
    if (select count(*) from public.event_registrations) <> n then raise exception 'ASSERT FAIL: a refused group left a registration behind'; end if;

    -- ---------------------------------------------------------------- stored as a whole
    select count(*) into a from public.audit_log;
    j := public.registration_submit_group(grp);
    perform pg_temp.expect_outcome(j, 'created', null, 'a group of two events');
    if j ->> 'groupRef' <> 'PSG-2026-AAAAAA' or (j ->> 'totalPaise')::integer <> 80000 or jsonb_array_length(j -> 'items') <> 2
       or not (j -> 'items') @> jsonb_build_array(jsonb_build_object('eventId', ms, 'reference', 'PSR-2026-BBBBBB', 'feePaise', 30000, 'category', 'MS'), jsonb_build_object('eventId', md, 'reference', 'PSR-2026-BBBBBC', 'feePaise', 50000, 'category', 'MD')) then
      raise exception 'ASSERT FAIL: the group answer is wrong: %', j;
    end if;
    if j::text ~* 'fake|9100' then raise exception 'ASSERT FAIL: the group answer holds a name or contact'; end if;
    if (select count(*) from public.event_registrations) <> n + 2 or (select count(*) from public.audit_log) <> a + 2 then raise exception 'ASSERT FAIL: not two registrations with two audit rows'; end if;
    if exists (select 1 from (select diff::text as d from public.audit_log order by id desc limit 2) z where z.d ~* 'fake|910000|shuttle') then raise exception 'ASSERT FAIL: the audit log holds a name, club or contact'; end if;
    select * into r from public.event_registrations where ref = 'PSR-2026-BBBBBC';
    if r.group_ref <> 'PSG-2026-AAAAAA' or r.club <> 'Fake Shuttle Club' or r.district <> 'Fake District' or r.partner_club <> 'Fake Partner Club' or r.partner_district is not null or r.player2_name <> 'Fake Grp Charlie' or r.contact_phone <> '910000000382' then
      raise exception 'ASSERT FAIL: the doubles registration of the group is wrong';
    end if;
    -- the same request again, in another order of events: the same answer, nothing new
    j2 := public.registration_submit_group(jsonb_set(grp, '{items}', jsonb_build_array(grp -> 'items' -> 1, grp -> 'items' -> 0)));
    if j2 is distinct from j || '{"outcome": "replay"}' then raise exception 'ASSERT FAIL: a retry did not get the same answer: %', j2; end if;
    if public.registration_lookup_group(k1, array[ms, md], '910000000382') is distinct from j || '{"outcome": "same"}' then raise exception 'ASSERT FAIL: the lookup did not find the group'; end if;
    perform pg_temp.expect_outcome(public.registration_lookup_group(k1, array[ms], '910000000382'), 'different', null, 'the key with other events');
    perform pg_temp.expect_outcome(public.registration_lookup_group(k1, array[ms, md], '910000000389'), 'different', null, 'the key with another phone');
    perform pg_temp.expect_outcome(public.registration_lookup_group(gen_random_uuid(), array[ms, md], '910000000382'), 'none', null, 'an unknown key');
    perform pg_temp.expect_outcome(public.registration_submit_group(jsonb_set(grp, '{phone}', '"910000000389"')), 'conflict', null, 'the key used again with another phone');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp || jsonb_build_object('idempotencyKey', gen_random_uuid(), 'groupRef', 'PSG-2026-AAAAAB')), 'already_registered', null, 'the same person again');
    -- a taken group code, and a taken event reference: nothing is stored
    perform pg_temp.expect_outcome(public.registration_submit_group(grp || jsonb_build_object('idempotencyKey', gen_random_uuid(), 'phone', '910000000383',
      'items', jsonb_build_array(grp -> 'items' -> 1 || '{"ref": "PSR-2026-BBBBBD"}'))), 'ref_taken', null, 'a taken group code');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp || jsonb_build_object('idempotencyKey', gen_random_uuid(), 'phone', '910000000383', 'groupRef', 'PSG-2026-AAAAAC',
      'items', jsonb_build_array(grp -> 'items' -> 1 || '{"ref": "PSR-2026-BBBBBD"}', grp -> 'items' -> 0))), 'ref_taken', null, 'a taken event reference');
    if (select count(*) from public.event_registrations) <> n + 2 then raise exception 'ASSERT FAIL: a refused group left a registration behind'; end if;
    -- one event is a group too; without a fee on every event there is no total
    j := public.registration_submit_group(grp || jsonb_build_object('idempotencyKey', gen_random_uuid(), 'phone', '910000000383', 'groupRef', 'PSG-2026-AAAAAD', 'club', null, 'district', null, 'email', null, 'paymentReference', null, 'ipHash', null,
      'items', jsonb_build_array(grp -> 'items' -> 1 || '{"ref": "PSR-2026-BBBBBE"}', grp -> 'items' -> 0 || jsonb_build_object('eventId', xd, 'ref', 'PSR-2026-BBBBBF'))));
    if j ->> 'outcome' <> 'created' or j -> 'totalPaise' <> 'null'::jsonb then raise exception 'ASSERT FAIL: a missing fee did not empty the total: %', j; end if;

    -- ---------------------------------------------------------------- one event: the older record (13 keys) and the new optional keys
    perform pg_temp.expect_outcome(public.registration_submit(one), 'created', null, 'the record of the older site code');
    if (select club is not null or group_ref is not null from public.event_registrations where ref = 'PSR-2026-BBBBBA') then raise exception 'ASSERT FAIL: an older record got a club or group'; end if;
    perform pg_temp.expect_outcome(public.registration_submit(one || jsonb_build_object('ref', 'PSR-2026-BBBBBG', 'idempotencyKey', gen_random_uuid(), 'eventId', xd, 'player2Name', 'Fake Grp Echo', 'club', 'Fake Club', 'district', '', 'partnerClub', null, 'partnerDistrict', 'Fake District')), 'created', null, 'the record with clubs');
    if not exists (select 1 from public.event_registrations where ref = 'PSR-2026-BBBBBG' and club = 'Fake Club' and district is null and partner_club is null and partner_district = 'Fake District') then raise exception 'ASSERT FAIL: the club was not stored'; end if;
    perform pg_temp.expect_code(format('select public.registration_submit(%L::jsonb)', one || '{"club": "fake@example.com"}'), 'INVALID:', 'an email as the club');
    perform pg_temp.expect_code(format('select public.registration_submit(%L::jsonb)', one || '{"partnerClub": "Fake Club"}'), 'INVALID:', 'a partner club in singles');
    perform pg_temp.expect_code(format('select public.registration_submit(%L::jsonb)', one || '{"group": "x"}'), 'INVALID:', 'an unknown field');

    -- ---------------------------------------------------------------- added to the entries: the same person cannot register again
    select * into r from public.event_registrations where ref = 'PSR-2026-BBBBBA';
    perform public.admin_verify_registration_payment(v_actor, r.id, '{"amountPaise": 0}', r.revision, 'test');
    j := public.admin_convert_registration(v_actor, r.id, '{"players": [{"name": "Fake Grp Alpha", "nameNormalized": "fake grp alpha"}], "status": "confirmed"}', r.revision + 1, 'test');
    if (select ep.status from public.competition_entry_payments ep where ep.entry_id = (j ->> 'entryId')::uuid) is distinct from 'waived' then
      raise exception 'ASSERT FAIL: a payment checked on the registration did not reach the entry';
    end if;
    one := one || jsonb_build_object('ref', 'PSR-2026-BBBBBH', 'idempotencyKey', gen_random_uuid());
    perform pg_temp.expect_outcome(public.registration_submit(one || '{"player1Name": "fake  GRP alpha"}'), 'already_registered', null, 'someone who is already an entry');
    perform public.admin_withdraw_entry(v_actor, (j ->> 'entryId')::uuid, 'test');
    perform pg_temp.expect_outcome(public.registration_submit(one), 'created', null, 'someone whose entry was withdrawn');

    -- ---------------------------------------------------------------- the last day to register, and the end of the tournament
    one := one || jsonb_build_object('ref', 'PSR-2026-BBBBBJ', 'idempotencyKey', gen_random_uuid(), 'phone', '910000000384');
    grp := grp || jsonb_build_object('groupRef', 'PSG-2026-AAAAAE', 'idempotencyKey', gen_random_uuid(), 'phone', '910000000385', 'items', jsonb_build_array(grp -> 'items' -> 1 || '{"ref": "PSR-2026-BBBBBK"}'));
    perform public.admin_set_tournament_rules(v_actor, t1, null, v_today - 1, 'test');
    perform pg_temp.expect_outcome(public.registration_submit(one), 'closed', 'deadline_passed', 'one event after the last day');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp), 'closed', 'deadline_passed', 'a group after the last day');
    perform public.admin_set_tournament_rules(v_actor, t1, null, v_today, 'test');
    update public.tournaments set start_date = v_today - 2, end_date = v_today - 1 where id = t1;
    perform pg_temp.expect_outcome(public.registration_submit(one), 'closed', 'tournament_over', 'one event after the tournament');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp), 'closed', 'tournament_over', 'a group after the tournament');
    update public.tournaments set start_date = v_today - 1, end_date = null where id = t1;
    perform pg_temp.expect_outcome(public.registration_submit(one), 'closed', 'tournament_over', 'a one-day tournament yesterday');
    update public.tournaments set start_date = v_today, end_date = null, status = 'completed' where id = t1;
    perform pg_temp.expect_outcome(public.registration_submit(one), 'closed', 'tournament_over', 'a tournament marked completed');
    update public.tournaments set status = 'cancelled' where id = t1;
    perform pg_temp.expect_outcome(public.registration_submit(one), 'closed', null, 'a cancelled tournament');
    update public.tournaments set status = 'published' where id = t1;
    perform pg_temp.expect_outcome(public.registration_submit(one), 'created', null, 'one event on the last day itself');
    perform pg_temp.expect_outcome(public.registration_submit_group(grp), 'created', null, 'a group on the last day itself');

    -- ---------------------------------------------------------------- the keep-for job clears the new fields with the names
    update public.retention_settings set registration_keep_days = 30 where id = 1;
    select * into r from public.event_registrations where ref = 'PSR-2026-BBBBBC';
    perform public.admin_verify_registration_payment(v_actor, r.id, '{"amountPaise": 50000}', r.revision, 'test');
    perform app.platform_retention('fake-retention', false, now() + interval '60 days');
    select * into r from public.event_registrations where ref = 'PSR-2026-BBBBBC';
    if r.anonymised_at is null or r.club is not null or r.district is not null or r.partner_club is not null or r.partner_district is not null or r.player1_name <> 'Anonymised' or r.group_ref is null then
      raise exception 'ASSERT FAIL: the keep-for job left a club or district (or did not run)';
    end if;
    if exists (select 1 from public.event_registrations where ref = 'PSR-2026-BBBBBB') then raise exception 'ASSERT FAIL: an unpaid registration of the group was kept'; end if;
    perform pg_temp.expect_fail(format('insert into public.event_registrations (ref, idempotency_key, event_id, player1_name, club, consent_id, consent_version, consent_at, anonymised_at) values (%L, %L, %L, %L, %L, %L, %L, now(), now())',
      'PSR-2026-BBBBBM', gen_random_uuid(), ms, 'Anonymised', 'Fake Club', 'fake-registration', 'fake-0038'), 'a cleaned row with a club');

    execute 'set local role anon';
    perform pg_temp.expect_fail(format('select public.registration_submit_group(%L::jsonb)', grp), 'anon submitting a group');
    perform pg_temp.expect_fail(format('select public.registration_lookup_group(%L, %L, %L)', k1, array[ms, md], '910000000382'), 'anon looking up a group');
    perform pg_temp.expect_fail('select club from public.event_registrations', 'anon reading clubs');
    execute 'reset role';

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0038_registration_groups assertions passed' as result;
