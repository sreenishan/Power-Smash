-- 0040_assertions.sql - self-check for migration 0040_listing_fee_per_category.sql (D-171). Run it after applying 0001..0040.
-- It changes nothing: the behaviour test runs in a sub-transaction that is rolled back, with FICTIONAL data. Ends with one row `ok`.
do $$
declare
  v_owner uuid := '11111111-1111-4111-8111-111111111111';
  v_actor text := '11111111-1111-4111-8111-111111111111';
  rec jsonb := jsonb_build_object('slug', 'fake-category-fee-cup-2026', 'name', 'Fake Category Fee Cup', 'seriesKey', 'fake category fee cup', 'editionYear', 2026,
    'region', 'tamil_nadu', 'city', 'Fake Town', 'district', null, 'venue', 'Fake Hall', 'startDate', '2026-12-27', 'endDate', null);
  fees text := 'Open men''s singles: ₹500 per player' || chr(10) || 'Open doubles: ₹1,200 per pair' || chr(10) || 'U13 boys singles: Free';
  t uuid;
  failed boolean;
begin
  if (select count(*) from pg_constraint where conrelid = 'public.tournament_listing_details'::regclass and conname in ('tld_categories_len', 'tld_entry_fee_len') and convalidated) <> 2 then
    raise exception 'ASSERT FAIL: a length check is missing';
  end if;
  begin
    update public.profiles set role = 'editor' where role = 'owner';
    insert into public.profiles (id, role, display_name) values (v_owner, 'owner', 'Fake Owner');
    execute 'set local role service_role';
    t := (public.admin_create_tournament(v_actor, rec, 'fake 0040 check') ->> 'id')::uuid;
    perform public.admin_set_tournament_listing_details(v_actor, t, jsonb_build_object('entryFee', fees, 'categories', repeat('x', 600)), 'fake 0040 check');
    if (select entry_fee from public.tournament_listing_details where tournament_id = t) is distinct from fees then
      raise exception 'ASSERT FAIL: the fee lines were not stored as given';
    end if;
    failed := false;
    begin
      perform public.admin_set_tournament_listing_details(v_actor, t, jsonb_build_object('entryFee', repeat('x', 801)), 'fake 0040 check');
    exception when check_violation then failed := true;
    end;
    if not failed then raise exception 'ASSERT FAIL: an over-long fee text was stored'; end if;
    failed := false;
    begin
      perform public.admin_set_tournament_listing_details(v_actor, t, jsonb_build_object('categories', repeat('x', 601)), 'fake 0040 check');
    exception when check_violation then failed := true;
    end;
    if not failed then raise exception 'ASSERT FAIL: an over-long category text was stored'; end if;
    execute 'reset role';
    raise exception 'ps_rollback';
  exception when others then
    if sqlerrm <> 'ps_rollback' then raise; end if;
  end;
end
$$;

select 'ok: 0040_listing_fee_per_category assertions passed' as result;
