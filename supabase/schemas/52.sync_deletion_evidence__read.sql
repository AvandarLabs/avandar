/**
 * Stored access facts as they applied to one person at the deletion. Someone
 * who joined a group later could not read the record through it, so the share
 * stays in place but names no group they are in.
 */
create or replace function private.sync_deletion_evidence__facts_for (
  p_user_id uuid,
  p_facts jsonb,
  p_deleted_at timestamptz
) returns jsonb language sql stable
set
  search_path = '' as $$
  select p_facts || jsonb_build_object('shares', (
    select coalesce(
      jsonb_agg(
        case
          when share ->> 'principal_type' = 'user_group' and not exists (
            select 1
            from public.user_group_memberships ugm
            where
              ugm.user_group_id = (share ->> 'principal_id')::uuid and
              ugm.user_id = p_user_id and
              ugm.created_at <= p_deleted_at
          ) then share || '{"principal_id": null}'::jsonb
          else share
        end
      ),
      '[]'::jsonb
    )
    from jsonb_array_elements(p_facts -> 'shares') share
  ));
$$;

revoke
execute on function private.sync_deletion_evidence__facts_for (uuid, jsonb, timestamptz)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The proof of a record that a deleted one followed, such as its dataset, if
 * the two went together or the followed one went later. A new record with the
 * same key has no say over the deleted one. Null when it still exists.
 */
create or replace function private.sync_deletion_evidence__followed (
  p_proof private.sync_deletion_evidence,
  p_table_id text,
  p_row_id uuid
) returns private.sync_deletion_evidence language sql stable
set
  search_path = '' as $$
  select e.*
  from private.sync_deletion_evidence e
  where
    e.table_id = p_table_id and
    e.row_id = p_row_id and
    e.workspace_id = p_proof.workspace_id and
    (
      e.deleted_at = p_proof.deleted_at or
      e.position > p_proof.position
    )
  order by e.position
  limit 1;
$$;

revoke
execute on function private.sync_deletion_evidence__followed (
  private.sync_deletion_evidence,
  text,
  uuid
)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The datasets that a layout holds today, for the deletion read rule of a
 * record that followed it. Null when the layout of the proof is gone, so that
 * the datasets stored with the proof still decide.
 */
create or replace function private.sync_deletion_evidence__live_layout_datasets (
  p_proof private.sync_deletion_evidence,
  p_layout_id uuid
) returns uuid[] language plpgsql stable
set
  search_path = '' as $$
declare
  v_gone_layout private.sync_deletion_evidence;
begin
  v_gone_layout := private.sync_deletion_evidence__followed (
    p_proof, 'crosswalks__layouts', p_layout_id
  );
  if v_gone_layout.id is null and exists (
    select 1
    from public.crosswalks__layouts l
    where
      l.id = p_layout_id and
      l.workspace_id = p_proof.workspace_id
  ) then
    return private.sync_access__dataset_ids (
      'crosswalks__layouts',
      jsonb_build_object('id', p_layout_id)
    );
  end if;
  return null;
end;
$$;

revoke
execute on function private.sync_deletion_evidence__live_layout_datasets (
  private.sync_deletion_evidence,
  uuid
)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether stored proof shows that a person could read a deleted record, and
 * may still read such a record today. Both must hold.
 *
 * They must belong to the workspace now and have joined before the deletion.
 * The past answer uses the roles stored with the deletion, and only when the
 * person got their role group before it. A record that followed a dataset also
 * needs one that is open to them today, or was at its own deletion. A layout
 * that still exists answers for today with the datasets it holds now. Only
 * datasets and layouts of the same workspace count.
 */
create or replace function private.sync_deletion_evidence__allows (
  p_user_id uuid,
  p_proof private.sync_deletion_evidence
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_type public.resource_type := private.sync_access__resource_type (p_proof.table_id);
  v_past jsonb := '{"past": {}}';
  v_facts jsonb;
  v_has_datasets boolean;
  v_has_datasets_now boolean;
  v_was_open boolean;
  v_is_open boolean;
  v_layout_id uuid := (p_proof.facts ->> 'layout_id')::uuid;
  v_dataset_ids uuid[];
begin
  if p_proof.workspace_id is not null then
    select jsonb_build_object('past', jsonb_build_object(
      'is_owner', r.workspace_owner_id = p_user_id,
      'app_roles', case when wm.updated_at < p_proof.deleted_at
        then r.app_roles -> wm.role_group_id::text
      end
    ))
    into v_past
    from public.workspace_memberships wm
    left join private.sync_deletion_roles r on
      r.workspace_id = wm.workspace_id and
      r.deleted_at = p_proof.deleted_at
    where
      wm.workspace_id = p_proof.workspace_id and
      wm.user_id = p_user_id and
      wm.created_at <= p_proof.deleted_at;

    if not found then
      return false;
    end if;
  end if;

  if v_type is not null then
    v_facts := private.sync_deletion_evidence__facts_for (
      p_user_id, p_proof.facts -> 'resource', p_proof.deleted_at
    );
    v_was_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts || v_past
    );
    v_is_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts
    );
  else
    select
      count(*) > 0,
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_proof.table_id, private.sync_deletion_evidence__facts_for (
          p_user_id,
          coalesce(d -> 'facts', gone.facts -> 'resource'),
          p_proof.deleted_at
        ) || v_past
      )), false),
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_proof.table_id, coalesce(
          live.facts,
          private.sync_deletion_evidence__facts_for (
            p_user_id, gone.facts -> 'resource', gone.deleted_at
          )
        )
      )), false)
    into v_has_datasets, v_was_open, v_is_open
    from jsonb_array_elements(p_proof.facts -> 'datasets') d
    left join lateral private.sync_deletion_evidence__followed (
      p_proof, 'datasets', (d ->> 'id')::uuid
    ) gone on true
    left join lateral (
      select private.util__resource_access_facts ('dataset', ds.id) as facts
      from public.datasets ds
      where
        ds.id = (d ->> 'id')::uuid and
        ds.workspace_id = p_proof.workspace_id and
        d ? 'facts' and
        gone.id is null
    ) live on true;
    v_has_datasets_now := v_has_datasets;
    v_dataset_ids := private.sync_deletion_evidence__live_layout_datasets (
      p_proof, v_layout_id
    );
    if v_dataset_ids is not null then
      v_has_datasets_now := cardinality(v_dataset_ids) > 0;
      v_is_open := exists (
        select 1
        from unnest(v_dataset_ids) d (id)
        where private.sync_access__dataset_allows (
          p_user_id,
          p_proof.table_id,
          private.util__resource_access_facts ('dataset', d.id)
        )
      );
    end if;
  end if;

  return private.sync_access__allows (
    p_user_id, p_proof.table_id, p_proof.workspace_id, p_proof.owner_id,
    v_has_datasets, v_was_open, v_past -> 'past'
  ) and private.sync_access__allows (
    p_user_id, p_proof.table_id, p_proof.workspace_id, p_proof.owner_id,
    v_has_datasets_now, v_is_open
  );
end;
$$;

revoke
execute on function private.sync_deletion_evidence__allows (uuid, private.sync_deletion_evidence)
from
  public,
  anon,
  authenticated,
  service_role;

/** The single uuid primary key column of a public table, or null. */
create or replace function private.sync_access__key_column (p_table_id text) returns name language sql stable
set
  search_path = '' as $$
  select a.attname
  from pg_catalog.pg_class c
  inner join pg_catalog.pg_index i on
    i.indrelid = c.oid and
    i.indisprimary and
    i.indnkeyatts = 1
  inner join pg_catalog.pg_attribute a on
    a.attrelid = c.oid and
    a.attnum = i.indkey[0]
  where
    c.relnamespace = 'public'::regnamespace and
    c.relname = p_table_id and
    c.relkind in ('r', 'p') and
    a.atttypid = 'uuid'::regtype;
$$;

revoke
execute on function private.sync_access__key_column (text)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a record exists in a workspace, or outside every workspace when that
 * is null. A table without a single UUID key has none.
 *
 * `sync_version_access` and `sync_missing_reason` use it to tell a live record
 * from a deleted one.
 */
create or replace function private.sync_access__exists (
  p_workspace_id uuid,
  p_table_id text,
  p_row_id uuid
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_key name := private.sync_access__key_column (p_table_id);
  v_exists boolean;
begin
  if v_key is null then
    return false;
  end if;
  execute format(
    $query$
      select exists (
        select 1
        from public.%I t
        where
          t.%I = $1 and
          private.sync_access__workspace_id ($2, to_jsonb(t)) is not distinct from $3
      )
    $query$,
    p_table_id,
    v_key
  )
  into v_exists
  using p_row_id, p_table_id, p_workspace_id;
  return v_exists;
end;
$$;

revoke
execute on function private.sync_access__exists (uuid, text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;
