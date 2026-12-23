-- 0036_public_entry_clubs.sql: the club (academy) of each named player in a published draw, for the public bracket (D-156, 2026-12-23).
--
--   api.public_competition_entry_clubs   NEW: one row per entry of a published draw that may be named and has a club on a player's
--                                         profile. Nothing for a protected entry: app.competition_entry_faces (0018) decides, the same
--                                         rule as the names (a pair with one protected player has no row at all). players.academy is
--                                         already emptied for every player who is not a confirmed adult (0012).
--
-- Read only, no table change, no function. A build without this view shows the draw with no clubs. Undo: drop the view.
-- Apply after 0035, then run supabase/checks/0036_assertions.sql.

create view api.public_competition_entry_clubs with (security_barrier = true) as
select
  f.entry_id,
  case when f.player1_name is not null then p1.academy end as player1_club,
  case when f.player2_name is not null then p2.academy end as player2_club
from app.competition_entry_faces f
join public.event_entries en on en.id = f.entry_id
join public.players p1 on p1.id = en.player1_id
left join public.players p2 on p2.id = en.player2_id
where f.is_protected = false
  and (p1.academy is not null or p2.academy is not null)
  and exists (
    select 1
    from public.draw_slots s
    join public.draws d on d.id = s.draw_id
    where s.entry_id = f.entry_id and d.status in ('published', 'locked')
  );
grant select on api.public_competition_entry_clubs to anon, authenticated;
