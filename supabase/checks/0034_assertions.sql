-- 0034_assertions.sql - self-check for migration 0034_live_tournament_visibility.sql (score pages hear when a tournament is hidden or
-- shown again, D-154). Run it after applying 0001..0034. It changes nothing: the behaviour tests run in a sub-transaction that is rolled
-- back, with a FICTIONAL tournament and players. On a real Supabase database the broadcast rows it counts are written to
-- realtime.messages inside that rolled-back sub-transaction, so none is ever sent (Realtime sends only committed rows). On a database
-- without the realtime schema (the local test database) a FAKE realtime.send records them instead. Ends with one row `ok`.

do $$
declare
  f oid;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = pg_my_temp_schema() loop
    execute format('drop function %s', f::regprocedure);
  end loop;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure, and the row test agrees with 0006 app.public_tournament_ids on every tournament
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  fn text;
  n integer;
begin
  foreach fn in array array['app.tournament_row_public(text,text,text,text)', 'app.competition_tournament_live_refresh(uuid,boolean)',
                            'app.competition_tournament_visibility_broadcast()', 'app.competition_suppression_visibility_broadcast()'] loop
    if has_function_privilege('anon', fn, 'execute') or has_function_privilege('authenticated', fn, 'execute') then
      raise exception 'ASSERT FAIL: % is callable by an API role', fn;
    end if;
    if not exists (select 1 from pg_proc where oid = fn::regprocedure and prosecdef and proconfig @> array['search_path=""']) then
      raise exception 'ASSERT FAIL: % is not SECURITY DEFINER with an empty search_path', fn;
    end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgname = 'tournaments_live_visibility' and tgrelid = 'public.tournaments'::regclass)
     or not exists (select 1 from pg_trigger where tgname = 'suppression_live_visibility' and tgrelid = 'public.suppression'::regclass) then
    raise exception 'ASSERT FAIL: a visibility trigger is missing';
  end if;
  select count(*) into n
    from public.tournaments t
   where (app.tournament_row_public(t.visibility, t.region, t.status, t.source)
          and not exists (select 1 from app.suppressed_keys k where k.kind = 'tournament_id' and k.value = t.id::text))
         is distinct from exists (select 1 from app.public_tournament_ids pt where pt.id = t.id);
  if n > 0 then raise exception 'ASSERT FAIL: the row test and app.public_tournament_ids disagree on % tournament(s)', n; end if;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back)
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  t1 uuid := 'c0340000-0000-4000-8000-000000000001';
  pa uuid := 'c0340000-0000-4000-8000-0000000000b1';
  pb uuid := 'c0340000-0000-4000-8000-0000000000b2';
  d jsonb := app.competition_default_ruleset();
  ev uuid;
  en_a uuid;
  en_b uuid;
  dr uuid;
  ct uuid;
  m1 uuid;
  rev integer;
  g0 integer;
  s0 integer;
  sid uuid;
  v_topics text[];
begin
  begin
    if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then
      create schema realtime;
      create table realtime.messages (payload jsonb, event text, topic text, private boolean, inserted_at timestamptz default now());
      create function realtime.send(p_payload jsonb, p_event text, p_topic text, p_private boolean) returns void language sql as
        'insert into realtime.messages (payload, event, topic, private) values (p_payload, p_event, p_topic, p_private)';
    end if;

    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    insert into public.tournaments (id, slug, name, series_key, edition_year, region, status, visibility) values
      (t1, 'fake-vis-open-2026', 'Fake Visibility Open', 'fake visibility open', 2026, 'tamil_nadu', 'published', 'public');
    insert into public.players (id, display_name, name_normalized, identity_tier) values
      (pa, 'Fake Vis Alpha', 'fake vis alpha', 'multi_token'), (pb, 'Fake Vis Beta', 'fake vis beta', 'multi_token');
    ev := (public.admin_save_event(v_actor, null, jsonb_build_object('tournamentId', t1, 'category', 'MS', 'ageGroup', null, 'format', 'knockout', 'ruleset', d, 'capacity', 2, 'status', 'open'), 'test') ->> 'id')::uuid;
    en_a := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pa), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    en_b := (public.admin_add_entry(v_actor, ev, jsonb_build_object('players', jsonb_build_array(pb), 'seed', null, 'status', 'confirmed'), 'test') ->> 'id')::uuid;
    ct := (public.admin_save_court(v_actor, null, jsonb_build_object('tournamentId', t1, 'venueId', null, 'label', 'Court 1', 'sort', 1), 'test') ->> 'id')::uuid;
    m1 := (public.admin_save_match(v_actor, null, jsonb_build_object('eventId', ev, 'roundCode', 'F', 'matchNumber', 1, 'groupLabel', null, 'sideA', en_a, 'sideB', en_b, 'scheduledAt', null, 'courtId', ct), null, 'test') ->> 'id')::uuid;
    dr := (public.admin_save_draw(v_actor, ev, jsonb_build_object('seed', 7, 'slots', jsonb_build_array(
      jsonb_build_object('position', 1, 'entryId', en_a, 'group', null), jsonb_build_object('position', 2, 'entryId', en_b, 'group', null))), 'test') ->> 'id')::uuid;
    perform public.admin_publish_draw(v_actor, dr, 'test');
    perform public.admin_set_live_scores(v_actor, '{"public": true, "windowSeconds": 300}', 'test');
    rev := (select revision from public.competition_matches where id = m1);
    rev := (public.admin_live_match_status(v_actor, m1, '{"action": "start", "endStatus": null, "retiringSide": null}', rev, 'test') ->> 'revision')::integer;
    perform public.admin_live_score(v_actor, m1, '{"kind": "rally", "side": "A", "key": "fake-vis-0001", "expectedSeq": 0}');
    v_topics := array['live:all', 'live:court:' || ct, 'live:event:' || ev, 'live:match:' || m1];

    -- hiding the tournament: 'gone' with the three ids only, to the match, event, court and all topics
    select count(*) into g0 from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text;
    perform public.admin_decide_tournament(v_actor, t1, 'hide', 'test');
    if (select count(*) from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text) - g0 <> 4 then
      raise exception 'ASSERT FAIL: hiding the tournament did not send gone to the four topics';
    end if;
    if exists (select 1 from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text
                and (select count(*) from jsonb_object_keys(payload) k where k <> 'id') <> 3) then  -- realtime.send adds an 'id'
      raise exception 'ASSERT FAIL: a gone message carries more than the three ids';
    end if;
    if (select array_agg(distinct topic order by topic) from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text)
       is distinct from v_topics then
      raise exception 'ASSERT FAIL: gone went to the wrong topics: %',
        (select array_agg(distinct topic) from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text);
    end if;
    if exists (select 1 from realtime.messages where payload ->> 'match_id' = m1::text and private) then
      raise exception 'ASSERT FAIL: a message was sent on a private topic';
    end if;

    -- a change of a tournament that is hidden before and after: nothing
    select count(*) into g0 from realtime.messages where payload ->> 'match_id' = m1::text;
    perform public.admin_set_tournament_status(v_actor, t1, 'completed', 'test');
    perform public.admin_set_tournament_status(v_actor, t1, 'published', 'test');
    if (select count(*) from realtime.messages where payload ->> 'match_id' = m1::text) <> g0 then
      raise exception 'ASSERT FAIL: a change of a hidden tournament sent a message';
    end if;

    -- shown again: the score to the four topics
    select count(*) into s0 from realtime.messages where event = 'score' and payload ->> 'match_id' = m1::text;
    perform public.admin_decide_tournament(v_actor, t1, 'promote', 'test');
    if (select count(*) from realtime.messages where event = 'score' and payload ->> 'match_id' = m1::text) - s0 <> 4 then
      raise exception 'ASSERT FAIL: showing the tournament again did not send the score to the four topics';
    end if;

    -- the emergency hide: gone; its release: the score again if the tournament is public then
    select count(*) into g0 from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text;
    perform public.admin_emergency_hide(v_actor, 'tournament_id', t1::text, 'test');
    if (select count(*) from realtime.messages where event = 'gone' and payload ->> 'match_id' = m1::text) - g0 < 4 then
      raise exception 'ASSERT FAIL: the emergency hide did not send gone';
    end if;
    select s.id into sid from public.suppression s where s.kind = 'tournament_id' and s.value = t1::text;
    select count(*) into s0 from realtime.messages where event = 'score' and payload ->> 'match_id' = m1::text;
    perform public.admin_release_suppression(v_actor, sid, 'test');
    if exists (select 1 from app.public_tournament_ids pt where pt.id = t1)
       and (select count(*) from realtime.messages where event = 'score' and payload ->> 'match_id' = m1::text) - s0 < 4 then
      raise exception 'ASSERT FAIL: releasing the emergency hide did not send the score';
    end if;

    -- the owner's live switch off: hiding sends nothing
    perform public.admin_decide_tournament(v_actor, t1, 'promote', 'test');
    perform public.admin_set_live_scores(v_actor, '{"public": false, "windowSeconds": 300}', 'test');
    select count(*) into g0 from realtime.messages where payload ->> 'match_id' = m1::text;
    perform public.admin_decide_tournament(v_actor, t1, 'hide', 'test');
    if (select count(*) from realtime.messages where payload ->> 'match_id' = m1::text) <> g0 then
      raise exception 'ASSERT FAIL: a message was sent while the live switch is off';
    end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0034_live_tournament_visibility assertions passed' as result;
