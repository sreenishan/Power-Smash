-- 0038_registration_groups.sql: one registration for several events, club and district, and a real closing date (2026-12-23).
--
--   event_registrations   + club, district, partner_club, partner_district (optional, as typed; PRIVATE like the names; cleared by the
--                           keep-for job together with the names) and group_ref, the code shared by the events of one registration
--                           (PSG-<year>-<6 characters>). A registration for one event made the old way has no group_ref.
--   app.registration_refusal            NEW, internal: every rule of one registration in one place (under the event's row lock): the
--                                       0020 rules, plus three that were missing: the last day to register (tournament_rules, 0037;
--                                       India calendar day, that day still counts), a tournament that is completed or whose last day has
--                                       passed, and a phone + name that was already added to the entries of the event.
--   public.registration_submit          REPLACED (0020 body): uses it, and takes the four new fields as OPTIONAL keys. The older site
--                                       code, which does not send them, works as before and gets no outcome it does not know.
--   public.registration_submit_group    NEW: 1 to 6 different events of ONE tournament, all or nothing.
--   public.registration_lookup_group    NEW: the endpoint's idempotency question for a group, before the human check (as 0020).
--   app.registration_payment_to_entry   NEW trigger: a payment checked on a registration marks the entry it becomes (0037 table).
--   app.platform_retention              REPLACED (0025 body): also clears the four new fields; the clean-row check asks for it.
--
-- House rules (0020): the endpoint functions are SECURITY DEFINER with search_path '', EXECUTE for service_role only, and the owner's
-- registration switch is their first statement; audit rows carry ids, codes and amounts, never a name, phone, club or district. The api
-- views stay as they are; the public last day comes from api.public_tournament_rules. Apply after 0037 (safe while the older site code
-- runs), then run supabase/checks/0038_assertions.sql. To undo the migration itself, run the 0020 body of registration_submit and the
-- 0025 body of app.platform_retention again, and:
--   drop function public.registration_submit_group(jsonb); drop function public.registration_lookup_group(uuid, uuid[], text);
--   drop trigger event_registrations_payment_to_entry on public.event_registrations; drop function app.registration_payment_to_entry();
--   drop function app.registration_refusal(uuid, text, text, text);
--   alter table public.event_registrations drop constraint event_registrations_anonymised_clean;   (then add the 0025 one again)
--   alter table public.event_registrations drop column club, drop column district, drop column partner_club, drop column partner_district, drop column group_ref;
--   drop function app.registration_place_ok(text, integer);

-- ------------------------------------------------------------------------------------------------------------------
-- A club or district as typed: one trimmed line, and the listing text rule (0031): no phone number, email or web address
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.registration_place_ok(p text, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (p = btrim(p) and length(p) between 1 and p_max and p !~ '[[:cntrl:]<>]' and app.listing_text_ok(p));
$$;

alter table public.event_registrations
  add column club text constraint event_registrations_club check (app.registration_place_ok(club, 120)),
  add column district text constraint event_registrations_district check (app.registration_place_ok(district, 60)),
  add column partner_club text constraint event_registrations_partner_club check (app.registration_place_ok(partner_club, 120)),
  add column partner_district text constraint event_registrations_partner_district check (app.registration_place_ok(partner_district, 60)),
  add column group_ref text constraint event_registrations_group_ref check (group_ref is null or group_ref ~ '^PSG-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{6}$');
alter table public.event_registrations add constraint event_registrations_partner_place check (
  player2_name is not null or (partner_club is null and partner_district is null)
);
comment on column public.event_registrations.club is 'Private. The club or academy of the first player, as typed. Cleared with the names (0025 job).';
comment on column public.event_registrations.district is 'Private. The district of the first player, as typed. Cleared with the names.';
comment on column public.event_registrations.partner_club is 'Private. The club or academy of the partner, as typed. Cleared with the names.';
comment on column public.event_registrations.partner_district is 'Private. The district of the partner, as typed. Cleared with the names.';
comment on column public.event_registrations.group_ref is 'The one code of a registration for several events; null for a registration made for one event the old way.';
create unique index event_registrations_group_event_idx on public.event_registrations (group_ref, event_id) where group_ref is not null;
create index event_registrations_converted_dup_idx on public.event_registrations (event_id, contact_phone, player_key) where status = 'converted';

-- the 0025 rule for a cleaned row, with the new fields
alter table public.event_registrations drop constraint event_registrations_anonymised_clean;
alter table public.event_registrations add constraint event_registrations_anonymised_clean check (
  anonymised_at is null or (contact_phone is null and contact_email is null and payment_reference is null and ip_hash is null and player1_name = 'Anonymised'
    and (player2_name is null or player2_name = 'Anonymised partner')
    and club is null and district is null and partner_club is null and partner_district is null)
);

-- ------------------------------------------------------------------------------------------------------------------
-- registration_refusal: why this person cannot register for this event now, or null. The caller holds the event's row lock.
-- 'closed' carries a reason ('deadline_passed' or 'tournament_over') where there is one; older code reads the outcome only.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.registration_refusal(p_event uuid, p_p1 text, p_p2 text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.tournament_events%rowtype;
  t public.tournaments%rowtype;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_deadline date;
  v_need integer;
  v_taken integer;
  v_key text := lower(regexp_replace(p_p1, '\s+', ' ', 'g'));
begin
  select * into e from public.tournament_events where id = p_event;
  if not found or e.status <> 'open' or not e.registration_open
     or not exists (select 1 from app.competition_public_events pe where pe.id = e.id)
     or app.registration_event_is_junior(e.id) then
    return jsonb_build_object('outcome', 'closed');
  end if;
  select * into t from public.tournaments where id = e.tournament_id;
  if t.status in ('completed', 'cancelled') or coalesce(t.end_date, t.start_date) < v_today then
    return jsonb_build_object('outcome', 'closed', 'reason', 'tournament_over');
  end if;
  select tr.registration_deadline into v_deadline from public.tournament_rules tr where tr.tournament_id = e.tournament_id;
  if v_deadline < v_today then return jsonb_build_object('outcome', 'closed', 'reason', 'deadline_passed'); end if;

  v_need := case when e.category in ('MS', 'WS', 'BS', 'GS') then 1 else 2 end;
  if v_need = 2 and p_p2 is null then return jsonb_build_object('outcome', 'partner_required'); end if;
  if v_need = 1 and p_p2 is not null then return jsonb_build_object('outcome', 'partner_not_allowed'); end if;
  if p_p2 is not null and lower(p_p2) = lower(p_p1) then return jsonb_build_object('outcome', 'partner_required'); end if;
  -- waiting for the owner, or already an entry of the event (unless that entry was withdrawn or rejected since)
  if exists (select 1 from public.event_registrations x
              where x.event_id = e.id and x.contact_phone = p_phone and x.player_key = v_key
                and (x.status in ('submitted', 'payment_verified')
                     or (x.status = 'converted' and exists (select 1 from public.event_entries en where en.id = x.entry_id and en.status not in ('withdrawn', 'rejected'))))) then
    return jsonb_build_object('outcome', 'already_registered');
  end if;
  if e.capacity is not null then
    v_taken := (select count(*) from public.event_registrations x where x.event_id = e.id and x.status in ('submitted', 'payment_verified'))
             + (select count(*) from public.event_entries en where en.event_id = e.id and en.status in ('pending', 'confirmed'));
    if v_taken >= e.capacity then return jsonb_build_object('outcome', 'full'); end if;
  end if;
  return null;
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- registration_submit: the 0020 record {ref, idempotencyKey, eventId, player1Name, player2Name, phone, email, whatsappOk,
-- paymentReference, consentId, consentVersion, consentText, ipHash} plus, each OPTIONAL, club, district, partnerClub, partnerDistrict.
-- Outcomes as in 0020: closed, full, already_registered, partner_required, partner_not_allowed, ref_taken, replay, conflict, created.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.registration_submit(p_record jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array['ref', 'idempotencyKey', 'eventId', 'player1Name', 'player2Name', 'phone', 'email', 'whatsappOk',
    'paymentReference', 'consentId', 'consentVersion', 'consentText', 'ipHash'];
  v_optional constant text[] := array['club', 'district', 'partnerClub', 'partnerDistrict'];
  e public.tournament_events%rowtype;
  r public.event_registrations%rowtype;
  v_key uuid;
  v_event uuid;
  v_p1 text;
  v_p2 text;
  v_phone text;
  v_email text;
  v_payref text;
  v_refusal jsonb;
  k text;
  v_id uuid;
  v_sha text;
begin
  -- access check FIRST: the owner's switch (0017 competition_settings.registration_enabled, off by default)
  if not coalesce((select s.registration_enabled from public.competition_settings s where s.id = 1), false) then
    return jsonb_build_object('outcome', 'closed');
  end if;
  -- the clubs and districts are optional: the older site code does not send them
  perform app.competition_keys(case when jsonb_typeof(p_record) = 'object' then p_record - v_optional else p_record end, v_allowed, 'registration');
  foreach k in array v_optional loop
    if p_record ? k and jsonb_typeof(p_record -> k) not in ('string', 'null') then raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023'; end if;
    if not app.registration_place_ok(nullif(p_record ->> k, ''), case when k in ('club', 'partnerClub') then 120 else 60 end) then
      raise exception 'INVALID: a club or district is not acceptable' using errcode = '22023';
    end if;
  end loop;
  v_key := app.competition_uuid(p_record -> 'idempotencyKey', 'idempotencyKey');
  v_event := app.competition_uuid(p_record -> 'eventId', 'eventId');
  if v_key is null or v_event is null then raise exception 'INVALID: the registration needs its key and event' using errcode = '22023'; end if;
  if jsonb_typeof(p_record -> 'ref') <> 'string' or (p_record ->> 'ref') !~ '^PSR-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{6}$' then
    raise exception 'INVALID: bad reference' using errcode = '22023';
  end if;
  if jsonb_typeof(p_record -> 'player1Name') <> 'string' or jsonb_typeof(p_record -> 'player2Name') not in ('string', 'null')
     or jsonb_typeof(p_record -> 'phone') <> 'string' or jsonb_typeof(p_record -> 'email') not in ('string', 'null')
     or jsonb_typeof(p_record -> 'paymentReference') not in ('string', 'null') or jsonb_typeof(p_record -> 'whatsappOk') <> 'boolean'
     or jsonb_typeof(p_record -> 'consentId') <> 'string' or jsonb_typeof(p_record -> 'consentVersion') <> 'string'
     or jsonb_typeof(p_record -> 'consentText') <> 'string' or jsonb_typeof(p_record -> 'ipHash') not in ('string', 'null') then
    raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023';
  end if;
  v_p1 := p_record ->> 'player1Name';
  v_p2 := nullif(p_record ->> 'player2Name', '');
  v_phone := p_record ->> 'phone';
  v_email := nullif(p_record ->> 'email', '');
  v_payref := nullif(p_record ->> 'paymentReference', '');
  if not app.registration_line_ok(v_p1, 80) or (v_p2 is not null and not app.registration_line_ok(v_p2, 80)) then
    raise exception 'INVALID: a player name is not acceptable' using errcode = '22023';
  end if;
  if v_p2 is null and (nullif(p_record ->> 'partnerClub', '') is not null or nullif(p_record ->> 'partnerDistrict', '') is not null) then
    raise exception 'INVALID: a partner club or district needs a partner' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{8,15}$' then raise exception 'INVALID: bad phone' using errcode = '22023'; end if;
  if v_payref is not null and (v_payref !~ '^[A-Z0-9]{8,30}$' or length(regexp_replace(v_payref, '[^0-9]', '', 'g')) < 6 or app.registration_card_like(v_payref)) then
    raise exception 'INVALID: bad payment reference' using errcode = '22023';
  end if;
  if length(p_record ->> 'consentText') not between 20 and 4000 then raise exception 'INVALID: bad consent text' using errcode = '22023'; end if;

  -- the event's row lock first: of two identical requests the second waits here and is then seen as a retry
  select * into e from public.tournament_events where id = v_event for update;
  -- a retry of the same submission (the endpoint looked before Turnstile; this closes the race between two identical requests)
  select * into r from public.event_registrations where idempotency_key = v_key;
  if found then
    if r.event_id = v_event and r.contact_phone = v_phone then return jsonb_build_object('outcome', 'replay', 'ref', r.ref); end if;
    return jsonb_build_object('outcome', 'conflict');
  end if;

  v_refusal := app.registration_refusal(v_event, v_p1, v_p2, v_phone);
  if v_refusal is not null then return v_refusal; end if;

  -- the notice text as shown, kept once per id and version (0002 evidence table); a different text under the same version is refused
  v_sha := encode(sha256(convert_to(p_record ->> 'consentText', 'UTF8')), 'hex');
  insert into public.notice_versions (id, version, sha256, "text")
    values (p_record ->> 'consentId', p_record ->> 'consentVersion', v_sha, p_record ->> 'consentText')
    on conflict (id, version) do nothing;
  if (select nv.sha256 from public.notice_versions nv where nv.id = p_record ->> 'consentId' and nv.version = p_record ->> 'consentVersion') <> v_sha then
    raise exception 'INVALID: the consent text does not match its version' using errcode = '22023';
  end if;

  begin
    insert into public.event_registrations (ref, idempotency_key, event_id, player1_name, player2_name, contact_phone, contact_email, whatsapp_ok,
                                            payment_reference, fee_paise_at_submit, consent_id, consent_version, consent_at, ip_hash,
                                            club, district, partner_club, partner_district)
      values (p_record ->> 'ref', v_key, e.id, v_p1, v_p2, v_phone, v_email, (p_record ->> 'whatsappOk')::boolean,
              v_payref, e.entry_fee_paise, p_record ->> 'consentId', p_record ->> 'consentVersion', now(), nullif(p_record ->> 'ipHash', ''),
              nullif(p_record ->> 'club', ''), nullif(p_record ->> 'district', ''), nullif(p_record ->> 'partnerClub', ''), nullif(p_record ->> 'partnerDistrict', ''))
      returning id into v_id;
  exception when unique_violation then
    -- which unique rule? the reference (the endpoint retries with a new one), the key (a parallel twin won), or the duplicate rule
    if exists (select 1 from public.event_registrations x where x.idempotency_key = v_key) then
      select * into r from public.event_registrations where idempotency_key = v_key;
      if r.event_id = v_event and r.contact_phone = v_phone then return jsonb_build_object('outcome', 'replay', 'ref', r.ref); end if;
      return jsonb_build_object('outcome', 'conflict');
    end if;
    if exists (select 1 from public.event_registrations x where x.ref = p_record ->> 'ref') then return jsonb_build_object('outcome', 'ref_taken'); end if;
    return jsonb_build_object('outcome', 'already_registered');
  end;
  perform app.audit('public:registration', 'submit_registration', 'event_registrations', v_id::text,
    jsonb_build_object('event_id', e.id, 'players', case when v_p2 is null then 1 else 2 end, 'has_email', v_email is not null,
      'has_payment_reference', v_payref is not null, 'fee_paise', e.entry_fee_paise), 'registration from the site');
  -- the event's category and age group (public facts) for the owner alert; never a name or contact
  return jsonb_build_object('outcome', 'created', 'id', v_id, 'ref', p_record ->> 'ref', 'feePaise', e.entry_fee_paise, 'category', e.category, 'ageGroup', e.age_group);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- registration_submit_group: one person, 1 to 6 different events of ONE tournament, all or nothing. p_request, every key present:
--   {groupRef, idempotencyKey, playerName, club, district, phone, email, whatsappOk, paymentReference, consentId, consentVersion,
--    consentText, ipHash, items: [{eventId, ref, partnerName, partnerClub, partnerDistrict}]}
-- (club, district, email, paymentReference, ipHash and the partner fields may be null; ref is the PSR code of that one event.)
-- Answer {outcome: 'created' | 'replay', groupRef, items: [{eventId, reference, feePaise, category, ageGroup}], totalPaise} in the order
-- of the event ids; totalPaise is null when the fee of any event is not set. Or {outcome, eventId, reason?} with an outcome of
-- registration_submit for the first event that cannot be taken, or {outcome: 'conflict' | 'ref_taken'}. Nothing is stored then.
-- One tournament and different events are the caller's duty: a request that breaks them RAISES INVALID.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.registration_submit_group(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array['groupRef', 'idempotencyKey', 'playerName', 'club', 'district', 'phone', 'email', 'whatsappOk',
    'paymentReference', 'consentId', 'consentVersion', 'consentText', 'ipHash', 'items'];
  x jsonb;
  k text;
  e public.tournament_events%rowtype;
  v_key uuid;
  v_name text;
  v_partner text;
  v_phone text;
  v_payref text;
  v_group text;
  v_events uuid[] := '{}';
  v_event uuid;
  v_refs text[] := '{}';
  v_n integer;
  v_found jsonb;
  v_refusal jsonb;
  v_tournaments integer;
  v_id uuid;
  v_sha text;
  v_rows jsonb := '[]'::jsonb;
begin
  -- access check FIRST: the owner's switch (0017 competition_settings.registration_enabled, off by default)
  if not coalesce((select s.registration_enabled from public.competition_settings s where s.id = 1), false) then
    return jsonb_build_object('outcome', 'closed');
  end if;
  perform app.competition_keys(p_request, v_allowed, 'registration');
  v_key := app.competition_uuid(p_request -> 'idempotencyKey', 'idempotencyKey');
  if v_key is null then raise exception 'INVALID: the registration needs its key' using errcode = '22023'; end if;
  foreach k in array array['groupRef', 'playerName', 'phone', 'consentId', 'consentVersion', 'consentText'] loop
    if jsonb_typeof(p_request -> k) <> 'string' then raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023'; end if;
  end loop;
  foreach k in array array['club', 'district', 'email', 'paymentReference', 'ipHash'] loop
    if jsonb_typeof(p_request -> k) not in ('string', 'null') then raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023'; end if;
  end loop;
  if jsonb_typeof(p_request -> 'whatsappOk') <> 'boolean' then raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023'; end if;
  v_group := p_request ->> 'groupRef';
  if v_group !~ '^PSG-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{6}$' then raise exception 'INVALID: bad reference' using errcode = '22023'; end if;
  v_name := p_request ->> 'playerName';
  v_phone := p_request ->> 'phone';
  v_payref := nullif(p_request ->> 'paymentReference', '');
  if not app.registration_line_ok(v_name, 80) then raise exception 'INVALID: a player name is not acceptable' using errcode = '22023'; end if;
  if v_phone !~ '^[0-9]{8,15}$' then raise exception 'INVALID: bad phone' using errcode = '22023'; end if;
  if v_payref is not null and (v_payref !~ '^[A-Z0-9]{8,30}$' or length(regexp_replace(v_payref, '[^0-9]', '', 'g')) < 6 or app.registration_card_like(v_payref)) then
    raise exception 'INVALID: bad payment reference' using errcode = '22023';
  end if;
  if not app.registration_place_ok(nullif(p_request ->> 'club', ''), 120) or not app.registration_place_ok(nullif(p_request ->> 'district', ''), 60) then
    raise exception 'INVALID: a club or district is not acceptable' using errcode = '22023';
  end if;
  if length(p_request ->> 'consentText') not between 20 and 4000 then raise exception 'INVALID: bad consent text' using errcode = '22023'; end if;

  if jsonb_typeof(p_request -> 'items') <> 'array' or jsonb_array_length(p_request -> 'items') not between 1 and 6 then
    raise exception 'INVALID: a registration has 1 to 6 events' using errcode = '22023';
  end if;
  for x in select value from jsonb_array_elements(p_request -> 'items') loop
    perform app.competition_keys(x, array['eventId', 'ref', 'partnerName', 'partnerClub', 'partnerDistrict'], 'event');
    v_event := app.competition_uuid(x -> 'eventId', 'eventId');
    if v_event is null then raise exception 'INVALID: each event needs its id' using errcode = '22023'; end if;
    if v_event = any (v_events) then raise exception 'INVALID: an event is chosen twice' using errcode = '22023'; end if;
    v_events := v_events || v_event;
    if jsonb_typeof(x -> 'ref') <> 'string' or (x ->> 'ref') !~ '^PSR-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{6}$' or (x ->> 'ref') = any (v_refs) then
      raise exception 'INVALID: bad reference' using errcode = '22023';
    end if;
    v_refs := v_refs || (x ->> 'ref');
    foreach k in array array['partnerName', 'partnerClub', 'partnerDistrict'] loop
      if jsonb_typeof(x -> k) not in ('string', 'null') then raise exception 'INVALID: a registration field has the wrong type' using errcode = '22023'; end if;
    end loop;
    v_partner := nullif(x ->> 'partnerName', '');
    if v_partner is not null and not app.registration_line_ok(v_partner, 80) then raise exception 'INVALID: a player name is not acceptable' using errcode = '22023'; end if;
    if not app.registration_place_ok(nullif(x ->> 'partnerClub', ''), 120) or not app.registration_place_ok(nullif(x ->> 'partnerDistrict', ''), 60)
       or (v_partner is null and (nullif(x ->> 'partnerClub', '') is not null or nullif(x ->> 'partnerDistrict', '') is not null)) then
      raise exception 'INVALID: a club or district is not acceptable' using errcode = '22023';
    end if;
  end loop;
  v_n := cardinality(v_events);
  select count(distinct te.tournament_id) into v_tournaments from public.tournament_events te where te.id = any (v_events);
  if v_tournaments > 1 then raise exception 'INVALID: the events belong to different tournaments' using errcode = '22023'; end if;

  -- the events' row locks, always in id order, so two groups can never wait for each other
  select array_agg(u order by u) into v_events from unnest(v_events) u;
  foreach v_event in array v_events loop
    perform 1 from public.tournament_events te where te.id = v_event for update;
  end loop;

  -- a retry of the same request (also one that arrived while the first was being stored: it waited for the locks above)
  v_found := public.registration_lookup_group(v_key, v_events, v_phone);
  if v_found ->> 'outcome' = 'same' then return v_found || jsonb_build_object('outcome', 'replay'); end if;
  if v_found ->> 'outcome' <> 'none' then return jsonb_build_object('outcome', 'conflict'); end if;

  foreach v_event in array v_events loop
    select value into x from jsonb_array_elements(p_request -> 'items') where (value ->> 'eventId')::uuid = v_event;
    v_refusal := app.registration_refusal(v_event, v_name, nullif(x ->> 'partnerName', ''), v_phone);
    if v_refusal is not null then return v_refusal || jsonb_build_object('eventId', v_event); end if;
  end loop;

  -- one group code belongs to one request, even when two requests with the same code arrive together
  perform pg_advisory_xact_lock(hashtextextended('registration_group:' || v_group, 0));
  if exists (select 1 from public.event_registrations r where r.group_ref = v_group) then return jsonb_build_object('outcome', 'ref_taken'); end if;

  -- the notice text as shown, kept once per id and version (0002 evidence table); a different text under the same version is refused
  v_sha := encode(sha256(convert_to(p_request ->> 'consentText', 'UTF8')), 'hex');
  insert into public.notice_versions (id, version, sha256, "text")
    values (p_request ->> 'consentId', p_request ->> 'consentVersion', v_sha, p_request ->> 'consentText')
    on conflict (id, version) do nothing;
  if (select nv.sha256 from public.notice_versions nv where nv.id = p_request ->> 'consentId' and nv.version = p_request ->> 'consentVersion') <> v_sha then
    raise exception 'INVALID: the consent text does not match its version' using errcode = '22023';
  end if;

  begin
    foreach v_event in array v_events loop
      select value into x from jsonb_array_elements(p_request -> 'items') where (value ->> 'eventId')::uuid = v_event;
      select * into e from public.tournament_events te where te.id = v_event;
      v_partner := nullif(x ->> 'partnerName', '');
      -- the first event carries the request's own key, the others one made from it: the key column stays unique per row
      insert into public.event_registrations (ref, idempotency_key, event_id, player1_name, player2_name, contact_phone, contact_email, whatsapp_ok,
                                              payment_reference, fee_paise_at_submit, consent_id, consent_version, consent_at, ip_hash,
                                              club, district, partner_club, partner_district, group_ref)
        values (x ->> 'ref', case when v_event = v_events[1] then v_key else md5(v_key::text || ':' || v_event::text)::uuid end, e.id, v_name, v_partner,
                v_phone, nullif(p_request ->> 'email', ''), (p_request ->> 'whatsappOk')::boolean, v_payref, e.entry_fee_paise,
                p_request ->> 'consentId', p_request ->> 'consentVersion', now(), nullif(p_request ->> 'ipHash', ''),
                nullif(p_request ->> 'club', ''), nullif(p_request ->> 'district', ''), nullif(x ->> 'partnerClub', ''), nullif(x ->> 'partnerDistrict', ''), v_group)
        returning id into v_id;
      v_rows := v_rows || jsonb_build_object('id', v_id, 'event_id', e.id, 'players', case when v_partner is null then 1 else 2 end, 'fee_paise', e.entry_fee_paise);
    end loop;
  exception when unique_violation then
    -- every row of the group is undone; which unique rule was it? The key (the same key for other events), or a reference
    if exists (select 1 from public.event_registrations r where r.idempotency_key = v_key) then return jsonb_build_object('outcome', 'conflict'); end if;
    return jsonb_build_object('outcome', 'ref_taken');
  end;
  for x in select value from jsonb_array_elements(v_rows) loop
    perform app.audit('public:registration', 'submit_registration', 'event_registrations', x ->> 'id',
      (x - 'id') || jsonb_build_object('group_ref', v_group, 'group_events', v_n, 'has_email', nullif(p_request ->> 'email', '') is not null,
        'has_payment_reference', v_payref is not null), 'registration from the site');
  end loop;
  return public.registration_lookup_group(v_key, v_events, v_phone) || jsonb_build_object('outcome', 'created');
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- registration_lookup_group: was this key already used for exactly these events and this phone? {outcome: 'none'}, {outcome:
-- 'different'} or {outcome: 'same', groupRef, items, totalPaise} (shape as registration_submit_group; no name, no contact data).
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.registration_lookup_group(p_key uuid, p_events uuid[], p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.event_registrations%rowtype;
  v_items jsonb;
  v_total bigint;
begin
  if p_key is null then raise exception 'INVALID: the request needs its key' using errcode = '22023'; end if;
  select * into r from public.event_registrations where idempotency_key = p_key;
  if not found then return jsonb_build_object('outcome', 'none'); end if;
  if r.group_ref is null or r.contact_phone is distinct from p_phone
     or (select array_agg(g.event_id order by g.event_id) from public.event_registrations g where g.group_ref = r.group_ref)
        is distinct from (select array_agg(distinct u order by u) from unnest(p_events) u) then
    return jsonb_build_object('outcome', 'different');
  end if;
  select jsonb_agg(jsonb_build_object('eventId', g.event_id, 'reference', g.ref, 'feePaise', g.fee_paise_at_submit, 'category', e.category, 'ageGroup', e.age_group) order by g.event_id),
         case when bool_and(g.fee_paise_at_submit is not null) then sum(g.fee_paise_at_submit) end
    into v_items, v_total
    from public.event_registrations g join public.tournament_events e on e.id = g.event_id
   where g.group_ref = r.group_ref;
  return jsonb_build_object('outcome', 'same', 'groupRef', r.group_ref, 'items', v_items, 'totalPaise', v_total);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- app.platform_retention: the 0025 body; an anonymised registration also loses its clubs and districts (the group code stays with the
-- reference: neither says who the person was)
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.platform_retention(p_actor text, p_dry_run boolean, p_now timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rdays integer;
  v_sdays integer;
  v_keep_hash boolean;
  v_anon uuid[];
  v_del uuid[];
  v_pending uuid[];
  v_unsub uuid[];
  v_reg_anon integer := 0;
  v_reg_del integer := 0;
  v_reg_nodate integer := 0;
  v_sub_pending integer := 0;
  v_sub_unsub integer := 0;
  v_hashes integer := 0;
  v_outbox integer := 0;
begin
  -- access check FIRST: EXECUTE on this function is granted to nobody; the public wrapper is service_role only. Then the inputs.
  if p_actor is null or length(btrim(p_actor)) = 0 then
    raise exception 'INVALID: a retention run needs an actor name' using errcode = '22023';
  end if;
  if p_dry_run is null then raise exception 'INVALID: dry run must be true or false' using errcode = '22023'; end if;
  if p_now is null then raise exception 'INVALID: a retention run needs the time it runs at' using errcode = '22023'; end if;
  select rs.registration_keep_days, rs.subscriber_keep_days, rs.keep_unsubscribe_hash into v_rdays, v_sdays, v_keep_hash
    from public.retention_settings rs where rs.id = 1;

  select count(*) filter (where c.kind = 'registration' and c.action = 'no_event_date')
    into v_reg_nodate
    from app.platform_retention_candidates(p_now) c;

  if p_dry_run then
    select count(*) filter (where c.kind = 'registration' and c.action = 'anonymise'),
           count(*) filter (where c.kind = 'registration' and c.action = 'delete'),
           count(*) filter (where c.kind = 'subscriber' and c.action = 'delete'),
           count(*) filter (where c.kind = 'subscriber' and c.action = 'delete_unsubscribed')
      into v_reg_anon, v_reg_del, v_sub_pending, v_sub_unsub
      from app.platform_retention_candidates(p_now) c;
    if v_keep_hash then
      select count(distinct app.notify_email_hash(n.email)) into v_hashes
        from public.notify_subscribers n
        join app.platform_retention_candidates(p_now) c on c.kind = 'subscriber' and c.action = 'delete_unsubscribed' and c.id = n.id
       where not exists (select 1 from public.notify_unsubscribe_hashes h where h.email_sha256 = app.notify_email_hash(n.email));
    end if;
    select count(*) into v_outbox
      from public.notification_outbox o
      join app.platform_retention_candidates(p_now) c on c.kind = 'subscriber' and c.id = o.recipient_subscriber_id;
  else
    -- lock the due rows (and the outbox rows of due sign-ups, so the sender cannot start one meanwhile), then take ONE fresh list and
    -- use it for every statement below: the hash, the counts and the deletes always agree
    perform 1 from public.event_registrations r
      where r.id in (select c.id from app.platform_retention_candidates(p_now) c where c.kind = 'registration' and c.action in ('anonymise', 'delete'))
      for update;
    perform 1 from public.notify_subscribers n
      where n.id in (select c.id from app.platform_retention_candidates(p_now) c where c.kind = 'subscriber')
      for update;
    perform 1 from public.notification_outbox o
      where o.recipient_subscriber_id in (select c.id from app.platform_retention_candidates(p_now) c where c.kind = 'subscriber')
      for update;
    select coalesce(array_agg(c.id) filter (where c.kind = 'registration' and c.action = 'anonymise'), '{}'),
           coalesce(array_agg(c.id) filter (where c.kind = 'registration' and c.action = 'delete'), '{}'),
           coalesce(array_agg(c.id) filter (where c.kind = 'subscriber' and c.action = 'delete'), '{}'),
           coalesce(array_agg(c.id) filter (where c.kind = 'subscriber' and c.action = 'delete_unsubscribed'), '{}')
      into v_anon, v_del, v_pending, v_unsub
      from app.platform_retention_candidates(p_now) c;

    with a as (
      update public.event_registrations r
         set player1_name = 'Anonymised',
             player2_name = case when r.player2_name is null then null else 'Anonymised partner' end,
             contact_phone = null, contact_email = null, payment_reference = null, ip_hash = null, whatsapp_ok = false,
             club = null, district = null, partner_club = null, partner_district = null,
             rejected_reason = case when r.rejected_reason is null then null else 'Removed after the keep-for period' end,
             anonymised_at = p_now, revision = r.revision + 1
       where r.id = any (v_anon) and r.anonymised_at is null
      returning 1
    )
    select count(*) into v_reg_anon from a;

    with d as (delete from public.event_registrations r where r.id = any (v_del) returning 1)
    select count(*) into v_reg_del from d;

    if v_keep_hash then
      insert into public.notify_unsubscribe_hashes (email_sha256, kept_on)
        select distinct app.notify_email_hash(n.email), (p_now at time zone 'Asia/Kolkata')::date
          from public.notify_subscribers n
         where n.id = any (v_unsub)
        on conflict (email_sha256) do nothing;
      get diagnostics v_hashes = row_count;
    end if;

    select count(*) into v_outbox
      from public.notification_outbox o
     where o.recipient_subscriber_id = any (v_pending || v_unsub);

    with d as (delete from public.notify_subscribers n where n.id = any (v_pending) returning 1)
    select count(*) into v_sub_pending from d;
    with d as (delete from public.notify_subscribers n where n.id = any (v_unsub) returning 1)
    select count(*) into v_sub_unsub from d;

    if v_reg_anon + v_reg_del + v_sub_pending + v_sub_unsub + v_hashes > 0 then
      perform app.audit(p_actor, 'platform_retention_run', 'retention', null,
        jsonb_build_object('registrations_anonymised', v_reg_anon, 'registrations_deleted', v_reg_del,
          'subscribers_unconfirmed_deleted', v_sub_pending, 'subscribers_unsubscribed_deleted', v_sub_unsub,
          'unsubscribe_hashes_kept', v_hashes, 'outbox_rows_removed', v_outbox,
          'registration_keep_days', v_rdays, 'subscriber_keep_days', v_sdays),
        'D-028 retention schedule: owner keep-for periods');
    end if;
  end if;

  return jsonb_build_object('dry_run', p_dry_run,
    'registration_keep_days', v_rdays, 'subscriber_keep_days', v_sdays,
    'registrations_anonymised', v_reg_anon, 'registrations_deleted', v_reg_del, 'registrations_without_event_date', v_reg_nodate,
    'subscribers_unconfirmed_deleted', v_sub_pending, 'subscribers_unsubscribed_deleted', v_sub_unsub,
    'unsubscribe_hashes_kept', v_hashes, 'outbox_rows_removed', v_outbox);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- A payment the owner checked on a registration follows it to the entry (competition_entry_payments, 0037), in the same transaction as
-- admin_convert_registration (0020, unchanged): an amount = paid, 0 = waived, no fee and no check = no mark. A mark already there stays.
-- ------------------------------------------------------------------------------------------------------------------
create or replace function app.registration_payment_to_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text := case when new.payment_verified_amount_paise > 0 then 'paid' else 'waived' end;
begin
  insert into public.competition_entry_payments (entry_id, status, updated_by) values (new.entry_id, v_status, new.converted_by) on conflict (entry_id) do nothing;
  if found then
    perform app.audit(new.converted_by, 'set_entry_payment', 'event_entries', new.entry_id::text,
      jsonb_build_object('event_id', new.event_id, 'old_status', 'pending', 'new_status', v_status), 'payment checked on the registration');
  end if;
  return null;
end;
$$;
create trigger event_registrations_payment_to_entry after update of status on public.event_registrations
  for each row when (new.status = 'converted' and old.status is distinct from 'converted' and new.entry_id is not null and new.payment_verified_amount_paise is not null)
  execute function app.registration_payment_to_entry();

-- ------------------------------------------------------------------------------------------------------------------
-- Privileges: helpers for nobody; the endpoint functions for service_role only
-- ------------------------------------------------------------------------------------------------------------------
revoke all on function app.registration_payment_to_entry() from public, anon, authenticated, service_role;
revoke all on function app.registration_place_ok(text, integer) from public, anon, authenticated, service_role;
revoke all on function app.registration_refusal(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function app.platform_retention(text, boolean, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.registration_submit(jsonb) from public, anon, authenticated;
revoke all on function public.registration_submit_group(jsonb) from public, anon, authenticated;
revoke all on function public.registration_lookup_group(uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.registration_submit(jsonb) to service_role;
grant execute on function public.registration_submit_group(jsonb) to service_role;
grant execute on function public.registration_lookup_group(uuid, uuid[], text) to service_role;
