/**
 * Exports saved pages and their workspaces' dataset columns as one JSON value
 * for the conversion dry run.
 */
begin transaction isolation level repeatable read, read only;
select to_regclass('public.data_pages') is not null as is_renamed \gset
\if :is_renamed
  \set pages_table public.data_pages
\else
  \set pages_table public.dashboards
\endif
select json_build_object(
  'version', 1,
  'pages', (
    select coalesce(json_agg(json_build_object(
      'id', p.id, 'workspaceId', p.workspace_id, 'name', p.name,
      'visibility', p.visibility, 'config', p.config
    ) order by p.id), '[]'::json)
    from :pages_table p
    where p.config <> '{}'::jsonb
  ),
  'datasetColumns', (
    select coalesce(json_object_agg(c.dataset_id, c.names), '{}'::json)
    from (
      select dc.dataset_id, json_agg(dc.name order by dc.column_idx) as names
      from public.dataset_columns dc
      where dc.workspace_id in (select workspace_id from :pages_table)
        and dc.detected_data_type <> 'LIST'
      group by dc.dataset_id
    ) c
  )
);
rollback;
