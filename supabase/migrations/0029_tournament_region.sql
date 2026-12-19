-- 0029_tournament_region.sql: the owner says where an organizer's or the owner's own tournament is (D-138, 2026-12-19).
--
--   public.admin_set_tournament_region  NEW: sets the region of a tournament that came from an organizer's listing (source 'submitted')
--                                       or that the owner added (source 'admin') to 'tamil_nadu' or 'unknown'. The region of such a
--                                       tournament is worked out from the district or city typed in the form; a Tamil Nadu town that is
--                                       not a district name ends up 'unknown', and an 'unknown' tournament stays off the website (D-018).
--                                       A tournament read from video titles (source 'parsed') keeps the parser's region: refused here.
--                                       'international' is never set here (international events have their own rules, D-018).
--                                       An approved tournament (published or completed) that is not hidden gets the visibility Approve
--                                       would have given it: 'public' in Tamil Nadu, 'listed_no_player_pages' otherwise. A hidden,
--                                       pending or rejected tournament keeps its visibility. A suppressed tournament is refused (D-014).
--
-- AUDIT: one audit_log row per call (ids, old and new region and visibility; never contact data). Owner only (app.require_owner).
-- Privileges: service_role only, like every admin_* function. No table grant changes: the function is SECURITY DEFINER.
-- Apply after 0028, then run supabase/checks/0029_assertions.sql.

create or replace function public.admin_set_tournament_region(p_actor text, p_id uuid, p_region text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tournaments%rowtype;
  v_vis text;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: setting the region needs a reason' using errcode = '22023'; end if;
  if p_region is null or p_region not in ('tamil_nadu', 'unknown') then raise exception 'INVALID: the region is Tamil Nadu or not known' using errcode = '22023'; end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;
  if t.source not in ('submitted', 'admin') then raise exception 'INVALID: only a tournament from an organizer or added by the owner can be moved' using errcode = '22023'; end if;
  if app.is_suppressed('tournament_id', t.id::text) then raise exception 'SUPPRESSED: a suppressed tournament cannot be changed (D-014)' using errcode = '42501'; end if;

  v_vis := t.visibility;
  if t.status in ('published', 'completed') and t.visibility <> 'hidden' then
    v_vis := case p_region when 'tamil_nadu' then 'public' else 'listed_no_player_pages' end;
  end if;
  update public.tournaments set region = p_region, visibility = v_vis where id = t.id;

  perform app.audit(p_actor, 'set_tournament_region', 'tournaments', t.id::text,
    jsonb_build_object('old_region', t.region, 'new_region', p_region, 'old_visibility', t.visibility, 'new_visibility', v_vis), p_reason);
  return jsonb_build_object('id', t.id, 'region', p_region, 'visibility', v_vis);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- Privileges: service_role only
-- ------------------------------------------------------------------------------------------------------------------
revoke all on function public.admin_set_tournament_region(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_set_tournament_region(text, uuid, text, text) to service_role;
