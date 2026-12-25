-- 0039_public_event_fees.sql: the entry fee of each event the site shows, for the tournament and event pages (D-170, 2026-12-25).
--
--   api.public_competition_event_fees   NEW: event id and fee in integer paise, one row per public event that HAS a fee. The owner sets the
--                                       fee under Registrations (0020 admin_set_event_registration). 0020's own public view shows a fee only
--                                       while registration on the site is open; the fee is worth showing without it. Never a draft event,
--                                       never an event of a hidden tournament (app.competition_public_events). No name, no payment, no contact.
--
-- Read only, no table change, no function. A build without this view shows no event fees. Undo: drop the view.
-- Apply after 0038, then run supabase/checks/0039_assertions.sql.

create view api.public_competition_event_fees with (security_barrier = true) as
select
  e.id as event_id,
  e.entry_fee_paise
from public.tournament_events e
join app.competition_public_events pe on pe.id = e.id
where e.entry_fee_paise is not null;
grant select on api.public_competition_event_fees to anon, authenticated;
