do $$
begin
  if (
    select settings from public.data_pages__publish_settings
    where data_page_id = 'd2500001-0000-4000-8000-000000000001'
  ) is distinct from '{
    "version": 1,
    "slices": {
      "a1b2c3d4-e5f6-4711-8abc-def012345678": {
        "mode": "custom", "columns": ["County Name", "cases"],
        "rowFilters": [
          {"id": "x", "kind": "enum", "columnName": "County Name", "values": ["Alpine"]},
          {"kind": "range_number", "columnName": "cases", "min": 5}
        ]
      },
      "b1b2c3d4-e5f6-4711-8abc-def012345678": {"mode": "queried"}
    }
  }'::jsonb then
    raise exception 'column and row choices did not move as they were saved';
  end if;

  if (
    select settings from public.data_pages__publish_settings
    where data_page_id = 'd2500004-0000-4000-8000-000000000004'
  ) is distinct from '{"version":1,"slices":{"c1b2c3d4-e5f6-4711-8abc-def012345678":{"mode":"all_columns"}}}'::jsonb then
    raise exception 'all-column choices must retain their dataset id and mode';
  end if;

  if (
    select count(*) from public.data_pages__publish_settings
    where data_page_id::text like 'd250000%'
  ) <> 2 then
    raise exception 'a page with nothing chosen was given a settings row';
  end if;

  if exists (
    select 1 from public.dashboards
    where id::text like 'd250000%' and
      (config ? 'publish_config' or updated_at <> '2026-01-01'::timestamptz)
  ) then
    raise exception 'a page still holds settings, or looks edited';
  end if;

  if (
    select tgenabled from pg_trigger where tgname = 'tr_dashboards__set_updated_at'
  ) <> 'O' then
    raise exception 'the updated_at trigger is off';
  end if;
end;
$$;
rollback;
