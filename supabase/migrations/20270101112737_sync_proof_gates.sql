set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_access__workspace_id(p_table_id text, p_row jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if p_table_id = 'workspaces' then
    return p_row ->> 'id';
  elsif p_table_id = 'role_group_app_roles' then
    return (
      select rg.workspace_id
      from public.role_groups rg
      where rg.id = (p_row ->> 'role_group_id')::uuid
    );
  elsif p_table_id = 'user_group_memberships' then
    return (
      select ug.workspace_id
      from public.user_groups ug
      where ug.id = (p_row ->> 'user_group_id')::uuid
    );
  elsif p_table_id = 'data_pages__publish_settings' then
    return (
      select d.workspace_id
      from public.dashboards d
      where d.id = (p_row ->> 'data_page_id')::uuid
    );
  end if;
  return p_row ->> 'workspace_id';
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__capture(p_table_id text, p_row_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_key name := private.sync_access__key_column (p_table_id);
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
  v_captured uuid[];
  v_workspace_ids uuid[];
  v_child record;
  v_child_ids uuid[];
begin
  if v_key is null or p_table_id = 'workspaces' or
    private.sync_access__rule (p_table_id) is null then
    return;
  end if;

  -- A record already captured in this transaction is not returned, which ends
  -- the walk where foreign keys form a cycle.
  execute format(
    $query$
      with removed as materialized (
        select
          t.%1$I as id,
          to_jsonb(t) as body,
          private.sync_access__dataset_ids ($1, to_jsonb(t)) as dataset_ids
        from public.%2$I t
        where t.%1$I = any ($2)
      ), deciding as materialized (
        select
          d.id,
          jsonb_build_object('id', d.id) || case
            when exists (
              select 1
              from private.sync_deletion_evidence e
              where
                e.table_id = 'datasets' and
                e.row_id = d.id and
                e.deleted_at = now()
            ) then '{}'::jsonb
            else jsonb_build_object(
              'facts', private.util__resource_access_facts ('dataset', d.id)
            )
          end as dataset
        from (select distinct unnest(dataset_ids) as id from removed) d
      ), captured as (
        insert into private.sync_deletion_evidence as e (
          table_id, row_id, workspace_id, owner_id, deleted_at, facts,
          previous_writer_ids
        )
        select
          $1,
          r.id,
          private.sync_access__workspace_id ($1, r.body),
          private.sync_access__owner_id (r.body),
          now(),
          case
            when $3 is not null then jsonb_build_object(
              'resource', private.util__resource_access_facts ($3, r.id)
            )
            when cardinality(r.dataset_ids) > 0 then jsonb_build_object(
              'datasets', (
                select jsonb_agg(deciding.dataset)
                from deciding
                where deciding.id = any (r.dataset_ids)
              )
            )
            else '{}'::jsonb
          end,
          array(
            select distinct v.previous_user_id
            from public.sync_replaced_versions v
            where
              v.table_id = $1 and
              v.row_id = r.id and
              v.previous_user_id is not null and
              private.sync_access__may_read (v.previous_user_id, $1, r.body)
          )
        from removed r
        on conflict (table_id, row_id) do update
        set
          workspace_id = excluded.workspace_id,
          owner_id = excluded.owner_id,
          deleted_at = excluded.deleted_at,
          facts = excluded.facts,
          previous_writer_ids = excluded.previous_writer_ids
        where e.deleted_at <> excluded.deleted_at
        returning e.row_id, e.workspace_id
      )
      select array_agg(row_id), array_agg(distinct workspace_id) from captured
    $query$,
    v_key,
    p_table_id
  )
  into v_captured, v_workspace_ids
  using p_table_id, p_row_ids, v_type;

  if v_captured is null then
    return;
  end if;

  insert into private.sync_deletion_roles (
    workspace_id, workspace_owner_id, app_roles
  )
  select w.id, w.owner_id, (
    select coalesce(jsonb_object_agg(g.id, g.roles), '{}'::jsonb)
    from (
      select rg.id, jsonb_object_agg(a.app, a.role) as roles
      from public.role_groups rg
      inner join public.role_group_app_roles a on a.role_group_id = rg.id
      where rg.workspace_id = w.id
      group by rg.id
    ) g
  )
  from public.workspaces w
  where w.id = any (v_workspace_ids)
  on conflict (workspace_id, deleted_at) do nothing;

  -- Location settings own three columns, and a trigger on the settings deletes
  -- them. No foreign key leads from the settings to those columns.
  if p_table_id = 'datasets__geocoding_bindings' then
    perform private.sync_deletion_evidence__capture ('dataset_columns', array(
      select unnest(array[
        b.latitude_column_id, b.longitude_column_id, b.match_column_id
      ])
      from public.datasets__geocoding_bindings b
      where b.id = any (v_captured)
    ));
  end if;

  for v_child in
    select
      child.relname as table_id,
      private.sync_access__key_column (child.relname) as key,
      string_agg(
        format('c.%I = p.%I', ca.attname, pa.attname),
        ' and '
      ) as condition
    from pg_catalog.pg_constraint fk
    inner join pg_catalog.pg_class child on child.oid = fk.conrelid
    cross join lateral unnest(fk.conkey, fk.confkey) k (child_no, parent_no)
    inner join pg_catalog.pg_attribute ca on
      ca.attrelid = fk.conrelid and
      ca.attnum = k.child_no
    inner join pg_catalog.pg_attribute pa on
      pa.attrelid = fk.confrelid and
      pa.attnum = k.parent_no
    where
      fk.contype = 'f' and
      fk.confdeltype = 'c' and
      fk.confrelid = format('public.%I', p_table_id)::regclass and
      child.relnamespace = 'public'::regnamespace and
      private.sync_access__rule (child.relname) is not null
    group by fk.oid, child.relname
    order by child.relname, fk.oid
  loop
    if v_child.key is not null then
      execute format(
        'select array_agg(c.%I) from public.%I c inner join public.%I p on %s where p.%I = any ($1)',
        v_child.key, v_child.table_id, p_table_id, v_child.condition, v_key
      )
      into v_child_ids
      using v_captured;
      if v_child_ids is not null then
        perform private.sync_deletion_evidence__capture (
          v_child.table_id, v_child_ids
        );
      end if;
    end if;
  end loop;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;


