-- 0039_assertions.sql - self-check for migration 0039_public_event_fees.sql (the entry fee of each event, D-170).
-- Run it after applying 0001..0039. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with a
-- FICTIONAL tournament. Ends with one row `ok`.

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v text := 'api.public_competition_event_fees';
begin
  if (select jsonb_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'api' and table_name = 'public_competition_event_fees')
     is distinct from '["event_id", "entry_fee_paise"]'::jsonb then
    raise exception 'ASSERT FAIL: % has other columns', v;
  end if;
  if not coalesce((select 'security_barrier=true' = any (reloptions) from pg_class where oid = v::regclass), false) then
    raise exception 'ASSERT FAIL: % is not a security_barrier view', v;
  end if;
  if not has_table_privilege('anon', v, 'SELECT') or has_table_privilege('anon', v, 'INSERT') or has_table_privilege('anon', v, 'UPDATE') or has_table_privilege('anon', v, 'DELETE') then
    raise exception 'ASSERT FAIL: the grants of % are wrong', v;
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
  t1 uuid := 'c0390000-0000-4000-8000-000000000001';
  d jsonb := app.competition_default_ruleset();
  ms uuid;
  md uuid;
  ws uuid;
  dr uuid;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-fee-open-2026', 'Fake Fee Open', 'fake fee open', 2026, 'tamil_nadu', 'published', 'public');
    ms := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open'), 'test') ->> 'id')::uuid;
    md := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MD', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open'), 'test') ->> 'id')::uuid;
    ws := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'WS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open'), 'test') ->> 'id')::uuid;
    dr := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'XD', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'draft'), 'test') ->> 'id')::uuid;

    -- registration on the site stays closed; the fees differ, one event has none and one event is a draft
    perform public.admin_set_event_registration(v_actor, ms, jsonb_build_object('open', false, 'entryFeePaise', 80000), 'test');
    perform public.admin_set_event_registration(v_actor, md, jsonb_build_object('open', false, 'entryFeePaise', 120000), 'test');
    perform public.admin_set_event_registration(v_actor, dr, jsonb_build_object('open', false, 'entryFeePaise', 90000), 'test');

    if (select jsonb_object_agg(event_id, entry_fee_paise) from api.public_competition_event_fees where event_id = any (array[ms, md, ws, dr]))
       is distinct from jsonb_build_object(ms::text, 80000, md::text, 120000) then
      raise exception 'ASSERT FAIL: the public fees are not exactly those of the two public events with a fee';
    end if;
    perform public.admin_set_event_registration(v_actor, md, jsonb_build_object('open', false, 'entryFeePaise', null), 'test');
    if exists (select 1 from api.public_competition_event_fees where event_id = md) then raise exception 'ASSERT FAIL: a fee taken off is still public'; end if;
    update public.tournaments set visibility = 'hidden' where id = t1;
    if exists (select 1 from api.public_competition_event_fees where event_id = ms) then raise exception 'ASSERT FAIL: a hidden tournament shows a fee'; end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0039_public_event_fees assertions passed' as result;
