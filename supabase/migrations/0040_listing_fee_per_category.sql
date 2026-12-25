-- 0040_listing_fee_per_category.sql: room for one entry fee per category in the organizer's details (D-171, 2026-12-25).
--
--   public.tournament_listing_details   entry_fee: 60 -> 800 characters (one line per category: "Open doubles: ₹1,200 per pair");
--                                       categories_text: 300 -> 600 characters (twelve categories of 40).
--
-- Only the two length checks change: no row, column, view, function or grant. Every stored row already fits.
-- Undo: put the 0031 checks back (between 1 and 300, between 1 and 60), after shortening any longer text.
-- Apply after 0039 and BEFORE the website that writes the longer text, then run supabase/checks/0040_assertions.sql.
alter table public.tournament_listing_details drop constraint tld_categories_len;
alter table public.tournament_listing_details add constraint tld_categories_len check (categories_text is null or length(categories_text) between 1 and 600);
alter table public.tournament_listing_details drop constraint tld_entry_fee_len;
alter table public.tournament_listing_details add constraint tld_entry_fee_len check (entry_fee is null or length(entry_fee) between 1 and 800);
