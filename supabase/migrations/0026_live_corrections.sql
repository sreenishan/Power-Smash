-- 0026_live_corrections.sql: score corrections from the scoring console (live scoring system, 2026-12-17, D-130).
--
--   public.match_score_events   gains a fourth kind of tap, 'correction': "the current game is points_a - points_b and side <side>
--                               is serving". The log stays append-only; a correction is a compensating entry like an undo.
--   app.competition_live_replay replaced: the effective entries are now rallies AND corrections. An undo takes back the last effective
--                               entry (a rally: its point; a correction: the whole correction, back to the score before it). The answer
--                               gains entries (how many effective entries an undo can take back), entryKinds ('r' / 'c' per entry) and
--                               correctionBefore (the rally string before the newest effective correction; the console's offline undo).
--                               A correction replaces the rallies of the CURRENT game by a synthetic run that reaches the score with the
--                               named server winning its last rally (level first, then the leader; no step of the run can end the game).
--   public.admin_live_score     replaced: accepts {kind: 'correction', side, key, expectedSeq, pointsA, pointsB} while the match is live
--                               or paused; everything else as 0021 (idempotent key, STALE on another device, row lock, audit).
--
-- RULES of a correction (the SAME in src/lib/live-scores/replay.ts, correctionProblem): the match is not over; the score does not end
-- the game (record the last point with +1 instead); at 0-0 the server is the rules' server (the previous game's winner, or the first
-- server in game 1; with no first server chosen, choose it instead); otherwise the server has at least one point and the score before
-- its last point does not end the game (side A cannot be serving at 20-21: that point would have given B the game); it changes
-- something. Who may correct: the same as scoring (app.require_competition_access 'score': the owner, or an assigned organizer or scorer).
-- AUDIT: every correction is in audit_log with the sequence, side and the two scores (ids and numbers only, never a name).
-- Apply after 0025, then run supabase/checks/0026_assertions.sql.

-- ------------------------------------------------------------------------------------------------------------------
-- The rally log gains the correction kind and its two scores
-- ------------------------------------------------------------------------------------------------------------------
alter table public.match_score_events add column points_a smallint;
alter table public.match_score_events add column points_b smallint;
alter table public.match_score_events drop constraint match_score_events_kind_check;
alter table public.match_score_events add constraint match_score_events_kind_check
  check (kind in ('first_server', 'rally', 'undo', 'correction'));
alter table public.match_score_events add constraint match_score_events_correction_points
  check ((kind = 'correction') = (points_a is not null and points_b is not null)
     and (points_a is null) = (points_b is null)
     and (points_a is null or (points_a between 0 and 30 and points_b between 0 and 30)));
comment on table public.match_score_events is 'Append-only rally log (rally, undo, first server, correction). Never updated or deleted.';

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_live_split: where the current game starts in a rally string (the length of the finished games' rallies), the
-- current game's score and whether the match is already won. Read-only helper of the replay.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_live_split(p_stack text, p_ruleset jsonb)
returns table (prefix_len integer, cur_a integer, cur_b integer, match_over boolean)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_gtw integer := (p_ruleset ->> 'gamesToWin')::integer;
  a integer := 0;
  b integer := 0;
  ga integer := 0;
  gb integer := 0;
  v_prefix integer := 0;
  i integer;
begin
  for i in 1 .. coalesce(length(p_stack), 0) loop
    if substr(p_stack, i, 1) = 'A' then a := a + 1; else b := b + 1; end if;
    if app.competition_game_over(a, b, p_ruleset) then
      if a > b then ga := ga + 1; else gb := gb + 1; end if;
      a := 0;
      b := 0;
      v_prefix := i;
    end if;
  end loop;
  return query select v_prefix, a, b, (ga >= v_gtw or gb >= v_gtw);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_live_correct: the rally string after a correction to p_a - p_b with p_server serving, or an exception with the
-- reason in plain English. p_stack is the effective rally string before it, p_first the first server.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_live_correct(p_stack text, p_first text, p_a integer, p_b integer, p_server text, p_ruleset jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  sp record;
  v_server0 text;
  v_now_server text;
  v_pa integer;
  v_pb integer;
  x integer := 0;
  y integer := 0;
  v_run text := '';
begin
  select * into sp from app.competition_live_split(p_stack, p_ruleset);
  if sp.match_over then raise exception 'INVALID: the match is over; a correction is not possible' using errcode = '22023'; end if;
  if p_a is null or p_b is null or p_a < 0 or p_b < 0 then raise exception 'INVALID: a correction needs both scores' using errcode = '22023'; end if;
  if p_server is null or p_server not in ('A', 'B') then raise exception 'INVALID: say which side is serving' using errcode = '22023'; end if;
  if app.competition_game_over(p_a, p_b, p_ruleset) then
    raise exception 'INVALID: % - % ends the game; correct to the score before the last point, then tap +1', p_a, p_b using errcode = '22023';
  end if;
  v_server0 := case when sp.prefix_len > 0 then substr(p_stack, sp.prefix_len, 1) else p_first end;
  v_now_server := case when length(coalesce(p_stack, '')) > 0 then right(p_stack, 1) else p_first end;
  if sp.cur_a = p_a and sp.cur_b = p_b and v_now_server is not distinct from p_server then
    raise exception 'INVALID: that is already the score' using errcode = '22023';
  end if;
  if p_a + p_b = 0 then
    if v_server0 is null then raise exception 'INVALID: choose the first server instead' using errcode = '22023'; end if;
    if p_server <> v_server0 then
      raise exception 'INVALID: at 0-0 side % serves (the rules decide it)', v_server0 using errcode = '22023';
    end if;
    return left(coalesce(p_stack, ''), sp.prefix_len);
  end if;
  if (p_server = 'A' and p_a = 0) or (p_server = 'B' and p_b = 0) then
    raise exception 'INVALID: side % has no points in this game, so it cannot be serving', p_server using errcode = '22023';
  end if;
  v_pa := p_a - case when p_server = 'A' then 1 else 0 end;
  v_pb := p_b - case when p_server = 'B' then 1 else 0 end;
  if app.competition_game_over(v_pa, v_pb, p_ruleset) then
    raise exception 'INVALID: side % cannot be serving at % - %: its last point would have come after the game ended', p_server, p_a, p_b
      using errcode = '22023';
  end if;
  -- level first, then the leader: no step can end the game (if one did, the score before the server's last point would too)
  while x < v_pa or y < v_pb loop
    if (x <= y and x < v_pa) or y >= v_pb then v_run := v_run || 'A'; x := x + 1; else v_run := v_run || 'B'; y := y + 1; end if;
  end loop;
  return left(coalesce(p_stack, ''), sp.prefix_len) || v_run || p_server;
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_live_replay (replaces 0021): rallies, corrections and undos over a history of effective entries
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_live_replay(p_match uuid, p_ruleset jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  r record;
  v_stack text := '';         -- the effective rally winners in order, one character each ('A' or 'B')
  v_hist text[] := '{}';      -- the rally string before each effective entry
  v_kinds text := '';         -- 'r' (rally) or 'c' (correction) per effective entry
  v_first text;
  v_last_seq integer := 0;
  v_last_point timestamptz;
  v_gtw integer;
  a integer := 0;
  b integer := 0;
  ga integer := 0;
  gb integer := 0;
  v_games jsonb := '[]'::jsonb;
  v_winner text;
  v_side text;
  v_n integer;
  v_cpos integer;
  i integer;
begin
  if app.competition_ruleset_problem(p_ruleset) is not null then
    raise exception 'INVALID: the event ruleset is not usable' using errcode = '22023';
  end if;
  v_gtw := (p_ruleset ->> 'gamesToWin')::integer;
  for r in select e.seq, e.kind, e.side, e.points_a, e.points_b, e.recorded_at
             from public.match_score_events e where e.match_id = p_match order by e.seq loop
    v_last_seq := r.seq;
    if r.kind = 'first_server' then
      if length(v_stack) > 0 then raise exception 'INVALID: the first server is chosen before the first rally' using errcode = '22023'; end if;
      v_first := r.side;
    elsif r.kind = 'rally' then
      v_hist := v_hist || v_stack;
      v_kinds := v_kinds || 'r';
      v_stack := v_stack || r.side;
      v_last_point := r.recorded_at;
    elsif r.kind = 'correction' then
      v_hist := v_hist || v_stack;
      v_kinds := v_kinds || 'c';
      v_stack := app.competition_live_correct(v_stack, v_first, r.points_a, r.points_b, r.side, p_ruleset);
      v_last_point := r.recorded_at;
    else
      v_n := coalesce(array_length(v_hist, 1), 0);
      if v_n = 0 then raise exception 'INVALID: nothing to undo; no points have been recorded' using errcode = '22023'; end if;
      v_stack := v_hist[v_n];
      v_hist := v_hist[1:v_n - 1];
      v_kinds := left(v_kinds, v_n - 1);
      v_last_point := r.recorded_at;
    end if;
  end loop;

  for i in 1 .. length(v_stack) loop
    if v_winner is not null then raise exception 'INVALID: the match is over; no more points can be recorded' using errcode = '22023'; end if;
    v_side := substr(v_stack, i, 1);
    if v_side = 'A' then a := a + 1; else b := b + 1; end if;
    if app.competition_game_over(a, b, p_ruleset) then
      v_games := v_games || jsonb_build_array(jsonb_build_object('a', a, 'b', b));
      if a > b then ga := ga + 1; else gb := gb + 1; end if;
      a := 0;
      b := 0;
      if ga >= v_gtw then v_winner := 'A'; elsif gb >= v_gtw then v_winner := 'B'; end if;
    end if;
  end loop;

  v_n := coalesce(array_length(v_hist, 1), 0);
  v_cpos := length(v_kinds) - strpos(reverse(v_kinds), 'c') + 1;  -- the newest effective correction (when strpos > 0)
  return jsonb_build_object(
    'lastSeq', v_last_seq,
    'firstServer', v_first,
    'rallySides', v_stack,
    'rallies', length(v_stack),
    'gameNumber', case when v_winner is not null then jsonb_array_length(v_games) else jsonb_array_length(v_games) + 1 end,
    'pointsA', a,
    'pointsB', b,
    'gamesA', ga,
    'gamesB', gb,
    'games', v_games,
    'server', case when v_winner is not null then null when length(v_stack) > 0 then right(v_stack, 1) else v_first end,
    'matchOver', v_winner is not null,
    'winnerSide', v_winner,
    'lastPointAt', v_last_point,
    'entries', v_n,
    'entryKinds', v_kinds,
    'correctionBefore', case when strpos(v_kinds, 'c') > 0 then v_hist[v_cpos] else null end
  );
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_live_score (replaces 0021): adds the correction tap
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_live_score(p_actor text, p_match uuid, p_record jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.competition_matches%rowtype;
  ev public.match_score_events%rowtype;
  v_kind text;
  v_side text;
  v_key text;
  v_expected integer;
  v_last integer;
  v_ruleset jsonb;
  v_before jsonb;
  v_after jsonb;
  v_pa integer;
  v_pb integer;
begin
  perform app.require_competition_access(p_actor, app.competition_tournament_of('match', p_match), 'score');
  if p_record is null or jsonb_typeof(p_record) <> 'object' then raise exception 'INVALID: the score must be an object' using errcode = '22023'; end if;
  if jsonb_typeof(p_record -> 'kind') is distinct from 'string' or (p_record ->> 'kind') not in ('rally', 'undo', 'first_server', 'correction') then
    raise exception 'INVALID: a tap is a rally, an undo, the first server or a correction' using errcode = '22023';
  end if;
  v_kind := p_record ->> 'kind';
  if v_kind = 'correction' then
    perform app.competition_keys(p_record, array['kind', 'side', 'key', 'expectedSeq', 'pointsA', 'pointsB'], 'score');
    v_pa := app.competition_int(p_record -> 'pointsA', 'pointsA', 0, 30);
    v_pb := app.competition_int(p_record -> 'pointsB', 'pointsB', 0, 30);
    if v_pa is null or v_pb is null then raise exception 'INVALID: a correction needs both scores' using errcode = '22023'; end if;
  else
    perform app.competition_keys(p_record, array['kind', 'side', 'key', 'expectedSeq'], 'score');
  end if;
  if jsonb_typeof(p_record -> 'side') not in ('string', 'null') or (jsonb_typeof(p_record -> 'side') = 'string' and (p_record ->> 'side') not in ('A', 'B')) then
    raise exception 'INVALID: a side is "A", "B" or null' using errcode = '22023';
  end if;
  v_side := p_record ->> 'side';
  if (v_kind = 'undo') <> (v_side is null) then
    raise exception 'INVALID: a rally, a correction and the first server name a side; an undo does not' using errcode = '22023';
  end if;
  if jsonb_typeof(p_record -> 'key') is distinct from 'string' or (p_record ->> 'key') !~ '^[A-Za-z0-9_-]{8,80}$' then
    raise exception 'INVALID: the tap key must be 8 to 80 letters, digits, - or _' using errcode = '22023';
  end if;
  v_key := p_record ->> 'key';
  v_expected := app.competition_int(p_record -> 'expectedSeq', 'expectedSeq', 0, 1000000);
  if v_expected is null then raise exception 'INVALID: expectedSeq is missing' using errcode = '22023'; end if;

  select * into m from public.competition_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND: match not found' using errcode = 'P0002'; end if;
  select e.ruleset into v_ruleset from public.tournament_events e where e.id = m.event_id;

  -- the same tap again (a retry after a lost answer): stored once, the current state is the answer
  select * into ev from public.match_score_events e where e.match_id = m.id and e.idempotency_key = v_key;
  if found then
    if ev.kind <> v_kind or ev.side is distinct from v_side or ev.points_a is distinct from v_pa or ev.points_b is distinct from v_pb then
      raise exception 'INVALID: this tap key was already used for a different tap' using errcode = '22023';
    end if;
    return jsonb_build_object('matchId', m.id, 'duplicate', true, 'seq', ev.seq, 'status', m.status, 'revision', m.revision,
                              'state', app.competition_live_replay(m.id, v_ruleset));
  end if;

  if m.confirmed then raise exception 'INVALID: the result is confirmed; the score cannot change' using errcode = '22023'; end if;
  select coalesce(max(e.seq), 0) into v_last from public.match_score_events e where e.match_id = m.id;
  if v_expected <> v_last then
    raise exception 'STALE: the score was changed on another device; reload it before scoring' using errcode = '40001';
  end if;
  if v_kind in ('rally', 'undo') and m.status <> 'live' then
    if m.status = 'paused' then raise exception 'INVALID: the match is paused; resume it first' using errcode = '22023'; end if;
    raise exception 'INVALID: start the match before scoring' using errcode = '22023';
  end if;
  if v_kind = 'correction' and m.status not in ('live', 'paused') then
    raise exception 'INVALID: start the match before correcting the score' using errcode = '22023';
  end if;
  if v_kind = 'first_server' and m.status not in ('scheduled', 'ready', 'live') then
    raise exception 'INVALID: the first server is chosen before or at the start of the match' using errcode = '22023';
  end if;

  v_before := app.competition_live_replay(m.id, v_ruleset);
  if v_kind = 'rally' and (v_before ->> 'matchOver')::boolean then
    raise exception 'INVALID: the match is over; end it to record the result' using errcode = '22023';
  end if;
  if v_kind = 'undo' and (v_before ->> 'entries')::integer = 0 then
    raise exception 'INVALID: nothing to undo; no points have been recorded' using errcode = '22023';
  end if;
  if v_kind = 'first_server' and (v_before ->> 'rallies')::integer > 0 then
    raise exception 'INVALID: the first server is chosen before the first rally' using errcode = '22023';
  end if;

  insert into public.match_score_events (match_id, seq, kind, side, idempotency_key, recorded_by, points_a, points_b)
    values (m.id, v_last + 1, v_kind, v_side, v_key, p_actor, v_pa, v_pb);
  v_after := app.competition_live_replay(m.id, v_ruleset);   -- a correction the rules refuse raises here (and nothing is stored)
  perform app.competition_live_store(m.id, v_after);
  if v_kind <> 'rally' then
    perform app.audit(p_actor, 'live_' || v_kind, 'competition_matches', m.id::text,
      jsonb_strip_nulls(jsonb_build_object('seq', v_last + 1, 'side', v_side, 'rallies', (v_after ->> 'rallies')::integer,
                                           'pointsA', v_pa, 'pointsB', v_pb)), null);
  end if;
  return jsonb_build_object('matchId', m.id, 'duplicate', false, 'seq', v_last + 1, 'status', m.status, 'revision', m.revision, 'state', v_after);
end;
$$;

revoke all on function app.competition_live_split(text, jsonb) from public, anon, authenticated;
revoke all on function app.competition_live_correct(text, text, integer, integer, text, jsonb) from public, anon, authenticated;
revoke all on function app.competition_live_replay(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_live_score(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_live_score(text, uuid, jsonb) to service_role;
