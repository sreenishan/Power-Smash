-- 0032_tournament_status.sql: mark an approved tournament completed or cancelled, or back to running (D-146, 2026-12-21).
--
--   public.admin_set_tournament_status   NEW: owner only, audited. Moves an approved tournament between 'published' (on or upcoming),
--                                         'completed' and 'cancelled'. A pending or rejected tournament is refused (approve it first,
--                                         admin_decide_tournament of 0008). Every move can be undone by another call: nothing is deleted.
--                                         Visibility is not changed. Note: the public views (0006 app.public_tournament_ids) show an
--                                         organizer-submitted tournament only while it is 'published' or 'completed', so cancelling one
--                                         takes it off the site until it is set back.
--
-- House rules: SECURITY DEFINER, search_path '', require_owner first, one audit_log row, EXECUTE for service_role only. No table or
-- column changes. Apply after 0031, then run supabase/checks/0032_assertions.sql. To undo the migration itself:
--   drop function public.admin_set_tournament_status(text, uuid, text, text);

create or replace function public.admin_set_tournament_status(p_actor text, p_id uuid, p_status text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tournaments%rowtype;
begin
  perform app.require_owner(p_actor);
  if p_status is null or p_status not in ('published', 'completed', 'cancelled') then
    raise exception 'INVALID: the status must be published, completed or cancelled' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 or length(p_reason) > 500 then
    raise exception 'INVALID: a status change needs a reason' using errcode = '22023';
  end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;
  if t.status not in ('published', 'completed', 'cancelled') then
    raise exception 'INVALID: approve the tournament before marking it completed or cancelled' using errcode = '22023';
  end if;
  if t.status = p_status then
    return jsonb_build_object('id', t.id, 'status', t.status, 'changed', false);
  end if;
  perform set_config('app.override_bypass', 'on', true);
  update public.tournaments set status = p_status where id = t.id;
  perform set_config('app.override_bypass', 'off', true);
  perform app.audit(p_actor, 'set_tournament_status', 'tournaments', t.id::text,
    jsonb_build_object('old_status', t.status, 'new_status', p_status), p_reason);
  perform app.mark_dirty('tournament status', false);
  return jsonb_build_object('id', t.id, 'status', p_status, 'changed', true);
end;
$$;

revoke all on function public.admin_set_tournament_status(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_set_tournament_status(text, uuid, text, text) to service_role;
