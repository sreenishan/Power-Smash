-- 0037_assertions.sql - self-check for migration 0037_platform_completion.sql (rules lock, knockout after groups, match videos, entry
-- payments, tournament rules, entry counts, player pages switch).
-- Run it after applying 0001..0037. It changes nothing: the behaviour tests run in a sub-transaction that is rolled back, with
-- FICTIONAL tournaments, players and video ids. Safe on the live project (like 0036). Ends with one row `ok`.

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

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure and grants
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  views jsonb := jsonb_build_object(
    'public_competition_match_videos', jsonb_build_array('match_id', 'video_id', 'start_seconds'),
    'public_tournament_rules', jsonb_build_array('tournament_id', 'rules_text', 'registration_deadline'),
    'public_competition_entry_counts', jsonb_build_array('event_id', 'confirmed_entries'),
    'public_competition_players', jsonb_build_array('entry_id', 'player_position', 'player_slug', 'display_name', 'district', 'academy', 'bio'));
  owner_fns text[] := array['public.admin_set_match_video(text,uuid,text,integer,text)', 'public.admin_set_tournament_rules(text,uuid,text,date,text)',
    'public.admin_set_player_pages_public(text,boolean,text)'];
  run_fns text[] := array['public.admin_save_event(text,uuid,jsonb,text)', 'public.admin_save_draw(text,uuid,jsonb,text)',
    'public.admin_make_knockout(text,uuid,jsonb,text)', 'public.admin_set_entry_payment(text,uuid,text,text)'];
  t text;
  v text;
  p text;
  r text;
  fn text;
  src text;
begin
  foreach t in array array['competition_match_videos', 'competition_entry_payments', 'tournament_rules'] loop
    if not (select relrowsecurity from pg_class where oid = format('public.%I', t)::regclass) then raise exception 'ASSERT FAIL: RLS is off on %', t; end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t) then raise exception 'ASSERT FAIL: % has a policy', t; end if;
    foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      foreach r in array array['anon', 'authenticated'] loop
        if has_table_privilege(r, format('public.%I', t), p) then raise exception 'ASSERT FAIL: % holds % on %', r, p, t; end if;
      end loop;
      if has_table_privilege('service_role', format('public.%I', t), p) <> (p = 'SELECT') then raise exception 'ASSERT FAIL: service_role % on % is wrong', p, t; end if;
    end loop;
  end loop;

  for v in select jsonb_object_keys(views) loop
    if (select jsonb_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'api' and table_name = v) is distinct from views -> v then
      raise exception 'ASSERT FAIL: api.% has other columns', v;
    end if;
    if not coalesce((select 'security_barrier=true' = any (reloptions) from pg_class where oid = format('api.%I', v)::regclass), false) then
      raise exception 'ASSERT FAIL: api.% is not a security_barrier view', v;
    end if;
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
        if has_table_privilege(r, format('api.%I', v), p) <> (p = 'SELECT') then raise exception 'ASSERT FAIL: % % on api.% is wrong', r, p, v; end if;
      end loop;
    end loop;
  end loop;
  if exists (select 1 from information_schema.view_table_usage where view_schema = 'api' and table_schema = 'public' and table_name in ('competition_entry_payments', 'competition_settings')) then
    raise exception 'ASSERT FAIL: an api view reads the payments or the private settings table';
  end if;
  if has_table_privilege('anon', 'app.competition_player_pages_public', 'SELECT') or has_table_privilege('authenticated', 'app.competition_player_pages_public', 'SELECT') then
    raise exception 'ASSERT FAIL: an API role can read the internal switch view';
  end if;

  foreach fn in array owner_fns || run_fns loop
    if not (select pr.prosecdef and 'search_path=""' = any (pr.proconfig) from pg_proc pr where pr.oid = fn::regprocedure) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with search_path = ''''', fn;
    end if;
    if has_function_privilege('anon', fn, 'EXECUTE') or has_function_privilege('authenticated', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: an API role can run %', fn; end if;
    if not has_function_privilege('service_role', fn, 'EXECUTE') then raise exception 'ASSERT FAIL: service_role cannot run %', fn; end if;
    src := (select pr.prosrc from pg_proc pr where pr.oid = fn::regprocedure);
    if src !~ (case when fn = any (owner_fns) then '\mbegin\s+perform app\.require_owner\(p_actor\);' else '\mbegin\s+perform app\.require_competition_access\(p_actor, .*, ''run''\);' end) then
      raise exception 'ASSERT FAIL: % does not check the access first', fn;
    end if;
  end loop;

  -- the switch is off by default and the number of qualifiers is empty by default
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'competition_settings' and column_name = 'player_pages_public') <> 'false'
     or (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'draws' and column_name = 'advance_per_group') is not null then
    raise exception 'ASSERT FAIL: a default of 0037 changed';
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
  v_org text := '11111111-1111-4111-8111-111111111137';
  v_score text := '11111111-1111-4111-8111-111111111138';
  t1 uuid := 'c0370000-0000-4000-8000-000000000001';
  t2 uuid := 'c0370000-0000-4000-8000-000000000002';
  t3 uuid := 'c0370000-0000-4000-8000-000000000003';
  p uuid[] := '{}';
  d jsonb := app.competition_default_ruleset();
  other_rules jsonb := app.competition_default_ruleset() || '{"gamesToWin": 1}';
  rec jsonb;
  j jsonb;
  ev uuid[] := '{}';       -- 1 MS open, 2 MD, 3 BS, 4 MS in a school tournament, 5 MS in a listed-only tournament, 6 groups, 7 WS (rules)
  gk uuid;
  en uuid[] := '{}';
  pr uuid[] := '{}';
  jr uuid[] := '{}';
  sc uuid[] := '{}';
  li uuid[] := '{}';
  ge uuid[] := '{}';
  ws uuid[] := '{}';
  dr uuid[] := '{}';
  gd uuid;
  m uuid[] := '{}';
  gm uuid[] := '{}';
  mw uuid;
  x uuid;
  n bigint;
  slots jsonb;
  ko jsonb;
  i integer;
  vid text := 'fakeVid0037';
begin
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner'), (v_org::uuid, 'organizer', 'Fake Organizer'), (v_score::uuid, 'scorer', 'Fake Scorer');
    update public.competition_settings set organizer_roles_enabled = true, player_pages_public = false where id = 1;
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility, level) values
      (t1, 'fake-0037-open-2026', 'Fake 0037 Open', 'fake 0037 open', 2026, 'tamil_nadu', 'published', 'public', null),
      (t2, 'fake-0037-school-2026', 'Fake 0037 School', 'fake 0037 school', 2026, 'tamil_nadu', 'published', 'public', 'school_college'),
      (t3, 'fake-0037-listed-2026', 'Fake 0037 Listed', 'fake 0037 listed', 2026, 'tamil_nadu', 'published', 'listed_no_player_pages', null);
    insert into public.organizer_assignments (profile_id, tournament_id, role, created_by) values (v_org::uuid, t1, 'organizer', v_actor), (v_score::uuid, t1, 'scorer', v_actor);
    -- 1..4 named adults; 5 unknown age; 6 adult, hidden; 7 adult, provisional; 8 adult, removed on request; 9 suspected minor
    for i in 1..9 loop
      x := ('c0370000-0000-4000-8000-0000000000a' || i)::uuid;
      p := p || x;
      insert into public.players (id, display_name, name_normalized, identity_tier) values (x, 'Fake Pf ' || i, 'fake pf ' || i, 'multi_token');
    end loop;
    perform public.admin_set_age_status(v_actor, array[p[1], p[2], p[3], p[4], p[6], p[7], p[8]], 'adult_confirmed', 'fake admin review', 'test');
    perform public.admin_set_age_status(v_actor, array[p[9]], 'minor_suspected', 'fake admin review', 'test');
    update public.players set is_provisional = false, visibility = 'public' where id in (p[1], p[2], p[3], p[4], p[6], p[8]);
    update public.players set visibility = 'hidden' where id = p[6];
    update public.players set academy = 'Fake Academy ' || right(id::text, 1), district = 'Fake District', bio = 'Fake bio.' where id = any (p);
    insert into public.suppression (kind, value, reason, created_by) values ('player_id', p[8]::text, 'fake removal request', 'fake-admin');

    -- ---------------------------------------------------------------- events, entries, draws, matches
    rec := jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', null, 'status', 'open');
    ev := ev || (public.admin_save_event(v_actor, null, rec, 'test') ->> 'id')::uuid;
    ev := ev || (public.admin_save_event(v_actor, null, rec || '{"category": "MD"}', 'test') ->> 'id')::uuid;
    ev := ev || (public.admin_save_event(v_actor, null, rec || '{"category": "BS"}', 'test') ->> 'id')::uuid;
    ev := ev || (public.admin_save_event(v_actor, null, rec || jsonb_build_object('tournamentId', t2), 'test') ->> 'id')::uuid;
    ev := ev || (public.admin_save_event(v_actor, null, rec || jsonb_build_object('tournamentId', t3), 'test') ->> 'id')::uuid;
    gk := (public.admin_save_event(v_actor, null, rec || '{"category": "XD", "format": "groups_knockout"}', 'test') ->> 'id')::uuid;
    ev := ev || gk;
    ev := ev || (public.admin_save_event(v_actor, null, rec || '{"category": "WS"}', 'test') ->> 'id')::uuid;
    for i in 1..8 loop
      en := en || (public.admin_add_entry(v_actor, ev[1], jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    end loop;
    pr := pr || (public.admin_add_entry(v_actor, ev[2], jsonb_build_object('players', jsonb_build_array(p[1], p[2]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    pr := pr || (public.admin_add_entry(v_actor, ev[2], jsonb_build_object('players', jsonb_build_array(p[3], p[5]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    pr := pr || (public.admin_add_entry(v_actor, ev[2], jsonb_build_object('players', jsonb_build_array(p[9], p[4]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    pr := pr || (public.admin_add_entry(v_actor, ev[2], jsonb_build_object('players', jsonb_build_array(p[6], p[7]), 'seed', null, 'status', 'waitlisted'), 'test') ->> 'id')::uuid;
    for i in 1..2 loop
      jr := jr || (public.admin_add_entry(v_actor, ev[3], jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
      sc := sc || (public.admin_add_entry(v_actor, ev[4], jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
      li := li || (public.admin_add_entry(v_actor, ev[5], jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
      ws := ws || (public.admin_add_entry(v_actor, ev[7], jsonb_build_object('players', jsonb_build_array(p[i]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    end loop;
    for i in 1..4 loop
      ge := ge || (public.admin_add_entry(v_actor, gk, jsonb_build_object('players', jsonb_build_array(p[i], p[i + 4 + case when i = 4 then 1 else 0 end]), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    end loop;
    -- matches: MS 1 v 2, then 1 against every protected player; MD 1 v 2 and 1 v 3; BS; school; listed; WS
    for i in 1..8 loop
      if i <> 1 then
        m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[1], 'roundCode', 'QF', 'matchNumber', i, 'groupLabel', null, 'sideA', case when i % 2 = 0 then en[1] else en[i] end, 'sideB', case when i % 2 = 0 then en[i] else en[1] end, 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
      end if;
    end loop;
    -- m[1] is 1 v 2 (both named), m[2] 1 v 3, m[3] 1 v 4, m[4]..m[7] have a protected side
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[2], 'roundCode', 'SF', 'matchNumber', 1, 'groupLabel', null, 'sideA', pr[1], 'sideB', pr[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[2], 'roundCode', 'SF', 'matchNumber', 2, 'groupLabel', null, 'sideA', pr[3], 'sideB', pr[1], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[3], 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', jr[1], 'sideB', jr[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[4], 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', sc[1], 'sideB', sc[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[1], 'roundCode', 'F', 'matchNumber', 20, 'groupLabel', null, 'sideA', en[1], 'sideB', null, 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    m := m || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[5], 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', li[1], 'sideB', li[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    mw := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev[7], 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', ws[1], 'sideB', ws[2], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;

    -- ---------------------------------------------------------------- 1. a video on every match, before and after publishing
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, null, %L)', v_org, m[1], vid, 'r'), 'FORBIDDEN:', 'an organizer linking a video');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, null, %L)', v_actor, m[1], vid, ' '), 'INVALID:', 'a video without a reason');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, null, %L)', v_actor, m[1], 'https://youtu.be/x', 'r'), 'INVALID:', 'an address in place of a video id');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, 86401, %L)', v_actor, m[1], vid, 'r'), 'INVALID:', 'a start after 24 hours');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, -1, %L)', v_actor, m[1], vid, 'r'), 'INVALID:', 'a negative start');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, null, 5, %L)', v_actor, m[1], 'r'), 'INVALID:', 'a start without a video');
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, null, %L)', v_actor, gen_random_uuid(), vid, 'r'), 'NOT_FOUND:', 'an unknown match');
    select count(*) into n from public.audit_log where action = 'set_match_video';
    foreach x in array m loop
      j := public.admin_set_match_video(v_actor, x, vid, 90, 'test');
      if j is distinct from jsonb_build_object('id', x, 'videoId', vid, 'startSeconds', 90, 'changed', true) then raise exception 'ASSERT FAIL: setting a video answered %', j; end if;
    end loop;
    if (public.admin_set_match_video(v_actor, m[1], vid, 90, 'test') ->> 'changed')::boolean then raise exception 'ASSERT FAIL: the same video again counted as a change'; end if;
    if (select count(*) from public.audit_log where action = 'set_match_video') <> n + cardinality(m) then raise exception 'ASSERT FAIL: not one audit row per linked video'; end if;
    if exists (select 1 from api.public_competition_match_videos where match_id = any (m)) then raise exception 'ASSERT FAIL: a match of a draft draw shows a video'; end if;

    -- the draws (old callers send no advancePerGroup)
    slots := (select jsonb_agg(jsonb_build_object('position', o, 'entryId', u, 'group', null)) from unnest(en) with ordinality as z (u, o));
    dr := dr || (public.admin_save_draw(v_actor, ev[1], jsonb_build_object('seed', 7, 'slots', slots), 'test') ->> 'id')::uuid;
    dr := dr || (public.admin_save_draw(v_actor, ev[2], jsonb_build_object('seed', 7, 'slots', jsonb_build_array(jsonb_build_object('position', 1, 'entryId', pr[1], 'group', null),
      jsonb_build_object('position', 2, 'entryId', pr[2], 'group', null), jsonb_build_object('position', 3, 'entryId', pr[3], 'group', null), jsonb_build_object('position', 4, 'entryId', null, 'group', null))), 'test') ->> 'id')::uuid;
    dr := dr || (public.admin_save_draw(v_actor, ev[3], jsonb_build_object('seed', 7, 'slots', jsonb_build_array(jsonb_build_object('position', 1, 'entryId', jr[1], 'group', null), jsonb_build_object('position', 2, 'entryId', jr[2], 'group', null))), 'test') ->> 'id')::uuid;
    dr := dr || (public.admin_save_draw(v_actor, ev[4], jsonb_build_object('seed', 7, 'slots', jsonb_build_array(jsonb_build_object('position', 1, 'entryId', sc[1], 'group', null), jsonb_build_object('position', 2, 'entryId', sc[2], 'group', null))), 'test') ->> 'id')::uuid;
    dr := dr || (public.admin_save_draw(v_actor, ev[5], jsonb_build_object('seed', 7, 'slots', jsonb_build_array(jsonb_build_object('position', 1, 'entryId', li[1], 'group', null), jsonb_build_object('position', 2, 'entryId', li[2], 'group', null))), 'test') ->> 'id')::uuid;
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, %L::jsonb, %L)', v_actor, ev[1], jsonb_build_object('seed', 7, 'slots', slots, 'advancePerGroup', 1), 'r'), 'INVALID:', 'a number of qualifiers for a plain knockout');
    update public.competition_settings set player_pages_public = true where id = 1;
    if exists (select 1 from api.public_competition_players where entry_id = any (en || pr || jr || sc || li)) then raise exception 'ASSERT FAIL: a draft draw shows players'; end if;
    update public.competition_settings set player_pages_public = false where id = 1;
    foreach x in array dr loop perform public.admin_publish_draw(v_actor, x, 'test'); end loop;

    execute 'set local role anon';
    if (select array_agg(v.match_id order by v.match_id) from api.public_competition_match_videos v where v.match_id = any (m))
       is distinct from (select array_agg(u order by u) from unnest(array[m[1], m[2], m[3], m[13]]) u) then
      raise exception 'ASSERT FAIL: the videos shown are not exactly those of the matches with two named sides';
    end if;
    if not exists (select 1 from api.public_competition_match_videos v where v.match_id = m[1] and v.video_id = vid and v.start_seconds = 90) then raise exception 'ASSERT FAIL: the video id or start is wrong'; end if;
    perform pg_temp.expect_fail('select 1 from public.competition_match_videos', 'anon reading the video table');
    perform pg_temp.expect_fail('select 1 from public.competition_entry_payments', 'anon reading the payments');
    perform pg_temp.expect_fail('select 1 from public.tournament_rules', 'anon reading the rules table');
    perform pg_temp.expect_fail(format('select public.admin_set_match_video(%L, %L, null, null, %L)', v_actor, m[1], 'r'), 'anon removing a video');
    perform pg_temp.expect_fail(format('select public.admin_set_player_pages_public(%L, true, %L)', v_actor, 'r'), 'anon switching player pages on');
    execute 'reset role';
    -- the archive knows the video and hides it; then shows it; then it is removed on request
    insert into public.videos (youtube_id, title_raw, visibility, type) values (vid, 'FAKE 0037 VIDEO', 'hidden', 'other');
    if exists (select 1 from api.public_competition_match_videos where match_id = any (m)) then raise exception 'ASSERT FAIL: a video the archive hides is linked'; end if;
    update public.videos set visibility = 'public' where youtube_id = vid;
    if not exists (select 1 from api.public_competition_match_videos where match_id = m[1]) then raise exception 'ASSERT FAIL: a video the archive shows is not linked'; end if;
    insert into public.suppression (kind, value, reason, created_by) values ('youtube_id', vid, 'fake removal request', 'fake-admin');
    if exists (select 1 from api.public_competition_match_videos where match_id = any (m)) then raise exception 'ASSERT FAIL: a removed video is linked'; end if;
    perform pg_temp.expect_code(format('select public.admin_set_match_video(%L, %L, %L, 5, %L)', v_actor, m[1], vid, 'r'), 'INVALID: this video was removed on request', 'linking a removed video');
    j := public.admin_set_match_video(v_actor, m[1], 'fakeVid2037', null, 'test');
    if not exists (select 1 from api.public_competition_match_videos where match_id = m[1] and video_id = 'fakeVid2037' and start_seconds is null) then raise exception 'ASSERT FAIL: a replaced video is not shown'; end if;
    -- removed on request although the archive never had it
    insert into public.suppression (kind, value, reason, created_by) values ('youtube_id', 'fakeVid2037', 'fake removal request', 'fake-admin');
    if exists (select 1 from api.public_competition_match_videos where match_id = m[1]) then raise exception 'ASSERT FAIL: a removed video the archive never had is linked'; end if;
    update public.suppression set released_at = now(), released_by = 'fake-admin' where kind = 'youtube_id' and value = 'fakeVid2037';
    -- a confirmed match takes a video too, and null removes it
    j := public.admin_record_result(v_actor, m[1], '{"status": "walkover", "games": [], "walkoverWinner": "A", "retiringSide": null}', 1, 'test');
    j := public.admin_confirm_result(v_actor, m[1], (j ->> 'revision')::integer, 'test');
    j := public.admin_set_match_video(v_actor, m[1], null, null, 'test');
    if (j -> 'videoId') <> 'null'::jsonb or exists (select 1 from public.competition_match_videos where match_id = m[1]) then raise exception 'ASSERT FAIL: the video was not removed'; end if;
    j := public.admin_set_match_video(v_actor, m[1], 'fakeVid2037', 0, 'test');
    if not exists (select 1 from api.public_competition_match_videos where match_id = m[1] and start_seconds = 0) then raise exception 'ASSERT FAIL: a confirmed match took no video'; end if;

    -- ---------------------------------------------------------------- 2. player pages: off by default, then named players only
    if exists (select 1 from api.public_competition_players) then raise exception 'ASSERT FAIL: players are public while the switch is off'; end if;
    perform pg_temp.expect_code(format('select public.admin_set_player_pages_public(%L, true, %L)', v_org, 'r'), 'FORBIDDEN:', 'an organizer switching player pages on');
    perform pg_temp.expect_code(format('select public.admin_set_player_pages_public(%L, null, %L)', v_actor, 'r'), 'INVALID:', 'an empty switch');
    perform pg_temp.expect_code(format('select public.admin_set_player_pages_public(%L, true, %L)', v_actor, ''), 'INVALID:', 'the switch without a reason');
    if public.admin_set_player_pages_public(v_actor, true, 'test') <> '{"on": true, "changed": true}'::jsonb or public.admin_set_player_pages_public(v_actor, true, 'test') <> '{"on": true, "changed": false}'::jsonb then
      raise exception 'ASSERT FAIL: the player pages switch answered something else';
    end if;
    execute 'set local role anon';
    if (select jsonb_agg(jsonb_build_array(v.entry_id, v.player_position, v.display_name, v.district, v.academy, v.bio) order by v.entry_id, v.player_position)
          from api.public_competition_players v where v.entry_id = any (en || pr || jr || sc || li))
       is distinct from (select jsonb_agg(jsonb_build_array(q.e, q.pos, 'Fake Pf ' || q.no, 'Fake District', 'Fake Academy ' || q.no, 'Fake bio.') order by q.e, q.pos)
          from (values (en[1], 1, 1), (en[2], 1, 2), (en[3], 1, 3), (en[4], 1, 4), (pr[1], 1, 1), (pr[1], 2, 2)) as q (e, pos, no)) then
      raise exception 'ASSERT FAIL: the public players are not exactly the named players of the published draws';
    end if;
    if exists (select 1 from api.public_competition_players where player_slug is null) then raise exception 'ASSERT FAIL: a public player has no address'; end if;
    execute 'reset role';
    -- hiding, protecting or removing a named player takes the rows of both partners and the videos away at once
    update public.players set visibility = 'hidden' where id = p[2];
    if exists (select 1 from api.public_competition_players where entry_id in (en[2], pr[1])) or exists (select 1 from api.public_competition_match_videos where match_id = m[1]) then
      raise exception 'ASSERT FAIL: a hidden player is still public';
    end if;
    update public.players set visibility = 'public' where id = p[2];
    perform public.admin_set_age_status(v_actor, array[p[3]], 'minor_confirmed', 'fake admin review', 'test');
    if exists (select 1 from api.public_competition_players where entry_id = en[3]) or exists (select 1 from api.public_competition_match_videos where match_id = m[2]) then
      raise exception 'ASSERT FAIL: a player found to be a minor is still public';
    end if;
    update public.tournaments set is_minor_signal = true where id = t1;
    if exists (select 1 from api.public_competition_players where entry_id = any (en || pr)) or exists (select 1 from api.public_competition_match_videos where match_id = any (m[1:9])) then
      raise exception 'ASSERT FAIL: a tournament with a minor signal shows players or videos';
    end if;
    update public.tournaments set is_minor_signal = false where id = t1;

    -- ---------------------------------------------------------------- 3. entry counts: public events only, a number only
    if (select confirmed_entries from api.public_competition_entry_counts where event_id = ev[1]) <> 8 or (select confirmed_entries from api.public_competition_entry_counts where event_id = ev[2]) <> 3 then
      raise exception 'ASSERT FAIL: the entry counts are wrong (only confirmed entries count)';
    end if;
    perform public.admin_save_event(v_actor, ev[7], rec || '{"category": "WS", "status": "draft"}', 'test');
    if exists (select 1 from api.public_competition_entry_counts where event_id = ev[7]) then raise exception 'ASSERT FAIL: a draft event has a public count'; end if;
    perform public.admin_save_event(v_actor, ev[7], rec || '{"category": "WS"}', 'test');

    -- ---------------------------------------------------------------- 4. entry payments: run access, private, pending removes the mark
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, %L, %L)', v_score, en[1], 'paid', 'r'), 'FORBIDDEN:', 'a scorer marking a payment');
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, %L, %L)', v_org, sc[1], 'paid', 'r'), 'FORBIDDEN:', 'an organizer of another tournament marking a payment');
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, %L, %L)', v_actor, en[1], 'refunded', 'r'), 'INVALID:', 'an unknown payment status');
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, null, %L)', v_actor, en[1], 'r'), 'INVALID:', 'an empty payment status');
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, %L, %L)', v_actor, en[1], 'paid', ''), 'INVALID:', 'a payment without a reason');
    perform pg_temp.expect_code(format('select public.admin_set_entry_payment(%L, %L, %L, %L)', v_actor, gen_random_uuid(), 'paid', 'r'), 'NOT_FOUND:', 'an unknown entry');
    j := public.admin_set_entry_payment(v_org, en[1], 'paid', 'test');
    if j ->> 'status' <> 'paid' or not exists (select 1 from public.competition_entry_payments where entry_id = en[1] and status = 'paid' and updated_by = v_org) then
      raise exception 'ASSERT FAIL: an organizer could not mark an entry paid';
    end if;
    perform public.admin_set_entry_payment(v_org, en[1], 'waived', 'test');
    if (select status from public.competition_entry_payments where entry_id = en[1]) <> 'waived' then raise exception 'ASSERT FAIL: the mark did not change'; end if;
    perform public.admin_set_entry_payment(v_org, en[1], 'pending', 'test');
    if exists (select 1 from public.competition_entry_payments where entry_id = en[1]) then raise exception 'ASSERT FAIL: pending kept the mark'; end if;
    if (public.admin_set_entry_payment(v_org, en[1], 'pending', 'test') ->> 'changed')::boolean then raise exception 'ASSERT FAIL: pending twice counted as a change'; end if;
    if (select count(*) from public.audit_log where action = 'set_entry_payment' and entity_id = en[1]::text) <> 3 then raise exception 'ASSERT FAIL: not one audit row per payment change'; end if;

    -- ---------------------------------------------------------------- 5. tournament rules
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, %L, null, %L)', v_org, t1, 'Fake rules.', 'r'), 'FORBIDDEN:', 'an organizer setting the rules');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, %L, null, %L)', v_actor, t1, 'Call ' || repeat('9', 5) || ' ' || repeat('0', 5), 'r'), 'INVALID:', 'a phone number in the rules');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, %L, null, %L)', v_actor, t1, 'Mail fake@example.com', 'r'), 'INVALID:', 'an email in the rules');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, %L, null, %L)', v_actor, t1, repeat('x', 3001), 'r'), 'INVALID:', 'rules that are too long');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, null, %L, %L)', v_actor, t1, 'infinity', 'r'), 'INVALID:', 'an endless deadline');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, null, null, %L)', v_actor, t1, ''), 'INVALID:', 'rules without a reason');
    perform pg_temp.expect_code(format('select public.admin_set_tournament_rules(%L, %L, null, null, %L)', v_actor, gen_random_uuid(), 'r'), 'NOT_FOUND:', 'an unknown tournament');
    j := public.admin_set_tournament_rules(v_actor, t1, E'  1. Fake rule one.\n2. Fake rule two.  ', '2026-12-31', 'test');
    if j -> 'changed' <> '["rulesText", "registrationDeadline"]'::jsonb then raise exception 'ASSERT FAIL: setting the rules answered %', j; end if;
    if public.admin_set_tournament_rules(v_actor, t1, E'1. Fake rule one.\n2. Fake rule two.', '2026-12-31', 'test') -> 'changed' <> '[]'::jsonb then raise exception 'ASSERT FAIL: the same rules counted as a change'; end if;
    if not exists (select 1 from api.public_tournament_rules where tournament_id = t1 and rules_text = E'1. Fake rule one.\n2. Fake rule two.' and registration_deadline = '2026-12-31') then raise exception 'ASSERT FAIL: the rules are not public'; end if;
    if exists (select 1 from public.audit_log where action = 'set_tournament_rules' and diff::text like '%Fake rule%') then raise exception 'ASSERT FAIL: the audit log holds the rules text'; end if;

    -- ---------------------------------------------------------------- 6. the scoring rules lock with live scoring (event 7: no draw, no result)
    j := public.admin_save_event(v_actor, ev[7], rec || jsonb_build_object('category', 'WS', 'ruleset', other_rules), 'test');
    if j -> 'fields' <> '["ruleset"]'::jsonb then raise exception 'ASSERT FAIL: the rules could not change before any match started: %', j; end if;
    update public.competition_matches set status = 'live' where id = mw;
    perform pg_temp.expect_code(format('select public.admin_save_event(%L, %L, %L::jsonb, %L)', v_actor, ev[7], rec || '{"category": "WS"}', 'r'), 'INVALID: the scoring rules cannot change once live scoring', 'changing the rules of a live match');
    -- everything else of the event may still change
    perform public.admin_save_event(v_actor, ev[7], rec || jsonb_build_object('category', 'WS', 'ruleset', other_rules, 'capacity', 16), 'test');
    update public.competition_matches set status = 'paused' where id = mw;
    perform pg_temp.expect_code(format('select public.admin_save_event(%L, %L, %L::jsonb, %L)', v_actor, ev[7], rec || '{"category": "WS"}', 'r'), 'INVALID: the scoring rules cannot change once live scoring', 'changing the rules of a paused match');
    update public.competition_matches set status = 'postponed' where id = mw;
    perform public.admin_save_event(v_actor, ev[7], rec || jsonb_build_object('category', 'WS', 'capacity', 16), 'test');
    insert into public.match_score_events (match_id, seq, kind, side, idempotency_key, recorded_by) values (mw, 1, 'rally', 'A', 'fake-key-0037', 'fake');
    perform pg_temp.expect_code(format('select public.admin_save_event(%L, %L, %L::jsonb, %L)', v_actor, ev[7], rec || jsonb_build_object('category', 'WS', 'ruleset', other_rules), 'r'), 'INVALID: the scoring rules cannot change once live scoring', 'changing the rules with a rally in the log');

    -- ---------------------------------------------------------------- 7. the number of qualifiers
    slots := (select jsonb_agg(jsonb_build_object('position', o, 'entryId', u, 'group', case when o <= 2 then 'A' else 'B' end)) from unnest(ge) with ordinality as z (u, o));
    rec := jsonb_build_object('seed', 7, 'slots', slots);
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, %L::jsonb, %L)', v_actor, gk, rec || '{"advancePerGroup": 0}', 'r'), 'INVALID:', 'nobody goes through');
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, %L::jsonb, %L)', v_actor, gk, rec || '{"advancePerGroup": "1"}', 'r'), 'INVALID:', 'a number as text');
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, %L::jsonb, %L)', v_actor, gk, rec || '{"advancePerGroup": 3}', 'r'), 'INVALID:', 'more qualifiers than players in a group');
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, %L::jsonb, %L)', v_actor, gk, rec || '{"advance": 1}', 'r'), 'INVALID:', 'an unknown draw field');
    perform pg_temp.expect_code(format('select public.admin_save_draw(%L, %L, null, %L)', v_actor, gk, 'r'), 'INVALID:', 'an empty draw record');
    gd := (public.admin_save_draw(v_actor, gk, rec || '{"advancePerGroup": 1}', 'test') ->> 'id')::uuid;
    if (select advance_per_group from public.draws where id = gd) <> 1 then raise exception 'ASSERT FAIL: the number of qualifiers was not stored'; end if;
    perform public.admin_save_draw(v_actor, gk, rec, 'test');
    if (select advance_per_group from public.draws where id = gd) is not null then raise exception 'ASSERT FAIL: a draw saved without the number kept an old one'; end if;
    perform public.admin_save_draw(v_actor, gk, rec || '{"advancePerGroup": 1}', 'test');

    -- ---------------------------------------------------------------- 8. the knockout after the groups
    ko := jsonb_build_array(jsonb_build_object('roundCode', 'F', 'matchNumber', 3, 'sideA', ge[1], 'sideB', ge[3]));
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: publish the draw', 'a knockout from a draft draw');
    perform public.admin_publish_draw(v_actor, gd, 'test');
    perform pg_temp.expect_code(format('update public.draws set advance_per_group = 2 where id = %L', gd), 'INVALID: a published draw', 'changing the qualifiers of a published draw');
    perform pg_temp.expect_code(format('update public.draws set advance_per_group = null, status = ''locked'' where id = %L', gd), 'INVALID: a published draw', 'clearing the qualifiers while locking');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: this event has no group matches', 'a knockout without group matches');
    for i in 1..2 loop
      gm := gm || (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', gk, 'roundCode', 'group', 'matchNumber', i, 'groupLabel', case i when 1 then 'A' else 'B' end,
        'sideA', ge[2 * i - 1], 'sideB', ge[2 * i], 'scheduledAt', null, 'courtId', null), null, 'test') ->> 'id')::uuid;
    end loop;
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: confirm every group match', 'a knockout before the groups end');
    for i in 1..2 loop
      j := public.admin_record_result(v_actor, gm[i], '{"status": "walkover", "games": [], "walkoverWinner": "A", "retiringSide": null}', 1, 'test');
      if i = 2 then
        perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: confirm every group match', 'a knockout with an unconfirmed group result');
      end if;
      perform public.admin_confirm_result(v_actor, gm[i], (j ->> 'revision')::integer, 'test');
    end loop;
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_score, gk, ko, 'r'), 'FORBIDDEN:', 'a scorer making the knockout');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gen_random_uuid(), ko, 'r'), 'NOT_FOUND:', 'the knockout of an unknown event');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, ev[1], ko, 'r'), 'INVALID: only a groups', 'a knockout after a plain knockout');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, ' '), 'INVALID:', 'a knockout without a reason');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, null, %L)', v_actor, gk, 'r'), 'INVALID:', 'no matches at all');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, '[]', 'r'), 'INVALID:', 'an empty knockout');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, jsonb_set(ko, '{0,roundCode}', '"group"'), 'r'), 'INVALID:', 'a group match in the knockout');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, jsonb_set(ko, '{0,sideB}', to_jsonb(ge[1])), 'r'), 'INVALID: an entry is placed twice', 'an entry against itself');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, jsonb_set(ko, '{0,sideB}', to_jsonb(en[1])), 'r'), 'INVALID: each side must be', 'an entry of another event');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, jsonb_set(ko, '{0,extra}', '1'), 'r'), 'INVALID: unknown', 'an unknown field');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko || jsonb_build_array(jsonb_build_object('roundCode', 'F', 'matchNumber', 4, 'sideA', null, 'sideB', null)), 'r'), 'INVALID: a round has more', 'two finals');
    -- all or nothing: the second match takes a number the groups already use
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko || jsonb_build_array(jsonb_build_object('roundCode', '3P', 'matchNumber', 1, 'sideA', null, 'sideB', null)), 'r'), 'INVALID: a match number', 'a used match number');
    if exists (select 1 from public.competition_matches where event_id = gk and round_code <> 'group') then raise exception 'ASSERT FAIL: a refused knockout left matches behind'; end if;
    -- a confirmed entry that is not in the draw
    insert into public.event_entries (event_id, player1_id, player2_id, status) values (gk, p[8], p[9], 'confirmed') returning id into x;
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, jsonb_set(ko, '{0,sideB}', to_jsonb(x)), 'r'), 'INVALID: a side is not in the draw', 'an entry that is not in the draw');
    j := public.admin_make_knockout(v_org, gk, ko || jsonb_build_array(jsonb_build_object('roundCode', '3P', 'matchNumber', 4, 'sideA', null, 'sideB', null)), 'test');
    if (j ->> 'created')::integer <> 2 or (select count(*) from public.competition_matches where event_id = gk and round_code in ('F', '3P') and status = 'scheduled') <> 2
       or not exists (select 1 from public.competition_matches where event_id = gk and round_code = 'F' and match_number = 3 and side_a_entry = ge[1] and side_b_entry = ge[3]) then
      raise exception 'ASSERT FAIL: the knockout was not made: %', j;
    end if;
    if (select count(*) from public.audit_log where action = 'make_knockout' and entity_id = gk::text) <> 1 then raise exception 'ASSERT FAIL: the knockout has not exactly one audit row'; end if;
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: the knockout of this event is already made', 'a second knockout');

    -- an abandoned group match blocks the knockout: the same event with its knockout taken away again
    delete from public.competition_matches where event_id = gk and round_code <> 'group';
    insert into public.competition_matches (event_id, round_code, match_number, group_label, side_a_entry, side_b_entry, status, confirmed, confirmed_at, confirmed_by, result_source)
      values (gk, 'group', 9, 'A', ge[1], ge[2], 'abandoned', true, now(), v_actor, 'admin');
    perform pg_temp.expect_code(format('select public.admin_make_knockout(%L, %L, %L::jsonb, %L)', v_actor, gk, ko, 'r'), 'INVALID: a group match was abandoned', 'a knockout after an abandoned group match');

    -- ---------------------------------------------------------------- 9. a tournament that leaves the site takes everything with it
    update public.tournaments set visibility = 'hidden' where id = t1;
    if exists (select 1 from api.public_competition_match_videos where match_id = any (m[1:9])) or exists (select 1 from api.public_tournament_rules where tournament_id = t1)
       or exists (select 1 from api.public_competition_entry_counts where event_id = any (ev[1:3])) or exists (select 1 from api.public_competition_players where entry_id = any (en || pr)) then
      raise exception 'ASSERT FAIL: a hidden tournament is still public in a 0037 view';
    end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0037_platform_completion assertions passed' as result;
