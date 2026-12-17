-- 0027_live_realtime.sql: instant score updates through Supabase Realtime Broadcast (live scoring system, 2026-12-17, D-131).
--
--   api.public_competition_live       replaced with two more columns at the end: tournament_id and court_id (the court overlay and the
--                                     per-court endpoint filter on them). Same rows, same masking (app.competition_entry_faces).
--   app.competition_live_broadcast    sends ONE public view row (exactly what api.public_competition_live shows for that match: names
--                                     already masked, no private field) to the Realtime topics live:match:<id>, live:event:<id>,
--                                     live:court:<id> and live:all (the live courts page), as the broadcast event 'score'. When the match is no longer in the view (ended,
--                                     confirmed, the switch turned off) it sends 'gone' with ids only. Nothing is sent for a match of an
--                                     event that is not public, or while the owner's live switch is off.
--   triggers                          after every change of match_live_state (each tap) and after a status or court change of a match.
--
-- WHY BROADCAST, NOT postgres_changes: postgres_changes would need SELECT on the base tables for the anon role, which the house rules
-- forbid (D-005: public data leaves only through api views). Broadcast sends the view row we choose, through public topics.
-- FAIL SAFE: realtime.send runs inside the scoring transaction, so a message goes out only if the tap commits. Any error of Realtime
-- (or a database without the realtime schema, such as the local test database) is swallowed: scoring never fails because of it.
-- COST: Supabase Free includes Realtime (about 200 concurrent connections and 2 million messages a month, checked 2026-12-17; the
-- page falls back to the cached once-a-minute endpoint when it cannot connect). One tap = up to four messages, one per topic.
-- Apply after 0026, then run supabase/checks/0027_assertions.sql.

-- ------------------------------------------------------------------------------------------------------------------
-- The public view gains tournament_id and court_id (appended; the 0021 columns keep their order)
-- ------------------------------------------------------------------------------------------------------------------
create or replace view api.public_competition_live with (security_barrier = true) as
select
  m.id as match_id,
  m.event_id,
  e.category,
  e.age_group,
  coalesce(pe.is_junior, true) as is_junior,
  m.round_code,
  m.match_number,
  m.group_label,
  c.label as court_label,
  m.status,
  (m.status = 'live' and ls.last_point_at is not null
    and ls.last_point_at >= now() - make_interval(secs => s.window_seconds)
    and ls.last_point_at <= now() + interval '1 minute') as is_live,
  s.window_seconds as live_window_seconds,
  ls.game_number,
  ls.points_a,
  ls.points_b,
  ls.games_a,
  ls.games_b,
  ls.finished_games,
  ls.server_side,
  ls.last_point_at as last_update,
  fa.player1_name as side_a_player1_name,
  fa.player2_name as side_a_player2_name,
  coalesce(fa.is_protected, true) as side_a_protected,
  fb.player1_name as side_b_player1_name,
  fb.player2_name as side_b_player2_name,
  coalesce(fb.is_protected, true) as side_b_protected,
  e.tournament_id,
  m.court_id
from public.competition_matches m
join app.competition_public_match_ids pm on pm.id = m.id
join app.competition_public_events pe on pe.id = m.event_id
join public.tournament_events e on e.id = m.event_id
join public.match_live_state ls on ls.match_id = m.id
cross join app.competition_live_settings s
left join public.courts c on c.id = m.court_id
left join app.competition_entry_faces fa on fa.entry_id = m.side_a_entry
left join app.competition_entry_faces fb on fb.entry_id = m.side_b_entry
where m.status in ('live', 'paused')
  and not m.confirmed
  and s.on_now;
grant select on api.public_competition_live to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_live_broadcast: one match's public row to its Realtime topics
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_live_broadcast(p_match uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
  v_row jsonb;
  v_event text;
  v_payload jsonb;
  v_topic text;
  v_topics text[];
  v_sent integer := 0;
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return 0; end if;
  select cm.id, cm.event_id, cm.court_id into m from public.competition_matches cm where cm.id = p_match;
  if not found then return 0; end if;
  -- the view's own gates: a public event with a published draw, and the owner's live switch on
  if not exists (select 1 from app.competition_public_match_ids pm where pm.id = p_match) then return 0; end if;
  if not coalesce((select s.on_now from app.competition_live_settings s), false) then return 0; end if;
  select to_jsonb(v) into v_row from api.public_competition_live v where v.match_id = p_match;
  if v_row is null then
    v_event := 'gone';
    v_payload := jsonb_build_object('match_id', m.id, 'event_id', m.event_id, 'court_id', m.court_id);
  else
    v_event := 'score';
    v_payload := v_row;
  end if;
  v_topics := array['live:match:' || m.id::text, 'live:event:' || m.event_id::text, 'live:all'];
  if m.court_id is not null then v_topics := v_topics || ('live:court:' || m.court_id::text); end if;
  foreach v_topic in array v_topics loop
    begin
      execute 'select realtime.send($1, $2, $3, false)' using v_payload, v_event, v_topic;
      v_sent := v_sent + 1;
    exception when others then
      null;  -- Realtime trouble never blocks scoring; pages fall back to the cached endpoint
    end;
  end loop;
  return v_sent;
end;
$$;

create or replace function app.competition_live_state_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.competition_live_broadcast(new.match_id);
  return null;
end;
$$;

create or replace function app.competition_match_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.competition_live_broadcast(new.id);
  -- a match moved to another court: the old court's overlay must drop it
  if old.court_id is not null and old.court_id is distinct from new.court_id and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      execute 'select realtime.send($1, $2, $3, false)'
        using jsonb_build_object('match_id', new.id, 'event_id', new.event_id, 'court_id', old.court_id), 'gone', 'live:court:' || old.court_id::text;
    exception when others then
      null;
    end;
  end if;
  return null;
end;
$$;

create trigger match_live_state_broadcast after insert or update on public.match_live_state
  for each row execute function app.competition_live_state_broadcast();
create trigger competition_matches_live_broadcast after update on public.competition_matches
  for each row when (old.status is distinct from new.status or old.court_id is distinct from new.court_id or old.confirmed is distinct from new.confirmed)
  execute function app.competition_match_broadcast();

revoke all on function app.competition_live_broadcast(uuid) from public, anon, authenticated;
revoke all on function app.competition_live_state_broadcast() from public, anon, authenticated;
revoke all on function app.competition_match_broadcast() from public, anon, authenticated;
