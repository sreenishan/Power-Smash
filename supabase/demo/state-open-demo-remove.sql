-- supabase/demo/state-open-demo-remove.sql: takes away the MADE-UP "Demo Tamil Nadu State Open" that supabase/demo/state-open-demo.sql
-- added to the DEVELOPMENT Supabase project (or the local database), and nothing else.
--
-- Run on the local database on 2026-12-24, after the seed: every demo row went, only the append-only audit rows stayed.
--
-- How to use (owner, phone or PC): Supabase dashboard, the DEVELOPMENT project, SQL Editor, New query, paste this whole file ONCE, Run.
-- It is one transaction: either all of this demo goes or nothing changes. When it is not there (a second run, or a paste into the wrong
-- project) it changes NOTHING at all: no audit row, no rebuild flag; it only says so.
--
-- What it removes: the tournament and the players with fixed ids starting de000000-0000-4000-8001- and names starting "Demo ", every event,
-- entry, fee mark, draw, match, game, video, live score and court of that tournament, its rules and listing details, and the hall
-- "Demo State Indoor Stadium" in Demopuram. The rows of supabase/demo/competition-demo.sql (the 8000 ids) are never touched.
--
-- It REFUSES, with a message and without changing anything, when removing the demo would touch or break something that is not this demo:
-- a real player entered in a demo event, a demo player in a real event, a real court in the demo hall, a demo row with a name that is not
-- "Demo ...", or ANY other row that points at a demo row (for example a registration, an organizer assignment, contact details, a ranking,
-- an archive match or alias). Those are the owner's to sort out first.
--
-- Published draws, confirmed results and the rally log never change by design (their guard triggers refuse every change). To delete the demo
-- ones, this script switches off exactly those five guard triggers INSIDE this transaction, deletes only the demo rows, and switches them
-- back on before it ends (it checks that they are on again). If anything fails, the whole transaction is rolled back, the triggers
-- included. No constraint is changed and no other trigger is touched. Audit rows stay (one more row records this removal, counts only).
--
-- No psql commands, no secrets, no role change.

begin;

do $remove$
declare
  c_prefix constant text := 'de000000-0000-4000-8001-';
  c_venue constant text := 'Demo State Indoor Stadium';
  c_city constant text := 'Demopuram';
  c_guards constant text[][] := array[
    ['public.draws', 'draws_guard'],
    ['public.draw_slots', 'draw_slots_guard'],
    ['public.competition_matches', 'competition_matches_guard'],
    ['public.match_games', 'match_games_guard'],
    ['public.match_score_events', 'match_score_events_append_only']];
  -- tables whose demo rows this script deletes itself (every other table that points at a demo row makes it refuse)
  c_handled constant regclass[] := array[
    'public.tournament_events', 'public.event_entries', 'public.event_entry_players', 'public.competition_entry_payments', 'public.draws',
    'public.draw_slots', 'public.competition_matches', 'public.match_games', 'public.match_score_events', 'public.match_live_state',
    'public.competition_match_videos', 'public.courts', 'public.tournament_rules', 'public.tournament_listing_details']::regclass[];
  v_t uuid[];
  v_p uuid[];
  v_e uuid[];
  v_en uuid[];
  v_d uuid[];
  v_m uuid[];
  v_c uuid[];
  v_v uuid[];
  v_target uuid[];
  v_problems text[] := '{}';
  v_n bigint;
  v_counts jsonb := '{}'::jsonb;
  v_owner text;
  fk record;
  i integer;
begin
  -- ---------------------------------------------------------------------------------------------- what the demo rows are
  select coalesce(array_agg(x.id), '{}') into v_t from public.tournaments x where x.id::text like c_prefix || '%';
  select coalesce(array_agg(x.id), '{}') into v_p from public.players x where x.id::text like c_prefix || '%';
  select coalesce(array_agg(x.id), '{}') into v_e from public.tournament_events x where x.tournament_id = any (v_t);
  select coalesce(array_agg(x.id), '{}') into v_en from public.event_entries x where x.event_id = any (v_e);
  select coalesce(array_agg(x.id), '{}') into v_d from public.draws x where x.event_id = any (v_e);
  select coalesce(array_agg(x.id), '{}') into v_m from public.competition_matches x where x.event_id = any (v_e);
  select coalesce(array_agg(x.id), '{}') into v_c from public.courts x where x.tournament_id = any (v_t);
  select coalesce(array_agg(x.id), '{}') into v_v from public.venues x where x.name = c_venue and x.city = c_city;

  -- nothing of this demo here (a second run, or the wrong project): change nothing at all
  if cardinality(v_t) = 0 and cardinality(v_p) = 0 and cardinality(v_v) = 0 then
    raise notice 'DEMO: the State Open demo is not in this database; nothing was changed.';
    return;
  end if;

  -- ---------------------------------------------------------------------------------------------- refuse anything that is not this demo
  if exists (select 1 from public.tournaments x where x.id = any (v_t) and (x.slug not like 'demo-%' or x.name not like 'Demo %')) then
    v_problems := v_problems || 'the tournament with the demo id has a name or address that does not start with Demo'::text;
  end if;
  if exists (select 1 from public.players x where x.id = any (v_p) and x.display_name not like 'Demo %') then
    v_problems := v_problems || 'a player with a demo id has a name that does not start with Demo'::text;
  end if;
  if exists (select 1 from public.event_entries x where x.id = any (v_en)
              and (not x.player1_id = any (v_p) or (x.player2_id is not null and not x.player2_id = any (v_p)))) then
    v_problems := v_problems || 'a real (non-demo) player is entered in a demo event'::text;
  end if;
  if exists (select 1 from public.event_entries x where not x.event_id = any (v_e)
              and (x.player1_id = any (v_p) or x.player2_id = any (v_p))) then
    v_problems := v_problems || 'a demo player is entered in a real (non-demo) event'::text;
  end if;
  if exists (select 1 from public.courts x where x.venue_id = any (v_v) and not x.id = any (v_c)) then
    v_problems := v_problems || 'a court of a real (non-demo) tournament uses the demo hall'::text;
  end if;
  -- every other table that points at a demo row (found from the database's own foreign keys, so a later table is covered too)
  for fk in
    select c.conrelid::regclass as src, a.attname as col, c.confrelid::regclass as dst
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and c.confrelid = any (array['public.tournaments', 'public.players', 'public.tournament_events', 'public.event_entries', 'public.draws',
                                   'public.competition_matches', 'public.courts', 'public.venues']::regclass[])
      and not c.conrelid = any (c_handled)
    order by 1, 2
  loop
    v_target := case fk.dst
      when 'public.tournaments'::regclass then v_t
      when 'public.players'::regclass then v_p
      when 'public.tournament_events'::regclass then v_e
      when 'public.event_entries'::regclass then v_en
      when 'public.draws'::regclass then v_d
      when 'public.competition_matches'::regclass then v_m
      when 'public.courts'::regclass then v_c
      when 'public.venues'::regclass then v_v
    end;
    if cardinality(v_target) > 0 then
      execute format('select count(*) from %s where %I = any ($1)', fk.src, fk.col) into v_n using v_target;
      if v_n > 0 then
        v_problems := v_problems || format('%s row(s) of %s point at demo rows (%s)', v_n, fk.src, fk.col);
      end if;
    end if;
  end loop;
  if cardinality(v_problems) > 0 then
    raise exception 'DEMO: nothing was removed, because removing the State Open demo would touch something that is not part of it: %. Sort that out first (or ask for help), then run this again.',
      array_to_string(v_problems, '; ');
  end if;

  -- ---------------------------------------------------------------------------------------------- delete (guards off for this transaction only)
  for i in 1 .. array_length(c_guards, 1) loop
    execute format('alter table %s disable trigger %I', c_guards[i][1], c_guards[i][2]);
  end loop;

  delete from public.competition_match_videos x where x.match_id = any (v_m);
  delete from public.match_live_state x where x.match_id = any (v_m);
  delete from public.match_score_events x where x.match_id = any (v_m);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('rallies', v_n);
  delete from public.match_games x where x.match_id = any (v_m);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('match_games', v_n);
  delete from public.competition_matches x where x.id = any (v_m);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('matches', v_n);
  delete from public.draw_slots x where x.draw_id = any (v_d);
  delete from public.draws x where x.id = any (v_d);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('draws', v_n);
  delete from public.competition_entry_payments x where x.entry_id = any (v_en);
  delete from public.event_entry_players x where x.event_id = any (v_e);
  delete from public.event_entries x where x.id = any (v_en);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('entries', v_n);
  delete from public.tournament_events x where x.id = any (v_e);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('events', v_n);
  delete from public.courts x where x.id = any (v_c);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('courts', v_n);
  delete from public.venues x where x.id = any (v_v);
  delete from public.tournament_rules x where x.tournament_id = any (v_t);
  delete from public.tournament_listing_details x where x.tournament_id = any (v_t);
  delete from public.players x where x.id = any (v_p);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('players', v_n);
  delete from public.tournaments x where x.id = any (v_t);
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('tournaments', v_n);

  for i in 1 .. array_length(c_guards, 1) loop
    execute format('alter table %s enable trigger %I', c_guards[i][1], c_guards[i][2]);
  end loop;
  if exists (
    select 1 from unnest(c_guards[1:5][2:2]) as g(name)
    where not exists (select 1 from pg_trigger tr where tr.tgname = g.name and tr.tgenabled = 'O')) then
    raise exception 'DEMO: a guard trigger is not back on; nothing was removed.';
  end if;

  select p.id::text into v_owner from public.profiles p where p.role = 'owner' limit 1;
  perform app.audit(coalesce(v_owner, 'demo_removal'), 'demo_state_open_remove', 'tournaments', c_prefix || lpad('1', 12, '0'), v_counts,
    'Removed the made-up State Open demo data');
  perform app.mark_dirty('state open demo data removed', false);
  raise notice 'DEMO: removed %', v_counts;
end
$remove$;

commit;
