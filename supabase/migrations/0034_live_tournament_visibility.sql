-- 0034_live_tournament_visibility.sql: live score pages hear at once when a tournament is hidden or shown again (D-154, 2026-12-23).
--
-- Found in the live test of 2026-12-23: hiding a tournament while one of its matches was being scored left that match on score pages
-- that were already open (up to 5 minutes, until their next check), because 0027 broadcasts only after a tap or a match change, and
-- app.competition_live_broadcast sends nothing for a match that is not public any more.
--
--   app.tournament_row_public          NEW: the row part of 0006 app.public_tournament_ids (visibility, region, status, source and
--                                       the non-Tamil-Nadu setting), without the suppression list. Used only to know whether a
--                                       tournament WAS public before a change. The self-check compares it with the view on every row.
--   app.competition_tournament_live_refresh  NEW: for each live or paused, unconfirmed match of one tournament (event not draft, draw
--                                       published or locked: the matches a score page could show): if the tournament is public now,
--                                       the normal 0027 broadcast (the score); if it was public before and is not now, 'gone' with the
--                                       three ids only (match, event, court), to the same topics as 0027. Nothing for a tournament that
--                                       was never public, and nothing while the owner's live switch is off.
--   triggers                           after a change of visibility, region, status or source of a tournament; after a tournament key
--                                       is added to or released from the suppression list (the emergency hide).
--
-- FAIL SAFE (as 0027): every send is inside its own exception block; Realtime trouble never blocks hiding a tournament.
-- Not covered: changing the non-Tamil-Nadu setting itself (archive_settings) does not broadcast; open pages catch up on their next check.
-- House rules: SECURITY DEFINER, search_path '', EXECUTE revoked from the API roles. No table or column changes. Apply after 0033, then
-- run supabase/checks/0034_assertions.sql. To undo the migration itself:
--   drop trigger tournaments_live_visibility on public.tournaments; drop trigger suppression_live_visibility on public.suppression;
--   drop function app.competition_tournament_visibility_broadcast(); drop function app.competition_suppression_visibility_broadcast();
--   drop function app.competition_tournament_live_refresh(uuid, boolean); drop function app.tournament_row_public(text, text, text, text);

-- ------------------------------------------------------------------------------------------------------------------
-- app.tournament_row_public: the row test of 0006 app.public_tournament_ids (keep the two in step; the self-check compares them)
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.tournament_row_public(p_visibility text, p_region text, p_status text, p_source text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_visibility in ('public', 'listed_no_player_pages')
    and p_region <> 'international'
    and (p_region = 'tamil_nadu' or (select s.value from public.archive_settings s where s.key = 'non_tn_tournament_pages') = 'on')
    and p_status not in ('cancelled', 'rejected')
    and (p_source <> 'submitted' or p_status in ('published', 'completed')),
    false);
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_tournament_live_refresh: tell open score pages about one tournament's live matches
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_tournament_live_refresh(p_tournament uuid, p_was_public boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
  v_now boolean;
  v_payload jsonb;
  v_topics text[];
  v_topic text;
  v_sent integer := 0;
begin
  if p_tournament is null then return 0; end if;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return 0; end if;
  if not coalesce((select s.on_now from app.competition_live_settings s), false) then return 0; end if;
  v_now := exists (select 1 from app.public_tournament_ids pt where pt.id = p_tournament);
  if not v_now and not coalesce(p_was_public, false) then return 0; end if;
  for m in
    select cm.id, cm.event_id, cm.court_id
      from public.competition_matches cm
      join public.tournament_events e on e.id = cm.event_id
     where e.tournament_id = p_tournament
       and e.status <> 'draft'
       and cm.status in ('live', 'paused')
       and not cm.confirmed
       and exists (select 1 from public.draws d where d.event_id = cm.event_id and d.status in ('published', 'locked'))
     order by cm.id
  loop
    if v_now then
      v_sent := v_sent + app.competition_live_broadcast(m.id);
    else
      v_payload := jsonb_build_object('match_id', m.id, 'event_id', m.event_id, 'court_id', m.court_id);
      v_topics := array['live:match:' || m.id::text, 'live:event:' || m.event_id::text, 'live:all'];
      if m.court_id is not null then v_topics := v_topics || ('live:court:' || m.court_id::text); end if;
      foreach v_topic in array v_topics loop
        begin
          execute 'select realtime.send($1, $2, $3, false)' using v_payload, 'gone', v_topic;
          v_sent := v_sent + 1;
        exception when others then
          null;  -- Realtime trouble never blocks hiding a tournament; pages catch up on their next check
        end;
      end loop;
    end if;
  end loop;
  return v_sent;
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- Trigger functions
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_tournament_visibility_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- the suppression list did not change in this update, so the old row's test plus today's list is the old answer
  perform app.competition_tournament_live_refresh(new.id,
    app.tournament_row_public(old.visibility, old.region, old.status, old.source)
    and not exists (select 1 from app.suppressed_keys k where k.kind = 'tournament_id' and k.value = old.id::text));
  return null;
exception when others then
  return null;  -- never block the tournament change
end;
$$;

create or replace function app.competition_suppression_visibility_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tournaments%rowtype;
  v_was boolean;
begin
  if new.kind <> 'tournament_id' or new.value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  select * into t from public.tournaments where id = new.value::uuid;
  if not found then return null; end if;
  if new.released_at is null then
    -- a new hide: it was public if the row was and no OTHER active key hid it already
    v_was := app.tournament_row_public(t.visibility, t.region, t.status, t.source)
      and not exists (select 1 from public.suppression s
                       where s.kind = 'tournament_id' and s.value = new.value and s.released_at is null and s.id <> new.id);
  else
    v_was := false;  -- a release: it was hidden; if it is public now, the refresh sends the score
  end if;
  perform app.competition_tournament_live_refresh(t.id, v_was);
  return null;
exception when others then
  return null;  -- never block the emergency hide
end;
$$;

create trigger tournaments_live_visibility after update on public.tournaments
  for each row when ((old.visibility, old.region, old.status, old.source) is distinct from (new.visibility, new.region, new.status, new.source))
  execute function app.competition_tournament_visibility_broadcast();
create trigger suppression_live_visibility after insert or update on public.suppression
  for each row when (new.kind = 'tournament_id')
  execute function app.competition_suppression_visibility_broadcast();

revoke all on function app.tournament_row_public(text, text, text, text) from public, anon, authenticated;
revoke all on function app.competition_tournament_live_refresh(uuid, boolean) from public, anon, authenticated;
revoke all on function app.competition_tournament_visibility_broadcast() from public, anon, authenticated;
revoke all on function app.competition_suppression_visibility_broadcast() from public, anon, authenticated;
