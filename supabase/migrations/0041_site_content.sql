-- 0041_site_content.sql: the website content the owner edits from the admin "Website" area (D-173, 2026-12-25).
--
-- Until now the coverage services, the coverage charges, the video gallery and the public contact links lived in
-- src/content/site-content.ts, so changing a word meant editing code; the owner works from a phone. This adds:
--   public.site_content             ONE row (id = 1): the services, the charges, the contact links and the Home page photo as the owner
--                                   saved them. Each column NULL = the website's default wording for that part (the code file). Seeded
--                                   with nulls, so nothing changes on the site until the owner saves something.
--   public.gallery_videos           the owner's video gallery: the YouTube video id, the title as YouTube shows it (D-016), a label, the
--                                   tournament and year, a vertical Short or not, shown on the Home page or not, the owner's order.
--   api.public_site_content         the four parts, for the build (publishable key), explicit columns.
--   api.public_gallery_videos       the gallery, for the build, explicit columns.
--   public.admin_save_site_content  the write path for the services, the charges and the contact links: owner only (app.require_owner),
--                                   every value checked (unknown keys refused, types checked, never coerced), audited with the NAMES of
--                                   the changed parts (never the wording), marks the site dirty. NULL for a part = back to the default.
--   public.admin_save_gallery       the write path for the gallery, the same way (the audit holds counts, never a title).
--   public.admin_save_site_media    the write path for the Home page photo: a picture name in the public poster bucket (0030) and its
--                                   description. The admin copies the upload to that bucket first; nothing here touches storage.
--   app.site_text_ok, app.site_paise_ok, app.site_link_ok   the shared value checks (internal; the API roles cannot call them).
--
-- What is stored is only what the pages show: the owner's own wording, public links, YouTube video ids and titles, whole paise (D-020;
-- travel and food are notes, never amounts). No personal data. The same rules live in src/lib/site-content/rules.ts, and the link
-- patterns below are the exact text of CONTACT_LINK_SOURCES there (tests/supabase/site-content-migration.test.ts keeps them in step).
-- House rules (0001-0040): RLS on with NO policies, everything revoked, then explicit grants; writes only through the SECURITY DEFINER
-- functions. Apply after 0040, then run supabase/checks/0041_assertions.sql. The website reads these tables only when the build variable
-- PS_CONTENT_SOURCE is exactly "supabase" (src/lib/site-content/source.ts); until then saving in the admin changes nothing public.

create table public.site_content (
  id          smallint primary key default 1 check (id = 1),
  services    jsonb check (services is null or jsonb_typeof(services) = 'array'),
  pricing     jsonb check (pricing is null or jsonb_typeof(pricing) = 'object'),
  contact     jsonb check (contact is null or jsonb_typeof(contact) = 'object'),
  media       jsonb check (media is null or jsonb_typeof(media) = 'object'),
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);
comment on table public.site_content is 'Website content from the admin (D-173): one row; each part NULL = the default wording in src/content/site-content.ts. Public through api.public_site_content.';
insert into public.site_content (id, services, pricing, contact, media, updated_by) values (1, null, null, null, null, 'migration 0041');

create table public.gallery_videos (
  video_id    text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title       text not null check (title = btrim(title) and length(title) between 1 and 100 and title !~ '[[:cntrl:]]'),
  label       text not null check (label in ('final', 'semifinal', 'quarterfinal', 'highlights', 'rally', 'match', 'other')),
  tournament  text check (tournament is null or (tournament = btrim(tournament) and length(tournament) between 1 and 100 and tournament !~ '[[:cntrl:]]')),
  year        smallint check (year is null or year between 2015 and 2100),
  is_short    boolean not null default false,
  featured    boolean not null default false,
  position    smallint not null unique check (position between 0 and 119),
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);
comment on table public.gallery_videos is 'The video gallery the owner keeps in the admin (D-173): the title exactly as on YouTube (D-016), at most 120 rows. Public through api.public_gallery_videos.';

alter table public.site_content enable row level security;
alter table public.gallery_videos enable row level security;
-- Deliberately NO policies: only the service role reads them, and writes go through the admin_save_* functions below.
revoke all on table public.site_content from public, anon, authenticated, service_role;
revoke all on table public.gallery_videos from public, anon, authenticated, service_role;
grant select on public.site_content to service_role;
grant select on public.gallery_videos to service_role;

-- The build reads these with explicit columns (no select *).
create view api.public_site_content with (security_barrier = true) as
  select s.services, s.pricing, s.contact, s.media
  from public.site_content s
  where s.id = 1;
grant select on api.public_site_content to anon, authenticated;

create view api.public_gallery_videos with (security_barrier = true) as
  select g.video_id, g.title, g.label, g.tournament, g.year, g.is_short, g.featured, g.position
  from public.gallery_videos g;
grant select on api.public_gallery_videos to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------
-- the shared value checks (false, never null, for a missing value or one of the wrong JSON type)
-- ------------------------------------------------------------------------------------------------------------------
-- An owner-typed text: a JSON string with no spaces at either end, 1 to p_max characters, no control characters (line breaks included).
create or replace function app.site_text_ok(p_value jsonb, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null or jsonb_typeof(p_value) <> 'string' then false
    else (p_value #>> '{}') = btrim(p_value #>> '{}') and length(p_value #>> '{}') between 1 and p_max and (p_value #>> '{}') !~ '[[:cntrl:]]'
  end
$$;

-- Whole paise: a JSON integer from 1 to 10000000 (the typo guard SITE_CONTENT_LIMITS.dayChargeMaxPaise), never a decimal or a text.
create or replace function app.site_paise_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null or jsonb_typeof(p_value) <> 'number' then false
    when (p_value #>> '{}') !~ '^[0-9]{1,8}$' then false
    else (p_value #>> '{}')::integer between 1 and 10000000
  end
$$;

-- A public link in its one plain form: a JSON string of at most 300 characters matching the pattern.
create or replace function app.site_link_ok(p_value jsonb, p_pattern text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null or jsonb_typeof(p_value) <> 'string' then false
    else length(p_value #>> '{}') <= 300 and (p_value #>> '{}') ~ p_pattern
  end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_save_site_content: the services, the charges and the contact links (the admin sends all three; NULL = the default wording)
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_save_site_content(p_actor text, p_services jsonb, p_pricing jsonb, p_contact jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys constant text[] := array['tournament', 'knockouts', 'highlights', 'rallies', 'promotion'];
  v_old public.site_content%rowtype;
  v_fields text[] := '{}';
  v_service jsonb;
  v_line jsonb;
  v_key text;
  v_i integer;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: a website content change needs a reason' using errcode = '22023'; end if;

  -- the services: exactly the five services in their fixed order, each with exactly key, title, summary, receives
  if p_services is not null then
    if jsonb_typeof(p_services) <> 'array' then raise exception 'INVALID: the services must be a list' using errcode = '22023'; end if;
    if jsonb_array_length(p_services) <> 5 then raise exception 'INVALID: the services must be the five services' using errcode = '22023'; end if;
    for v_i in 0 .. 4 loop
      v_service := p_services -> v_i;
      if jsonb_typeof(v_service) <> 'object' then raise exception 'INVALID: each service must be an object' using errcode = '22023'; end if;
      for v_key in select jsonb_object_keys(v_service) loop
        if v_key not in ('key', 'title', 'summary', 'receives') then raise exception 'INVALID: unknown service field %', v_key using errcode = '22023'; end if;
      end loop;
      if not (v_service ?& array['key', 'title', 'summary', 'receives']) then raise exception 'INVALID: a service field is missing' using errcode = '22023'; end if;
      if (v_service -> 'key') is distinct from to_jsonb(v_keys[v_i + 1]) then
        raise exception 'INVALID: the services must be the five services in their fixed order' using errcode = '22023';
      end if;
      if not app.site_text_ok(v_service -> 'title', 60) then
        raise exception 'INVALID: a service name must be 1 to 60 characters on one line' using errcode = '22023';
      end if;
      if not app.site_text_ok(v_service -> 'summary', 400) then
        raise exception 'INVALID: a service summary must be 1 to 400 characters with no line breaks' using errcode = '22023';
      end if;
      if jsonb_typeof(v_service -> 'receives') <> 'array' then raise exception 'INVALID: what a service gives must be a list' using errcode = '22023'; end if;
      if jsonb_array_length(v_service -> 'receives') not between 1 and 6 then
        raise exception 'INVALID: a service needs 1 to 6 lines of what you receive' using errcode = '22023';
      end if;
      for v_line in select x from jsonb_array_elements(v_service -> 'receives') x loop
        if not app.site_text_ok(v_line, 120) then
          raise exception 'INVALID: a line of what you receive must be 1 to 120 characters on one line' using errcode = '22023';
        end if;
      end loop;
    end loop;
  end if;

  -- the charges: whole paise, the lowest not above the highest, and the four required notes (travel and food are notes, never amounts)
  if p_pricing is not null then
    if jsonb_typeof(p_pricing) <> 'object' then raise exception 'INVALID: the charges must be an object' using errcode = '22023'; end if;
    for v_key in select jsonb_object_keys(p_pricing) loop
      if v_key not in ('dayChargeMinPaise', 'dayChargeMaxPaise', 'dayChargeBasis', 'travelNote', 'foodNote', 'estimateNote') then
        raise exception 'INVALID: unknown charges field %', v_key using errcode = '22023';
      end if;
    end loop;
    if not (p_pricing ?& array['dayChargeMinPaise', 'dayChargeMaxPaise', 'dayChargeBasis', 'travelNote', 'foodNote', 'estimateNote']) then
      raise exception 'INVALID: a charges field is missing' using errcode = '22023';
    end if;
    if not (app.site_paise_ok(p_pricing -> 'dayChargeMinPaise') and app.site_paise_ok(p_pricing -> 'dayChargeMaxPaise')) then
      raise exception 'INVALID: the one-day charge must be whole paise from 1 to 10000000' using errcode = '22023';
    end if;
    if (p_pricing ->> 'dayChargeMinPaise')::integer > (p_pricing ->> 'dayChargeMaxPaise')::integer then
      raise exception 'INVALID: the lowest one-day charge is more than the highest' using errcode = '22023';
    end if;
    if not (app.site_text_ok(p_pricing -> 'dayChargeBasis', 300) and app.site_text_ok(p_pricing -> 'travelNote', 300)
            and app.site_text_ok(p_pricing -> 'foodNote', 300) and app.site_text_ok(p_pricing -> 'estimateNote', 300)) then
      raise exception 'INVALID: each line about the charges must be 1 to 300 characters with no line breaks' using errcode = '22023';
    end if;
  end if;

  -- the contact links, each in its one plain form (src/lib/site-content/rules.ts CONTACT_LINK_SOURCES); the community link may be null
  if p_contact is not null then
    if jsonb_typeof(p_contact) <> 'object' then raise exception 'INVALID: the contact links must be an object' using errcode = '22023'; end if;
    for v_key in select jsonb_object_keys(p_contact) loop
      if v_key not in ('youtubeUrl', 'instagramUrl', 'facebookUrl', 'whatsappCommunityUrl') then
        raise exception 'INVALID: unknown contact link %', v_key using errcode = '22023';
      end if;
    end loop;
    if not (p_contact ?& array['youtubeUrl', 'instagramUrl', 'facebookUrl', 'whatsappCommunityUrl']) then
      raise exception 'INVALID: a contact link is missing' using errcode = '22023';
    end if;
    if not app.site_link_ok(p_contact -> 'youtubeUrl', '^https://www\.youtube\.com/(@[A-Za-z0-9._-]{1,100}|channel/[A-Za-z0-9_-]{1,100})$') then
      raise exception 'INVALID: the YouTube link must be a channel address' using errcode = '22023';
    end if;
    if not app.site_link_ok(p_contact -> 'instagramUrl', '^https://www\.instagram\.com/[A-Za-z0-9._]{1,30}/$') then
      raise exception 'INVALID: the Instagram link must be a profile address' using errcode = '22023';
    end if;
    if not app.site_link_ok(p_contact -> 'facebookUrl', '^https://www\.facebook\.com/(profile\.php\?id=[0-9]{5,20}|(?!profile\.php(/|$))[A-Za-z0-9._%-]{1,100}(/[A-Za-z0-9._%-]{1,100}){0,2})$') then
      raise exception 'INVALID: the Facebook link must be a page address' using errcode = '22023';
    end if;
    if jsonb_typeof(p_contact -> 'whatsappCommunityUrl') <> 'null'
       and not app.site_link_ok(p_contact -> 'whatsappCommunityUrl', '^https://(chat\.whatsapp\.com/[A-Za-z0-9]{10,40}|whatsapp\.com/channel/[A-Za-z0-9]{16,40})$') then
      raise exception 'INVALID: the WhatsApp link must be a community invite or channel address, or null' using errcode = '22023';
    end if;
  end if;

  select * into v_old from public.site_content where id = 1 for update;
  if not found then raise exception 'NOT_FOUND: the website content row is missing' using errcode = 'P0002'; end if;
  if v_old.services is distinct from p_services then v_fields := array_append(v_fields, 'services'); end if;
  if v_old.pricing is distinct from p_pricing then v_fields := array_append(v_fields, 'pricing'); end if;
  if v_old.contact is distinct from p_contact then v_fields := array_append(v_fields, 'contact'); end if;
  if cardinality(v_fields) = 0 then
    return jsonb_build_object('fields', '[]'::jsonb);
  end if;

  update public.site_content set services = p_services, pricing = p_pricing, contact = p_contact, updated_at = now(), updated_by = p_actor where id = 1;
  -- the audit holds the NAMES of the changed parts, which parts are now the owner's own (not the default), and the charge in paise;
  -- never the wording and never the links
  perform app.audit(p_actor, 'save_site_content', 'site_content', '1',
    jsonb_build_object('fields', to_jsonb(v_fields),
      'saved', to_jsonb(array_remove(array[case when p_services is not null then 'services' end, case when p_pricing is not null then 'pricing' end,
        case when p_contact is not null then 'contact' end], null)),
      'day_charge_min_paise', p_pricing -> 'dayChargeMinPaise', 'day_charge_max_paise', p_pricing -> 'dayChargeMaxPaise'), p_reason);
  perform app.mark_dirty('website content', false);
  return jsonb_build_object('fields', to_jsonb(v_fields));
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_save_gallery: the owner saves the whole gallery at once, in the order given
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_save_gallery(p_actor text, p_videos jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb := '[]'::jsonb;
  v_e jsonb;
  v_key text;
  v_id text;
  v_label text;
  v_tournament text;
  v_year integer;
  v_seen text[] := '{}';
  v_i integer := 0;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: a gallery change needs a reason' using errcode = '22023'; end if;
  if p_videos is null or jsonb_typeof(p_videos) <> 'array' then raise exception 'INVALID: the gallery must be a list' using errcode = '22023'; end if;
  if jsonb_array_length(p_videos) > 120 then raise exception 'INVALID: at most 120 gallery videos' using errcode = '22023'; end if;

  -- every video: exactly these seven fields, with these types; never coerced
  for v_e in select e from jsonb_array_elements(p_videos) e loop
    if jsonb_typeof(v_e) <> 'object' then raise exception 'INVALID: each gallery video must be an object' using errcode = '22023'; end if;
    for v_key in select jsonb_object_keys(v_e) loop
      if v_key not in ('videoId', 'title', 'label', 'tournament', 'year', 'isShort', 'featured') then
        raise exception 'INVALID: unknown gallery field %', v_key using errcode = '22023';
      end if;
    end loop;
    if not (v_e ?& array['videoId', 'title', 'label', 'tournament', 'year', 'isShort', 'featured']) then
      raise exception 'INVALID: a gallery field is missing' using errcode = '22023';
    end if;
    if jsonb_typeof(v_e -> 'videoId') <> 'string' or jsonb_typeof(v_e -> 'label') <> 'string' or jsonb_typeof(v_e -> 'tournament') not in ('string', 'null')
       or jsonb_typeof(v_e -> 'year') not in ('number', 'null') or jsonb_typeof(v_e -> 'isShort') <> 'boolean' or jsonb_typeof(v_e -> 'featured') <> 'boolean' then
      raise exception 'INVALID: a gallery field has the wrong type' using errcode = '22023';
    end if;
    v_id := v_e ->> 'videoId';
    if v_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'INVALID: a gallery video needs an 11-character YouTube video id' using errcode = '22023'; end if;
    if v_id = any (v_seen) then raise exception 'INVALID: a gallery video is listed twice' using errcode = '22023'; end if;
    v_seen := array_append(v_seen, v_id);
    if not app.site_text_ok(v_e -> 'title', 100) then
      raise exception 'INVALID: a gallery title must be 1 to 100 characters on one line' using errcode = '22023';
    end if;
    v_label := v_e ->> 'label';
    if v_label not in ('final', 'semifinal', 'quarterfinal', 'highlights', 'rally', 'match', 'other') then
      raise exception 'INVALID: unknown gallery label' using errcode = '22023';
    end if;
    v_tournament := null;
    if jsonb_typeof(v_e -> 'tournament') = 'string' then
      if not app.site_text_ok(v_e -> 'tournament', 100) then
        raise exception 'INVALID: a tournament name must be 1 to 100 characters on one line' using errcode = '22023';
      end if;
      v_tournament := v_e ->> 'tournament';
    end if;
    v_year := null;
    if jsonb_typeof(v_e -> 'year') = 'number' then
      if (v_e ->> 'year') !~ '^[0-9]{4}$' then raise exception 'INVALID: a year must be four digits' using errcode = '22023'; end if;
      v_year := (v_e ->> 'year')::integer;
      if v_year not between 2015 and 2100 then raise exception 'INVALID: a year must be from 2015 to 2100' using errcode = '22023'; end if;
    end if;
    v_new := v_new || jsonb_build_array(jsonb_build_object('videoId', v_id, 'title', v_e ->> 'title', 'label', v_label, 'tournament', v_tournament,
      'year', v_year, 'isShort', (v_e ->> 'isShort')::boolean, 'featured', (v_e ->> 'featured')::boolean));
  end loop;

  -- one gallery save at a time: the content row is the lock
  perform 1 from public.site_content where id = 1 for update;
  select coalesce(jsonb_agg(jsonb_build_object('videoId', video_id, 'title', title, 'label', label, 'tournament', tournament, 'year', year,
      'isShort', is_short, 'featured', featured) order by position), '[]'::jsonb)
    into v_old from public.gallery_videos;
  if v_old is not distinct from v_new then
    return jsonb_build_object('count', jsonb_array_length(v_new), 'fields', '[]'::jsonb);
  end if;

  -- the gallery is the owner's own display list (no history to keep): replace it whole, in the order given
  delete from public.gallery_videos;
  for v_e in select e from jsonb_array_elements(v_new) e loop
    insert into public.gallery_videos (video_id, title, label, tournament, year, is_short, featured, position, updated_at, updated_by)
      values (v_e ->> 'videoId', v_e ->> 'title', v_e ->> 'label', v_e ->> 'tournament', (v_e ->> 'year')::smallint, (v_e ->> 'isShort')::boolean,
        (v_e ->> 'featured')::boolean, v_i, now(), p_actor);
    v_i := v_i + 1;
  end loop;

  -- the audit holds counts only; never a title
  perform app.audit(p_actor, 'save_gallery', 'gallery_videos', null,
    jsonb_build_object('fields', '["videos"]'::jsonb, 'old_count', jsonb_array_length(v_old), 'new_count', jsonb_array_length(v_new),
      'featured_count', (select count(*) from jsonb_array_elements(v_new) e where (e ->> 'featured')::boolean),
      'shorts_count', (select count(*) from jsonb_array_elements(v_new) e where (e ->> 'isShort')::boolean)), p_reason);
  perform app.mark_dirty('video gallery', false);
  return jsonb_build_object('count', jsonb_array_length(v_new), 'fields', '["videos"]'::jsonb);
end;
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- admin_save_site_media: the Home page photo (NULL = no photo)
-- ------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_save_site_media(p_actor text, p_media jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_img jsonb;
  v_key text;
begin
  perform app.require_owner(p_actor);
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'INVALID: a photo change needs a reason' using errcode = '22023'; end if;
  -- exactly {"heroImage": {"path": "<32 hex>.jpg", "alt": "..."}}: a picture the admin copied to the public poster bucket (0030)
  if p_media is not null then
    if jsonb_typeof(p_media) <> 'object' then raise exception 'INVALID: the photo must be an object' using errcode = '22023'; end if;
    for v_key in select jsonb_object_keys(p_media) loop
      if v_key <> 'heroImage' then raise exception 'INVALID: unknown photo field %', v_key using errcode = '22023'; end if;
    end loop;
    v_img := p_media -> 'heroImage';
    if v_img is null or jsonb_typeof(v_img) <> 'object' then raise exception 'INVALID: the Home page photo is missing' using errcode = '22023'; end if;
    for v_key in select jsonb_object_keys(v_img) loop
      if v_key not in ('path', 'alt') then raise exception 'INVALID: unknown photo field %', v_key using errcode = '22023'; end if;
    end loop;
    if jsonb_typeof(v_img -> 'path') is distinct from 'string' or (v_img ->> 'path') !~ '^[0-9a-f]{32}\.jpg$' then
      raise exception 'INVALID: the photo must be a stored picture name' using errcode = '22023';
    end if;
    if not app.site_text_ok(v_img -> 'alt', 150) then
      raise exception 'INVALID: the photo description must be 1 to 150 characters on one line' using errcode = '22023';
    end if;
  end if;

  select media into v_old from public.site_content where id = 1 for update;
  if not found then raise exception 'NOT_FOUND: the website content row is missing' using errcode = 'P0002'; end if;
  if v_old is not distinct from p_media then
    return jsonb_build_object('fields', '[]'::jsonb);
  end if;
  update public.site_content set media = p_media, updated_at = now(), updated_by = p_actor where id = 1;
  -- the audit holds the picture names (public file names), never the description
  perform app.audit(p_actor, 'save_site_media', 'site_content', '1',
    jsonb_build_object('fields', '["media"]'::jsonb, 'old_path', v_old #>> '{heroImage,path}', 'new_path', p_media #>> '{heroImage,path}'), p_reason);
  perform app.mark_dirty('website photo', false);
  return jsonb_build_object('fields', '["media"]'::jsonb);
end;
$$;

revoke all on function app.site_text_ok(jsonb, integer) from public, anon, authenticated;
revoke all on function app.site_paise_ok(jsonb) from public, anon, authenticated;
revoke all on function app.site_link_ok(jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_save_site_content(text, jsonb, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_save_site_content(text, jsonb, jsonb, jsonb, text) to service_role;
revoke all on function public.admin_save_gallery(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_save_gallery(text, jsonb, text) to service_role;
revoke all on function public.admin_save_site_media(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_save_site_media(text, jsonb, text) to service_role;
