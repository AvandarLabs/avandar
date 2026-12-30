do $$
begin
  if exists (
    (select source, row_data from rows_before except all select source, row_data from pg_temp.read_rows ())
    union all
    (select source, row_data from pg_temp.read_rows () except all select source, row_data from rows_before)
  ) then
    raise exception 'going back did not restore every row';
  end if;
  drop table if exists rows_expected;
end;
$$;

select pg_temp.check_folders ('dashboards');

-- A website from after the rename that is still served while going back does
-- the same under the new name. Renaming again has to get past it.
insert into public.user_nux_progress (user_id, tutorial_key)
values ('d3000001-0000-4000-8000-000000000001', 'first_data_page');
