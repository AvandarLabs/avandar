-- Until the last clean-up, storage still holds copies in the folder pages were
-- published to before, `dashboards/`. The access rules find a file's page
-- through these functions, so null here means that nobody can open the copy.
begin;

select
  plan (3);

create temp table old_file as
select
  'dashboards/d2004001-0000-4000-8000-000000000001/revisions/11111111-1111-4111-8111-111111111111/datasets/d2007001-0000-4000-8000-000000000001.parquet' as name;

select
  is(
    (select public.util__storage_object_data_page_id (name) from old_file),
    null::uuid,
    'a file in the old folder belongs to no data page'
  );

select
  is(
    (select public.util__storage_object_snapshot_revision (name) from old_file),
    null::uuid,
    'a file in the old folder is no revision'
  );

select
  is(
    (
      select
        public.util__storage_object_data_page_id (
          regexp_replace(name, '^dashboards/', 'data-pages/')
        )
      from
        old_file
    ),
    'd2004001-0000-4000-8000-000000000001'::uuid,
    'the same path in the current folder does belong to one'
  );

select
  *
from
  finish ();

rollback;
