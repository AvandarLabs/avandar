/**
 * Stores proof for eligible records about to be deleted, including eligible
 * foreign-key cascades and the columns that go with location settings. Each
 * table needs a read rule and a single UUID key. Call before the delete in
 * the same transaction so a failed delete rolls back its proof. The versions
 * kept of each record until then get the name of its deletion.
 *
 * A function that deletes synced records for a person calls this directly. A
 * step that deletes and rewrites records internally should not.
 *
 * Deleting a workspace removes all its proof, so that stores nothing.
 */
create or replace function private.sync_deletion_evidence__capture (p_table_id text, p_row_ids uuid[]) returns void language plpgsql
set
  search_path = '' as $$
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
  -- The lock gives each deletion one proof: a record that another save changed
  -- or deleted since this transaction's snapshot raises 40001. Records are
  -- locked in key order, as `sync_apply` locks the ones it names, so two saves
  -- rarely wait for each other. When they do, one of them gets 40P01 and may be
  -- sent again.
  execute format(
    $query$
      with removed as materialized (
        select
          t.%1$I as id,
          to_jsonb(t) as body,
          private.sync_access__workspace_id ($1, to_jsonb(t)) as workspace_id,
          private.sync_access__dataset_ids ($1, to_jsonb(t)) as dataset_ids
        from public.%2$I t
        where t.%1$I = any ($2)
        order by t.%1$I
        for update
      ), deciding as materialized (
        select
          d.id,
          d.workspace_id,
          jsonb_build_object('id', d.id) || case
            when exists (
              select 1
              from private.sync_deletion_evidence e
              where
                e.table_id = 'datasets' and
                e.row_id = d.id and
                e.workspace_id = d.workspace_id and
                e.deleted_at = now()
            ) then '{}'::jsonb
            else jsonb_build_object(
              'facts', private.util__resource_access_facts ('dataset', d.id)
            )
          end as dataset
        from (
          select distinct workspace_id, unnest(dataset_ids) as id from removed
        ) d
      ), captured as (
        insert into private.sync_deletion_evidence as e (
          table_id, row_id, workspace_id, owner_id, deleted_at, facts,
          previous_writer_ids
        )
        select
          $1,
          r.id,
          r.workspace_id,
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
                where
                  deciding.id = any (r.dataset_ids) and
                  deciding.workspace_id = r.workspace_id
              )
            )
            else '{}'::jsonb
          end || case when private.sync_access__rule ($1) = 'layout'
            then jsonb_build_object(
              'layout_id', coalesce(r.body ->> 'layout_id', r.body ->> 'id')
            )
            else '{}'::jsonb
          end || jsonb_build_object('deleted_by', auth.uid ()),
          array(
            select distinct v.previous_user_id
            from public.sync_replaced_versions v
            where
              v.table_id = $1 and
              v.row_id = r.id and
              v.workspace_id is not distinct from r.workspace_id and
              v.deletion_id is null and
              v.previous_user_id is not null and
              private.sync_access__may_read (v.previous_user_id, $1, r.body)
          )
        from removed r
        on conflict (table_id, row_id, workspace_id, deleted_at) do nothing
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

  -- What was kept of these records stays with this deletion, also when their
  -- keys are used again.
  update public.sync_replaced_versions v
  set
    deletion_id = e.id
  from private.sync_deletion_evidence e
  where
    e.table_id = p_table_id and
    e.row_id = any (v_captured) and
    e.deleted_at = now() and
    v.table_id = e.table_id and
    v.row_id = e.row_id and
    v.workspace_id is not distinct from e.workspace_id and
    v.deletion_id is null;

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
$$;

revoke
execute on function private.sync_deletion_evidence__capture (text, uuid[])
from
  public,
  anon,
  authenticated,
  service_role;
