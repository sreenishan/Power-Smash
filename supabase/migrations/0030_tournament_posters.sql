-- 0030_tournament_posters.sql: organizers upload a poster with their listing; it goes public only when the owner approves (D-139, 2026-12-19).
--
--   The two Storage buckets are made in the Supabase dashboard (Storage, New bucket), NOT here: no migration touches the storage
--   schema (tests/supabase/migrations-structure.test.ts), like the `creatives` bucket. Settings (docs/OWNER_TODO.md):
--     poster-uploads      PRIVATE, file size limit 1.5 MB, allowed type image/jpeg: what /api/poster-upload stores.
--     tournament-posters  PUBLIC,  file size limit 1.5 MB, allowed type image/jpeg: an approved tournament's poster.
--   Neither gets a policy: only the service role (the server) writes; visitors read approved posters by their public URL.
--   public.admin_set_tournament_poster  NEW: sets or clears tournaments.poster_path (owner only, audited). The path is the stored file
--                                       name `<32 hex>.jpg` or null; nothing else is accepted. The column and its place in
--                                       api.public_tournaments already exist (0004, 0006).
--
-- AUDIT: one audit_log row per call (ids and old and new path only). Privileges: service_role only, like every admin_* function.
-- Make the two buckets, apply this after 0029, then run supabase/checks/0030_assertions.sql (it checks the buckets too).

create or replace function public.admin_set_tournament_poster(p_actor text, p_id uuid, p_path text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tournaments%rowtype;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: setting the poster needs a reason' using errcode = '22023'; end if;
  if p_path is not null and p_path !~ '^[0-9a-f]{32}\.jpg$' then raise exception 'INVALID: the poster name is not valid' using errcode = '22023'; end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;
  update public.tournaments set poster_path = p_path where id = t.id;
  perform app.audit(p_actor, 'set_tournament_poster', 'tournaments', t.id::text,
    jsonb_build_object('old_path', t.poster_path, 'new_path', p_path), p_reason);
  return jsonb_build_object('id', t.id, 'posterPath', p_path);
end;
$$;

revoke all on function public.admin_set_tournament_poster(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_set_tournament_poster(text, uuid, text, text) to service_role;
