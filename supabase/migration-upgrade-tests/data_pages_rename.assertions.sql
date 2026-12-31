do $$
declare
  v_difference text;
begin
  -- The old rows, with only the names that are meant to change
  create temp table rows_expected as
  select
    source,
    case
      when source in ('comment_gadget_refs', 'resource_shares', 'role_group_app_roles') then
        replace(replace(row_data::text, '"dashboard', '"data_page'), 'dashboards', 'data_pages')::jsonb
      when source in ('comments', 'comment_revisions') then
        replace(row_data::text, '"gadgetType": "dashboard', '"gadgetType": "data_page')::jsonb
      when source = 'subscriptions' then
        replace(row_data::text, 'max_shareable_dashboards_allowed', 'max_shareable_data_pages_allowed')::jsonb
      when source = 'user_nux_progress' then replace(row_data::text, '_dashboard', '_data_page')::jsonb
      when source = 'workspace_invites' then replace(row_data::text, '"dashboards"', '"data_pages"')::jsonb
      when source = 'usage_analytics_events' then
        replace(
          replace(
            replace(replace(row_data::text, '"dashboardId"', '"dataPageId"'), '"dashboard', '"data_page'),
            '"build_dashboard"', '"build_data_page"'
          ),
          '"share_dashboard"', '"share_data_page"'
        )::jsonb
      else row_data
    end as row_data
  from rows_before;

  select string_agg(source || ': ' || row_data::text, E'\n')
  into v_difference
  from (
    (select source, row_data from rows_expected except all select source, row_data from pg_temp.read_rows ())
    union all
    (select source, row_data from pg_temp.read_rows () except all select source, row_data from rows_expected)
  ) as difference;

  if v_difference is not null then
    raise exception 'rows changed in another way than by name: %', v_difference;
  end if;

  if (select count(*) from rows_before where source = 'data_pages') < 5 then
    raise exception 'the test has no pages';
  end if;

  if exists (
    select 1 from pg_trigger
    where not tgisinternal and tgenabled <> 'O' and
      tgrelid::regclass::text in ('comments', 'workspace_invites', 'user_nux_progress', 'data_pages')
  ) then
    raise exception 'a trigger is still off';
  end if;

  if not exists (
    select 1 from public.comments
    where body::text like '%\\"gadgetType\\": \\"dashboard\\"%'
  ) then
    raise exception 'words that a person typed were changed';
  end if;
end;
$$;

select pg_temp.check_folders ('data-pages');

-- A website from before the rename that is still open adds its own tutorial
-- row on load. Going back has to get past it.
insert into public.user_nux_progress (user_id, tutorial_key)
values ('d3000001-0000-4000-8000-000000000001', 'first_dashboard');
