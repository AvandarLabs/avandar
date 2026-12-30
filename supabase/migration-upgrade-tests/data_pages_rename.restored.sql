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
