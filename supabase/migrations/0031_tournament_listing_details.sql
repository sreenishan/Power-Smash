-- 0031_tournament_listing_details.sql: the organizer's own details on an approved tournament's page (D-141, 2026-12-19).
--
--   public.tournament_listing_details        NEW: one row per tournament: organizer or association, categories, age groups, entry fee,
--                                             how to register (free text the organizer typed) and the registration link. Contact
--                                             details are never stored here: the admin holds back a field with a phone number, email
--                                             address or web address (src/lib/contracts/listing-details.ts), and the function below refuses
--                                             them again. The organizer's phone and email stay on the lead (D-029).
--   api.public_tournament_listing_details    NEW: the public read, only for tournaments the site shows (app.public_tournament_ids).
--   public.admin_set_tournament_listing_details  NEW: owner only, audited: sets the details (all six at once; null clears a field).
--
-- House rules: RLS on with NO policies, everything revoked, service_role SELECT only on the table; writes only through the function.
-- AUDIT: one audit_log row per call (the field names that changed, not their text). Apply after 0030, then run
-- supabase/checks/0031_assertions.sql.

create table public.tournament_listing_details (
  tournament_id         uuid        primary key references public.tournaments (id) on delete restrict,
  organization          text,
  categories_text       text,
  age_groups_text       text,
  entry_fee             text,
  registration_details  text,
  registration_url      text,
  updated_at            timestamptz not null default now(),
  constraint tld_organization_len check (organization is null or length(organization) between 1 and 120),
  constraint tld_categories_len check (categories_text is null or length(categories_text) between 1 and 300),
  constraint tld_age_groups_len check (age_groups_text is null or length(age_groups_text) between 1 and 200),
  constraint tld_entry_fee_len check (entry_fee is null or length(entry_fee) between 1 and 60),
  constraint tld_registration_details_len check (registration_details is null or length(registration_details) between 1 and 800),
  constraint tld_registration_url_shape check (registration_url is null or (length(registration_url) <= 300 and registration_url ~ '^https://[^/@[:space:]]+\.[^/@[:space:]]+(/[^[:space:]]*)?$'))
);
comment on table public.tournament_listing_details is 'Public after approval (through api.public_tournament_listing_details). The organizer''s listing details with no contact data (D-141). Written only by admin_set_tournament_listing_details.';

alter table public.tournament_listing_details enable row level security;
revoke all on table public.tournament_listing_details from public, anon, authenticated, service_role;
grant select on public.tournament_listing_details to service_role;

-- the free-text check, shared by every text field: no phone number (9 or more digits in one run, any usual separator), no email
-- address, no web address; no control or direction-override characters
create or replace function app.listing_text_ok(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_text is null or (
    p_text !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]'
    and p_text !~* '[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+'
    and p_text !~* '[a-z0-9._%+-]+[[:space:]]*[\[\(\{<][[:space:]]*at[[:space:]]*[\]\)\}>]'
    and p_text !~* '(https?://|www\.|[a-z0-9-]+\.(com|in|org|net|co|info|me|io|app|link|ly)([^a-z0-9]|$))'
    and not exists (
      select 1 from regexp_matches(p_text, '[+0-9(][0-9[:space:].()-]{5,}[0-9]', 'g') as m(x)
      where length(regexp_replace(m.x[1], '[^0-9]', '', 'g')) >= 9
    )
  )
$$;

create or replace function public.admin_set_tournament_listing_details(p_actor text, p_id uuid, p_details jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tournaments%rowtype;
  v_old public.tournament_listing_details%rowtype;
  v_org text := nullif(btrim(p_details ->> 'organization'), '');
  v_cat text := nullif(btrim(p_details ->> 'categories'), '');
  v_age text := nullif(btrim(p_details ->> 'ageGroups'), '');
  v_fee text := nullif(btrim(p_details ->> 'entryFee'), '');
  v_reg text := nullif(btrim(p_details ->> 'registrationDetails'), '');
  v_url text := nullif(btrim(p_details ->> 'registrationLink'), '');
  v_changed text[] := '{}';
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: setting the details needs a reason' using errcode = '22023'; end if;
  if p_details is null or jsonb_typeof(p_details) <> 'object' then raise exception 'INVALID: the details must be an object' using errcode = '22023'; end if;
  if not (app.listing_text_ok(v_org) and app.listing_text_ok(v_cat) and app.listing_text_ok(v_age) and app.listing_text_ok(v_fee) and app.listing_text_ok(v_reg)) then
    raise exception 'INVALID: a detail has a phone number, email address, web address or characters that cannot be shown' using errcode = '22023';
  end if;
  if v_url is not null and (length(v_url) > 300 or v_url !~ '^https://[^/@[:space:]]+\.[^/@[:space:]]+(/[^[:space:]]*)?$') then
    raise exception 'INVALID: the registration link must be a plain https address' using errcode = '22023';
  end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: tournament not found' using errcode = 'P0002'; end if;
  select * into v_old from public.tournament_listing_details where tournament_id = t.id;
  if v_old.organization is distinct from v_org then v_changed := array_append(v_changed, 'organization'); end if;
  if v_old.categories_text is distinct from v_cat then v_changed := array_append(v_changed, 'categories'); end if;
  if v_old.age_groups_text is distinct from v_age then v_changed := array_append(v_changed, 'ageGroups'); end if;
  if v_old.entry_fee is distinct from v_fee then v_changed := array_append(v_changed, 'entryFee'); end if;
  if v_old.registration_details is distinct from v_reg then v_changed := array_append(v_changed, 'registrationDetails'); end if;
  if v_old.registration_url is distinct from v_url then v_changed := array_append(v_changed, 'registrationLink'); end if;
  insert into public.tournament_listing_details as d (tournament_id, organization, categories_text, age_groups_text, entry_fee, registration_details, registration_url, updated_at)
    values (t.id, v_org, v_cat, v_age, v_fee, v_reg, v_url, now())
    on conflict (tournament_id) do update set organization = excluded.organization, categories_text = excluded.categories_text,
      age_groups_text = excluded.age_groups_text, entry_fee = excluded.entry_fee, registration_details = excluded.registration_details,
      registration_url = excluded.registration_url, updated_at = now();
  perform app.audit(p_actor, 'set_tournament_listing_details', 'tournaments', t.id::text, jsonb_build_object('changed', to_jsonb(v_changed)), p_reason);
  return jsonb_build_object('id', t.id, 'changed', to_jsonb(v_changed));
end;
$$;

revoke all on function app.listing_text_ok(text) from public, anon, authenticated;
revoke all on function public.admin_set_tournament_listing_details(text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_set_tournament_listing_details(text, uuid, jsonb, text) to service_role;

create view api.public_tournament_listing_details with (security_barrier = true) as
select
  d.tournament_id,
  d.organization,
  d.categories_text,
  d.age_groups_text,
  d.entry_fee,
  d.registration_details,
  d.registration_url
from public.tournament_listing_details d
join app.public_tournament_ids pt on pt.id = d.tournament_id;

comment on view api.public_tournament_listing_details is 'Public. The organizer''s listing details of a tournament the site shows (D-141). No contact data.';
grant select on api.public_tournament_listing_details to anon, authenticated;
