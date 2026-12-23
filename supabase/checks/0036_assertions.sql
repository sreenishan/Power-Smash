-- 0036_assertions.sql - self-check for migration 0036_public_entry_clubs.sql (clubs in the public bracket, D-156).
-- Run it after applying 0001..0036. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with a
-- FICTIONAL tournament and players. Ends with one row `ok`.

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v text := 'api.public_competition_entry_clubs';
begin
  if (select jsonb_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'api' and table_name = 'public_competition_entry_clubs')
     is distinct from '["entry_id", "player1_club", "player2_club"]'::jsonb then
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
  t1 uuid := 'c0360000-0000-4000-8000-000000000001';
  p uuid[] := array['c0360000-0000-4000-8000-0000000000a1', 'c0360000-0000-4000-8000-0000000000a2', 'c0360000-0000-4000-8000-0000000000a3',
                    'c0360000-0000-4000-8000-0000000000a4']::uuid[];
  d jsonb := app.competition_default_ruleset();
  ev uuid;
  md uuid;
  en uuid[] := array[]::uuid[];
  pr uuid[] := array[]::uuid[];
  dr uuid;
  dm uuid;
  i integer;
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-club-open-2026', 'Fake Club Open', 'fake club open', 2026, 'tamil_nadu', 'published', 'public');
    for i in 1..4 loop
      insert into public.players (id, display_name, name_normalized, identity_tier) values (p[i], 'Fake Club ' || i, 'fake club ' || i, 'multi_token');
    end loop;
    -- 1 and 2: named adults with a club; 3: a named adult without one; 4: stays protected (unknown age)
    perform public.admin_set_age_status(v_actor, array[p[1], p[2], p[3]], 'adult_confirmed', 'fake admin review', 'test');
    update public.players set is_provisional = false, visibility = 'public' where id = any (p[1:3]);
    update public.players set academy = 'Fake Academy' where id in (p[1], p[2]);
    update public.players set academy = 'Fake Hidden Academy' where id = p[4];
    if (select academy from public.players where id = p[4]) is not null then raise exception 'ASSERT FAIL: a protected player kept a club'; end if;

    ev := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open'), 'test') ->> 'id')::uuid;
    md := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MD', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open'), 'test') ->> 'id')::uuid;
    for i in 1..4 loop
      en := en || (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    end loop;
    -- pairs: 1 + 4 (one protected player) and 2 + 3 (both named, one club)
    pr := pr || (public.admin_add_entry(v_actor, md, jsonb_build_object('players', jsonb_build_array(p[1], p[4]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    pr := pr || (public.admin_add_entry(v_actor, md, jsonb_build_object('players', jsonb_build_array(p[2], p[3]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    dr := (public.admin_save_draw(v_actor, ev, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', en[1], 'group', null), jsonb_build_object('position', 2, 'entryId', en[2], 'group', null),
      jsonb_build_object('position', 3, 'entryId', en[3], 'group', null), jsonb_build_object('position', 4, 'entryId', en[4], 'group', null))), 'test') ->> 'id')::uuid;
    dm := (public.admin_save_draw(v_actor, md, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', pr[1], 'group', null), jsonb_build_object('position', 2, 'entryId', pr[2], 'group', null))), 'test') ->> 'id')::uuid;

    if exists (select 1 from api.public_competition_entry_clubs where entry_id = any (en || pr)) then raise exception 'ASSERT FAIL: a draft draw shows clubs'; end if;
    perform public.admin_publish_draw(v_actor, dr, 'test');
    perform public.admin_publish_draw(v_actor, dm, 'test');

    if (select count(*) from api.public_competition_entry_clubs where entry_id = any (en)) <> 2
       or (select player1_club from api.public_competition_entry_clubs where entry_id = en[1]) is distinct from 'Fake Academy' then
      raise exception 'ASSERT FAIL: the clubs of the two named players are not shown';
    end if;
    if exists (select 1 from api.public_competition_entry_clubs where entry_id = pr[1]) then
      raise exception 'ASSERT FAIL: a pair with a protected player shows a club';
    end if;
    if (select player1_club is not null and player2_club is null or player1_club is null and player2_club is not null
        from api.public_competition_entry_clubs where entry_id = pr[2]) is not true then
      raise exception 'ASSERT FAIL: a pair with one club is wrong';
    end if;
    update public.tournaments set visibility = 'hidden' where id = t1;
    if exists (select 1 from api.public_competition_entry_clubs where entry_id = any (en || pr)) then raise exception 'ASSERT FAIL: a hidden tournament shows clubs'; end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0036_public_entry_clubs assertions passed' as result;
