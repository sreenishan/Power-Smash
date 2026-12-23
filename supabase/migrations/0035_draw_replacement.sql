-- 0035_draw_replacement.sql: put a replacement into a published draw in place of a withdrawn entry (D-155, 2026-12-23).
--
-- Until now a published draw could never change (0017 guards), so a player who dropped out after the draw could only give a walkover.
-- Tournament software lets the referee put a reserve (or a new pair) into the empty place as long as that place has not played yet.
--
--   app.competition_draw_slots_guard   REPLACED: as 0017, plus ONE narrow exception: while admin_replace_draw_entry runs (a
--                                       transaction-local switch it sets and clears), the entry of one slot of a published or locked
--                                       draw may change. Position, group and draw never change; every other write is still refused.
--   public.admin_replace_draw_entry    NEW: 'run' access (owner, or an organizer of the tournament, as withdrawing an entry), audited.
--                                       The leaving entry must sit in the published draw of its event; it is withdrawn here if it is
--                                       not withdrawn already. Every match it is on must be unplayed: not confirmed, status scheduled,
--                                       ready or postponed, no game scores and no live-scoring rally recorded. Otherwise it is too late
--                                       (record a walkover instead). The replacement must be an active entry (pending, confirmed or
--                                       waitlisted) of the same event that is not in the draw; it becomes confirmed (the event's
--                                       capacity applies when it was waitlisted). It takes the slot and the leaving entry's side in each
--                                       of those unplayed matches (revision + 1, so an open admin screen sees STALE). Seeds are not moved.
--
-- House rules: SECURITY DEFINER, search_path '', access check first, one audit_log row, EXECUTE for service_role only. No table or
-- column changes. Apply after 0034, then run supabase/checks/0035_assertions.sql. To undo the migration itself, run the 0017 body of
-- app.competition_draw_slots_guard again and:
--   drop function public.admin_replace_draw_entry(text, uuid, uuid, text);

-- ------------------------------------------------------------------------------------------------------------------
-- app.competition_draw_slots_guard: the 0017 body plus the replacement exception
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.competition_draw_slots_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  select d.status into v_status from public.draws d where d.id = case when tg_op = 'DELETE' then old.draw_id else new.draw_id end;
  -- D-155: admin_replace_draw_entry may change the entry of one slot of a published draw, nothing else
  if tg_op = 'UPDATE' and v_status is not null and v_status <> 'draft'
     and coalesce(current_setting('app.draw_replace', true), '') = 'on'
     and new.draw_id = old.draw_id and new.position = old.position and new.group_label is not distinct from old.group_label
     and old.entry_id is not null and new.entry_id is not null then
    return new;
  end if;
  -- a missing draw (cascade delete of a draft) is fine; anything but a draft is refused
  if v_status is not null and v_status <> 'draft' then
    raise exception 'INVALID: the slots of a published draw cannot change' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.draw_id <> new.draw_id then raise exception 'INVALID: a slot cannot move to another draw' using errcode = '42501'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- public.admin_replace_draw_entry
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_replace_draw_entry(p_actor text, p_old uuid, p_new uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  en_old public.event_entries%rowtype;
  en_new public.event_entries%rowtype;
  e public.tournament_events%rowtype;
  d public.draws%rowtype;
  v_position integer;
  v_withdrawn boolean := false;
  v_played integer;
  v_changed integer;
begin
  perform app.require_competition_access(p_actor, app.competition_tournament_of('entry', p_old), 'run');
  perform app.competition_reason(p_reason);
  if p_new is null or p_old is null or p_new = p_old then raise exception 'INVALID: choose another entry as the replacement' using errcode = '22023'; end if;

  select * into en_old from public.event_entries where id = p_old;
  if not found then raise exception 'NOT_FOUND: entry not found' using errcode = 'P0002'; end if;
  -- the event's row lock first, as every entry and draw write does
  select * into e from public.tournament_events where id = en_old.event_id for update;
  select * into en_old from public.event_entries where id = p_old for update;
  select * into en_new from public.event_entries where id = p_new for update;
  if not found then raise exception 'NOT_FOUND: the replacement entry was not found' using errcode = 'P0002'; end if;
  if en_new.event_id <> e.id then raise exception 'INVALID: the replacement must be an entry of the same event' using errcode = '22023'; end if;

  select * into d from public.draws where event_id = e.id;
  if not found or d.status = 'draft' then
    raise exception 'INVALID: the draw is not published; change places by hand instead' using errcode = '22023';
  end if;
  select s.position into v_position from public.draw_slots s where s.draw_id = d.id and s.entry_id = en_old.id;
  if v_position is null then raise exception 'INVALID: the entry is not in the draw' using errcode = '22023'; end if;
  if exists (select 1 from public.draw_slots s where s.draw_id = d.id and s.entry_id = en_new.id) then
    raise exception 'INVALID: the replacement is already in the draw' using errcode = '22023';
  end if;
  if en_new.status not in ('pending', 'confirmed', 'waitlisted') then
    raise exception 'INVALID: the replacement entry is %; add it again first', en_new.status using errcode = '22023';
  end if;

  -- too late once any match of the leaving entry has started, has a score or a result
  select count(*) into v_played
    from public.competition_matches m
   where m.event_id = e.id and (m.side_a_entry = en_old.id or m.side_b_entry = en_old.id)
     and (m.confirmed or m.status not in ('scheduled', 'ready', 'postponed')
          or exists (select 1 from public.match_games g where g.match_id = m.id)
          or exists (select 1 from public.match_score_events x where x.match_id = m.id));
  if v_played > 0 then
    raise exception 'INVALID: the entry has already started or played a match, so it cannot be replaced; record a walkover instead' using errcode = '22023';
  end if;

  if en_old.status not in ('withdrawn', 'rejected') then
    update public.event_entries set status = 'withdrawn' where id = en_old.id;
    delete from public.event_entry_players where entry_id = en_old.id;
    v_withdrawn := true;
  end if;
  if en_new.status not in ('pending', 'confirmed') and e.capacity is not null
     and (select count(*) from public.event_entries x where x.event_id = e.id and x.status in ('pending', 'confirmed')) >= e.capacity then
    raise exception 'INVALID: the event is full (capacity %)', e.capacity using errcode = '22023';
  end if;
  update public.event_entries set status = 'confirmed' where id = en_new.id and status <> 'confirmed';

  perform set_config('app.draw_replace', 'on', true);
  update public.draw_slots set entry_id = en_new.id where draw_id = d.id and position = v_position;
  perform set_config('app.draw_replace', 'off', true);

  update public.competition_matches
     set side_a_entry = case when side_a_entry = en_old.id then en_new.id else side_a_entry end,
         side_b_entry = case when side_b_entry = en_old.id then en_new.id else side_b_entry end,
         revision = revision + 1
   where event_id = e.id and (side_a_entry = en_old.id or side_b_entry = en_old.id);
  get diagnostics v_changed = row_count;

  perform app.audit(p_actor, 'replace_draw_entry', 'draws', d.id::text,
    jsonb_build_object('event_id', e.id, 'position', v_position, 'old_entry', en_old.id, 'new_entry', en_new.id,
                       'old_status', en_old.status, 'replacement_old_status', en_new.status, 'withdrawn_here', v_withdrawn, 'matches_changed', v_changed),
    p_reason);
  perform app.mark_dirty('competition draw entry replaced', false);
  return jsonb_build_object('drawId', d.id, 'position', v_position, 'oldEntryId', en_old.id, 'newEntryId', en_new.id,
                            'oldWithdrawn', v_withdrawn, 'matchesChanged', v_changed);
end;
$$;

revoke all on function app.competition_draw_slots_guard() from public, anon, authenticated;
revoke all on function public.admin_replace_draw_entry(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_replace_draw_entry(text, uuid, uuid, text) to service_role;
