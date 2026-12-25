-- 0041_assertions.sql - self-check for migration 0041_site_content.sql (public.site_content, public.gallery_videos, the two api views,
-- admin_save_site_content, admin_save_gallery, admin_save_site_media). Run it after applying 0001..0041. It changes nothing: the
-- behaviour tests run in a sub-transaction that is rolled back, with FICTIONAL text, links and video ids. It raises an exception naming
-- the first broken rule and ends with one row `ok`.

create function pg_temp.expect_fail(p_sql text, p_label text) returns void language plpgsql as $f$
begin
  begin
    execute p_sql;
  exception when others then
    return;
  end;
  raise exception 'ASSERT FAIL: expected an error but the statement succeeded: %', p_label;
end
$f$;

-- ------------------------------------------------------------------------------------------------------------------
-- A. structure: RLS on, no policies, no rights for anon/authenticated, service_role reads only, explicit view columns, locked-down RPCs
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  t text;
  p text;
  f text;
begin
  foreach t in array array['site_content', 'gallery_videos'] loop
    if not (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = t) then
      raise exception 'ASSERT FAIL: row level security is OFF on public.%', t;
    end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t) then raise exception 'ASSERT FAIL: a policy exists on public.%', t; end if;
    foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('anon', 'public.' || t, p) or has_table_privilege('authenticated', 'public.' || t, p) then
        raise exception 'ASSERT FAIL: anon or authenticated holds % on public.%', p, t;
      end if;
    end loop;
    if not has_table_privilege('service_role', 'public.' || t, 'SELECT') then raise exception 'ASSERT FAIL: service_role cannot read public.%', t; end if;
    foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'] loop
      if has_table_privilege('service_role', 'public.' || t, p) then raise exception 'ASSERT FAIL: service_role holds % on public.% (writes go through the RPCs)', p, t; end if;
    end loop;
  end loop;
  -- seeded empty: one content row with every part NULL (the default wording), no gallery
  if (select count(*) from public.site_content) <> 1
     or exists (select 1 from public.site_content where id <> 1 or services is not null or pricing is not null or contact is not null or media is not null) then
    raise exception 'ASSERT FAIL: public.site_content must hold exactly one row with every part null';
  end if;
  if exists (select 1 from public.gallery_videos) then raise exception 'ASSERT FAIL: public.gallery_videos must start empty'; end if;
  -- the public views: readable by anon, exactly their explicit columns, in order
  if not has_table_privilege('anon', 'api.public_site_content', 'SELECT') then raise exception 'ASSERT FAIL: anon cannot read api.public_site_content'; end if;
  if not has_table_privilege('anon', 'api.public_gallery_videos', 'SELECT') then raise exception 'ASSERT FAIL: anon cannot read api.public_gallery_videos'; end if;
  if (select array_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'api' and table_name = 'public_site_content')
     is distinct from array['services', 'pricing', 'contact', 'media'] then
    raise exception 'ASSERT FAIL: api.public_site_content must have exactly services, pricing, contact, media';
  end if;
  if (select array_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'api' and table_name = 'public_gallery_videos')
     is distinct from array['video_id', 'title', 'label', 'tournament', 'year', 'is_short', 'featured', 'position'] then
    raise exception 'ASSERT FAIL: api.public_gallery_videos must have exactly video_id, title, label, tournament, year, is_short, featured, position';
  end if;
  foreach p in array array['INSERT', 'UPDATE', 'DELETE'] loop
    if has_table_privilege('anon', 'api.public_site_content', p) or has_table_privilege('anon', 'api.public_gallery_videos', p)
       or has_table_privilege('authenticated', 'api.public_site_content', p) or has_table_privilege('authenticated', 'api.public_gallery_videos', p) then
      raise exception 'ASSERT FAIL: anon or authenticated holds % on a website content view', p;
    end if;
  end loop;
  foreach f in array array['public.admin_save_site_content(text,jsonb,jsonb,jsonb,text)', 'public.admin_save_gallery(text,jsonb,text)', 'public.admin_save_site_media(text,jsonb,text)'] loop
    if not (select prosecdef from pg_proc where oid = f::regprocedure) then raise exception 'ASSERT FAIL: % is not SECURITY DEFINER', f; end if;
    if not exists (select 1 from pg_proc where oid = f::regprocedure and proconfig @> array['search_path=""']) then raise exception 'ASSERT FAIL: % does not pin search_path', f; end if;
    if has_function_privilege('anon', f, 'EXECUTE') or has_function_privilege('authenticated', f, 'EXECUTE') then raise exception 'ASSERT FAIL: anon or authenticated can run %', f; end if;
    if not has_function_privilege('service_role', f, 'EXECUTE') then raise exception 'ASSERT FAIL: service_role cannot run %', f; end if;
  end loop;
  foreach f in array array['app.site_text_ok(jsonb,integer)', 'app.site_paise_ok(jsonb)', 'app.site_link_ok(jsonb,text)'] loop
    if not exists (select 1 from pg_proc where oid = f::regprocedure and proconfig @> array['search_path=""']) then raise exception 'ASSERT FAIL: % does not pin search_path', f; end if;
    if has_function_privilege('anon', f, 'EXECUTE') or has_function_privilege('authenticated', f, 'EXECUTE') then raise exception 'ASSERT FAIL: anon or authenticated can run %', f; end if;
  end loop;
end
$$;

-- ------------------------------------------------------------------------------------------------------------------
-- B. behaviour (rolled back): owner only, every value checked, nothing stored on a refusal, audit without wording, dirty flag, the views
-- ------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_editor uuid := '22222222-2222-4222-8222-222222222222';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  svc jsonb := '[{"key":"tournament","title":"Fake coverage","summary":"Fake summary one.","receives":["Fake line one"]},
    {"key":"knockouts","title":"Fake knockouts","summary":"Fake summary two.","receives":["Fake line two","Fake line three"]},
    {"key":"highlights","title":"Fake highlights","summary":"Fake summary three.","receives":["Fake line four"]},
    {"key":"rallies","title":"Fake rally clips","summary":"Fake summary four.","receives":["Fake line five"]},
    {"key":"promotion","title":"Fake promotion","summary":"Fake summary five.","receives":["Fake line six"]}]';
  prc jsonb := '{"dayChargeMinPaise":100000,"dayChargeMaxPaise":150000,"dayChargeBasis":"fake basis words","travelNote":"Fake travel note",
    "foodNote":"Fake food note","estimateNote":"Fake estimate note."}';
  cnt jsonb := '{"youtubeUrl":"https://www.youtube.com/@FakeChannel","instagramUrl":"https://www.instagram.com/fake_profile/",
    "facebookUrl":"https://www.facebook.com/FakePage","whatsappCommunityUrl":"https://chat.whatsapp.com/FAKEinvite000000000000"}';
  vid jsonb := '{"videoId":"FAKEgal0001","title":"Fake Cup 2026 Final - a fictional video","label":"final","tournament":"Fake Cup","year":2026,"isShort":false,"featured":true}';
  pic jsonb := '{"heroImage":{"path":"0123456789abcdef0123456789abcdef.jpg","alt":"Fake players shaking hands"}}';
  j jsonb;
  n integer;
begin
  begin
    -- a real owner may already exist (the owner's own login, OT-51), and only one owner is allowed (profiles_single_owner): set it aside
    -- for this test only. The whole block ends in ps_rollback, so the real profile is never changed.
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner'), (v_editor, 'editor', 'Fake Editor');
    update public.site_state set dirty = false, dirty_since = null where id = 1;

    -- the owner check, for all three functions
    execute 'set local role service_role';
    perform pg_temp.expect_fail($q$select public.admin_save_site_content('fake-admin', null, null, null, 'r')$q$, 'a non-uuid actor');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, null, 'r')$q$, v_editor), 'an editor actor');
    perform pg_temp.expect_fail($q$select public.admin_save_site_content(null, null, null, null, 'r')$q$, 'a null actor');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, '[]'::jsonb, 'r')$q$, v_editor), 'an editor saving the gallery');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_media(%L, null, 'r')$q$, v_editor), 'an editor saving the photo');

    -- the services: never coerced
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, '')$q$, v_actor, svc), 'no reason');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, '{}'::jsonb, null, null, 'r')$q$, v_actor), 'services that are not a list');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, svc - 4), 'four services');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor,
      jsonb_set(jsonb_set(svc, '{0,key}', '"knockouts"'), '{1,key}', '"tournament"')), 'the services out of order');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,price}', '5')), 'an unknown service field');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, svc #- '{0,summary}'), 'a missing service field');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,title}', '"  Fake padded  "')), 'an untrimmed service name');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,title}', to_jsonb(repeat('t', 61)))), 'a 61-character service name');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,summary}', to_jsonb('Fake' || chr(10) || 'two lines'))), 'a line break in a summary');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,title}', '5')), 'a service name given as a number');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,receives}', '[]')), 'no lines of what you receive');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor,
      jsonb_set(svc, '{0,receives}', '["a","b","c","d","e","f","g"]')), 'seven lines of what you receive');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, %L::jsonb, null, null, 'r')$q$, v_actor, jsonb_set(svc, '{0,receives}', '[""]')), 'an empty line of what you receive');

    -- the charges: whole paise only, never text or a decimal; the notes are required
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{dayChargeMinPaise}', '"100000"')), 'a charge given as text');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{dayChargeMinPaise}', '1000.5')), 'a charge with a decimal');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{dayChargeMinPaise}', '0')), 'a zero charge');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{dayChargeMaxPaise}', '10000001')), 'a charge above the typo guard');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{dayChargeMaxPaise}', '99999')), 'the highest charge below the lowest');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{travelNote}', '""')), 'an empty travel note');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, prc - 'foodNote'), 'a missing food note');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, %L::jsonb, null, 'r')$q$, v_actor, jsonb_set(prc, '{travelPaise}', '500')), 'an unknown charges field (no travel amount exists)');

    -- the contact links: each in its plain form
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{youtubeUrl}', '"http://www.youtube.com/@FakeChannel"')), 'a YouTube link without https');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{youtubeUrl}', '"https://www.youtube.com/watch?v=FAKEgal0001"')), 'a video link instead of the channel');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{instagramUrl}', '"https://evil.test/fake_profile/"')), 'an Instagram link on another site');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{facebookUrl}', '"https://www.facebook.com/profile.php"')), 'a Facebook profile link without its id');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{whatsappCommunityUrl}', '"https://wa.me/910000000000"')), 'a wa.me link (it carries a phone number)');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, cnt - 'whatsappCommunityUrl'), 'a missing contact link');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_content(%L, null, null, %L::jsonb, 'r')$q$, v_actor, jsonb_set(cnt, '{twitterUrl}', '"https://x.test/fake"')), 'an unknown contact link');

    -- the gallery: never coerced
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, '')$q$, v_actor, jsonb_build_array(vid)), 'a gallery without a reason');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, '{}'::jsonb, 'r')$q$, v_actor), 'a gallery that is not a list');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor,
      (select jsonb_agg(jsonb_set(vid, '{videoId}', to_jsonb('FAKEgal' || lpad(i::text, 4, '0')))) from generate_series(1, 121) i)), 'more than 120 videos');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(vid, vid)), 'the same video twice');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{videoId}', '"https://youtu.be/FAKEgal0001"'))), 'a link instead of an id');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{views}', '5'))), 'an unknown gallery field');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(vid - 'featured')), 'a missing gallery field');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{title}', to_jsonb(repeat('t', 101))))), 'a 101-character title');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{label}', '"semi"'))), 'an unknown label');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{year}', '"2026"'))), 'a year given as text');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{year}', '2014'))), 'a year before 2015');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{isShort}', '"yes"'))), 'a toggle given as text');
    perform pg_temp.expect_fail(format($q$select public.admin_save_gallery(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_build_array(jsonb_set(vid, '{tournament}', '""'))), 'an empty tournament name');

    -- the photo: a stored picture name and a description, nothing else
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_media(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_set(pic, '{heroImage,path}', '"../secret.jpg"')), 'a path that is not a picture name');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_media(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_set(pic, '{heroImage,alt}', '""')), 'a photo without a description');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_media(%L, %L::jsonb, 'r')$q$, v_actor, jsonb_set(pic, '{heroImage,url}', '"https://evil.test/x.jpg"')), 'an unknown photo field');
    perform pg_temp.expect_fail(format($q$select public.admin_save_site_media(%L, '{"heroImage":null}'::jsonb, 'r')$q$, v_actor), 'a photo object without the photo');
    execute 'reset role';
    if exists (select 1 from public.audit_log where action in ('save_site_content', 'save_gallery', 'save_site_media')) then raise exception 'ASSERT FAIL: a refused call wrote an audit row'; end if;
    if exists (select 1 from public.site_content where services is not null or pricing is not null or contact is not null or media is not null) or exists (select 1 from public.gallery_videos) then
      raise exception 'ASSERT FAIL: a refused save stored something';
    end if;
    if (select dirty from public.site_state where id = 1) then raise exception 'ASSERT FAIL: a refused save marked the site dirty'; end if;

    -- the owner saves all three parts
    execute 'set local role service_role';
    j := public.admin_save_site_content(v_actor, svc, prc, cnt, 'website content');
    execute 'reset role';
    if (j -> 'fields') is distinct from '["services", "pricing", "contact"]'::jsonb then raise exception 'ASSERT FAIL: wrong save result: %', j; end if;
    if (select services from public.site_content where id = 1) is distinct from svc or (select pricing from public.site_content where id = 1) is distinct from prc then
      raise exception 'ASSERT FAIL: the services or the charges were not stored as given';
    end if;
    if not exists (select 1 from public.audit_log where action = 'save_site_content' and actor = v_actor and diff -> 'fields' = '["services", "pricing", "contact"]'::jsonb
                   and (diff ->> 'day_charge_max_paise')::int = 150000) then
      raise exception 'ASSERT FAIL: the content change was not audited with the changed part names and the charge';
    end if;
    if exists (select 1 from public.audit_log where action = 'save_site_content' and (diff::text like '%Fake summary%' or diff::text like '%FakeChannel%' or coalesce(reason, '') like '%Fake summary%')) then
      raise exception 'ASSERT FAIL: the audit row holds the wording or a link';
    end if;
    if not (select dirty from public.site_state where id = 1) then raise exception 'ASSERT FAIL: a content change did not mark the site dirty'; end if;

    -- the same values again: nothing changes and nothing is audited
    execute 'set local role service_role';
    j := public.admin_save_site_content(v_actor, svc, prc, cnt, 'website content');
    execute 'reset role';
    if (j -> 'fields') is distinct from '[]'::jsonb then raise exception 'ASSERT FAIL: an unchanged save reported changes: %', j; end if;
    select count(*) into n from public.audit_log where action = 'save_site_content';
    if n <> 1 then raise exception 'ASSERT FAIL: an unchanged save was audited (% rows)', n; end if;

    -- back to the default wording for the services only (NULL); the view shows null there and the rest as saved
    execute 'set local role service_role';
    j := public.admin_save_site_content(v_actor, null, prc, jsonb_set(cnt, '{whatsappCommunityUrl}', 'null'), 'reset services');
    execute 'reset role';
    if (j -> 'fields') is distinct from '["services", "contact"]'::jsonb then raise exception 'ASSERT FAIL: a reset reported %', j; end if;
    execute 'set local role anon';
    if (select services from api.public_site_content) is not null or (select pricing from api.public_site_content) is distinct from prc
       or (select contact ->> 'whatsappCommunityUrl' from api.public_site_content) is not null then
      raise exception 'ASSERT FAIL: api.public_site_content does not show the reset services, the charges and the hidden community link';
    end if;
    perform pg_temp.expect_fail($q$select * from public.site_content$q$, 'anon reading public.site_content');
    perform pg_temp.expect_fail($q$select public.admin_save_site_content('11111111-1111-4111-8111-111111111111', null, null, null, 'r')$q$, 'anon running admin_save_site_content');
    execute 'reset role';

    -- the gallery: two videos (titles kept exactly), then reordered, then cleared
    execute 'set local role service_role';
    j := public.admin_save_gallery(v_actor, jsonb_build_array(vid, jsonb_build_object('videoId', 'FAKEgal0002', 'title', 'Fake rally clip', 'label', 'rally',
      'tournament', null, 'year', null, 'isShort', true, 'featured', false)), 'gallery');
    execute 'reset role';
    if (j -> 'fields') is distinct from '["videos"]'::jsonb or (j ->> 'count')::int <> 2 then raise exception 'ASSERT FAIL: wrong gallery result: %', j; end if;
    if (select array_agg(video_id order by position) from public.gallery_videos) is distinct from array['FAKEgal0001', 'FAKEgal0002'] then
      raise exception 'ASSERT FAIL: the gallery was not stored in the order given';
    end if;
    if not exists (select 1 from public.audit_log where action = 'save_gallery' and actor = v_actor and (diff ->> 'new_count')::int = 2 and (diff ->> 'featured_count')::int = 1 and (diff ->> 'shorts_count')::int = 1) then
      raise exception 'ASSERT FAIL: the gallery change was not audited with its counts';
    end if;
    if exists (select 1 from public.audit_log where action = 'save_gallery' and (diff::text like '%fictional video%' or coalesce(reason, '') like '%fictional video%')) then
      raise exception 'ASSERT FAIL: the audit row holds a gallery title';
    end if;
    execute 'set local role service_role';
    j := public.admin_save_gallery(v_actor, jsonb_build_array(vid, jsonb_build_object('videoId', 'FAKEgal0002', 'title', 'Fake rally clip', 'label', 'rally',
      'tournament', null, 'year', null, 'isShort', true, 'featured', false)), 'gallery');
    execute 'reset role';
    if (j -> 'fields') is distinct from '[]'::jsonb then raise exception 'ASSERT FAIL: an unchanged gallery save reported changes: %', j; end if;
    execute 'set local role service_role';
    j := public.admin_save_gallery(v_actor, jsonb_build_array(jsonb_build_object('videoId', 'FAKEgal0002', 'title', 'Fake rally clip', 'label', 'rally',
      'tournament', null, 'year', null, 'isShort', true, 'featured', false), vid), 'reorder');
    execute 'reset role';
    execute 'set local role anon';
    if (select array_agg(video_id order by position) from api.public_gallery_videos) is distinct from array['FAKEgal0002', 'FAKEgal0001'] then
      raise exception 'ASSERT FAIL: api.public_gallery_videos is not in the owner''s order';
    end if;
    if (select title from api.public_gallery_videos where video_id = 'FAKEgal0001') is distinct from 'Fake Cup 2026 Final - a fictional video' then
      raise exception 'ASSERT FAIL: api.public_gallery_videos does not show the title exactly';
    end if;
    perform pg_temp.expect_fail($q$select * from public.gallery_videos$q$, 'anon reading public.gallery_videos');
    perform pg_temp.expect_fail($q$select public.admin_save_gallery('11111111-1111-4111-8111-111111111111', '[]'::jsonb, 'r')$q$, 'anon running admin_save_gallery');
    execute 'reset role';
    execute 'set local role service_role';
    j := public.admin_save_gallery(v_actor, '[]'::jsonb, 'clear');
    execute 'reset role';
    if exists (select 1 from public.gallery_videos) then raise exception 'ASSERT FAIL: clearing left a gallery video'; end if;

    -- the photo: set, the same again (nothing changes), then taken off
    execute 'set local role service_role';
    j := public.admin_save_site_media(v_actor, pic, 'photo');
    execute 'reset role';
    if (j -> 'fields') is distinct from '["media"]'::jsonb or (select media from public.site_content where id = 1) is distinct from pic then
      raise exception 'ASSERT FAIL: the photo was not stored: %', j;
    end if;
    if exists (select 1 from public.audit_log where action = 'save_site_media' and (diff::text like '%shaking hands%' or coalesce(reason, '') like '%shaking hands%')) then
      raise exception 'ASSERT FAIL: the audit row holds the photo description';
    end if;
    execute 'set local role service_role';
    j := public.admin_save_site_media(v_actor, pic, 'photo');
    execute 'reset role';
    if (j -> 'fields') is distinct from '[]'::jsonb then raise exception 'ASSERT FAIL: an unchanged photo save reported changes: %', j; end if;
    execute 'set local role service_role';
    j := public.admin_save_site_media(v_actor, null, 'photo off');
    execute 'reset role';
    if (select media from public.site_content where id = 1) is not null then raise exception 'ASSERT FAIL: taking the photo off left it stored'; end if;
    select count(*) into n from public.audit_log where action = 'save_site_media';
    if n <> 2 then raise exception 'ASSERT FAIL: expected two photo audit rows, found %', n; end if;

    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0041_site_content assertions passed' as result;
