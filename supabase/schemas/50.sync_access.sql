/**
 * Avandar's side of sync: who may read each synced record, and the hooks the
 * sync functions call when a record is deleted or missing. The sync functions
 * themselves name no Avandar table, role or rule.
 *
 * The rules repeat what the SELECT policies decide, for any person rather than
 * only the signed-in one. `deletion.test.sql` compares the two for every table
 * and role, and fails for a synced table without a rule.
 */
/**
 * Names the read rule of a synced table, or null when it has none. A table
 * without a rule gives nobody access and leaves no proof of deletion.
 *
 * Rules:
 *
 * - `anyone`: any signed-in person.
 * - `member`: a member of the workspace.
 * - `member_or_owner`: a member, or the owner of the workspace.
 * - `own`: only the person the record belongs to.
 * - `own_or_member`: that person or a member.
 * - `invite`: the member who sent it, or a Settings admin.
 * - `data_editor`, `data_viewer`: at least that Data Sources role.
 * - `resource`: a dataset, dashboard or map itself.
 * - `dataset`: any role on the record's dataset.
 * - `dataset_row`: may open the record's dataset row.
 * - `job`: a member who started the job or may open its dataset row.
 * - `code_list`: a Data Sources viewer, or any role on a dataset that
 *   converts through the list.
 * - `membership`: a Data Sources viewer with any role on the dataset.
 * - `layout`: a Data Sources viewer with any role on one of the layout's
 *   datasets, or any such viewer when the layout has none.
 */
create or replace function private.sync_access__rule (p_table_id text) returns text language sql immutable
set
  search_path = '' as $$
  select case
    when p_table_id in (
      'data_catalog_drives', 'data_catalog_facet_counts',
      'data_catalog_listings', 'data_catalog_listings__relation_columns'
    ) then 'anyone'
    when p_table_id in (
      'activity_events', 'attribute_mappings__dataset_column',
      'attribute_mappings__manual_entry', 'comment_gadget_refs',
      'comment_mentions', 'comment_reactions', 'comments',
      'concept_attributes', 'concept_statuses', 'concepts', 'individuals',
      'plugin_content_imports', 'plugin_data_slot_bindings',
      'plugin_installations', 'resource_shares', 'role_group_app_roles',
      'user_group_memberships', 'user_groups', 'workspaces__geocoding_usage'
    ) then 'member'
    when p_table_id = 'role_groups' then 'member_or_owner'
    when p_table_id = 'user_nux_progress' then 'own'
    when p_table_id in (
      'subscriptions', 'user_profiles', 'workspace_memberships', 'workspaces'
    ) then 'own_or_member'
    when p_table_id = 'workspace_invites' then 'invite'
    when p_table_id in ('connections', 'connections__postgres')
      then 'data_editor'
    when p_table_id in (
      'crosswalks', 'crosswalks__columns', 'data_dictionaries',
      'data_dictionaries__entries', 'data_dictionaries__entry_codings'
    ) then 'data_viewer'
    when p_table_id in ('dashboards', 'datasets', 'maps') then 'resource'
    when p_table_id in (
      'dataset_columns', 'dataset_columns__dictionary_bindings',
      'datasets__csv_file', 'datasets__google_sheets', 'datasets__open_data',
      'datasets__pdf_file', 'datasets__postgres_table', 'datasets__virtual',
      'datasets__xlsx_file'
    ) then 'dataset'
    when p_table_id in (
      'datasets__geocoded_addresses', 'datasets__geocoding_bindings'
    ) then 'dataset_row'
    when p_table_id = 'background_jobs' then 'job'
    when p_table_id = 'data_dictionaries__code_lists' then 'code_list'
    when p_table_id = 'crosswalks__datasets' then 'membership'
    when p_table_id in ('crosswalks__layouts', 'crosswalks__mappings')
      then 'layout'
  end;
$$;

revoke
execute on function private.sync_access__rule (text)
from
  public,
  anon,
  authenticated,
  service_role;

/** The resource type of a table whose rule is `resource`. */
create or replace function private.sync_access__resource_type (p_table_id text) returns public.resource_type language sql immutable
set
  search_path = '' as $$
  select case p_table_id
    when 'dashboards' then 'dashboard'::public.resource_type
    when 'datasets' then 'dataset'::public.resource_type
    when 'maps' then 'map'::public.resource_type
  end;
$$;

revoke
execute on function private.sync_access__resource_type (text)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The workspace of a record, from the record or its parent. It also answers
 * for a record that is only read online but can have a kept version.
 */
create or replace function private.sync_access__workspace_id (p_table_id text, p_row jsonb) returns uuid language plpgsql stable
set
  search_path = '' as $$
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
$$;

revoke
execute on function private.sync_access__workspace_id (text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The person a synced record belongs to, or null when it names none.
 *
 * An invite belongs to its sender, although it also names the invited person.
 */
create or replace function private.sync_access__owner_id (p_row jsonb) returns uuid language sql immutable
set
  search_path = '' as $$
  select coalesce(
    p_row ->> 'invited_by',
    p_row ->> 'owner_id',
    p_row ->> 'subscription_owner_id',
    p_row ->> 'author_user_id',
    p_row ->> 'created_by',
    p_row ->> 'user_id'
  )::uuid;
$$;

revoke
execute on function private.sync_access__owner_id (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The datasets that decide who may read a record that is not itself a
 * resource. A mapping follows its layout, and a layout its datasets.
 */
create or replace function private.sync_access__dataset_ids (p_table_id text, p_row jsonb) returns uuid[] language plpgsql stable
set
  search_path = '' as $$
declare
  v_rule text := private.sync_access__rule (p_table_id);
begin
  if v_rule in ('dataset', 'dataset_row', 'job', 'membership') then
    return array_remove(array[(p_row ->> 'dataset_id')::uuid], null);
  elsif v_rule = 'layout' then
    return array(
      select cd.dataset_id
      from public.crosswalks__datasets cd
      where cd.layout_id = (
        case p_table_id
          when 'crosswalks__layouts' then p_row ->> 'id'
          else p_row ->> 'layout_id'
        end
      )::uuid
    );
  elsif v_rule = 'code_list' then
    return array(
      select distinct b.dataset_id
      from public.dataset_columns__dictionary_bindings b
      where
        b.code_list_id = (p_row ->> 'id')::uuid and
        b.mode = 'convert' and
        b.pinned_pairs is null
    );
  end if;
  return '{}'::uuid[];
end;
$$;

revoke
execute on function private.sync_access__dataset_ids (text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Groups child records that the same people may read. Kept child records are
 * stored apart for each group, because the group decides as a whole who reads
 * them. It names everything that the read rules take from a record, and is null
 * for a table without a read rule, whose records are not kept.
 */
create or replace function private.sync_read_scope (p_table_id text, p_row jsonb) returns text language sql stable
set
  search_path = '' as $$
  select case when private.sync_access__rule (p_table_id) is not null then
    jsonb_build_array(
      private.sync_access__owner_id (p_row),
      case private.sync_access__rule (p_table_id)
        when 'resource' then to_jsonb(p_row ->> 'id')
        when 'layout' then to_jsonb(coalesce(p_row ->> 'layout_id', p_row ->> 'id'))
        else (
          select jsonb_agg(d.id order by d.id)
          from unnest(private.sync_access__dataset_ids (p_table_id, p_row)) d (id)
        )
      end
    )::text
  end;
$$;

revoke
execute on function private.sync_read_scope (text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a dataset opens the records that follow it to a person.
 *
 * @param p_facts Facts from `private.util__resource_access_facts`.
 */
create or replace function private.sync_access__dataset_allows (
  p_user_id uuid,
  p_table_id text,
  p_facts jsonb
) returns boolean language sql stable
set
  search_path = '' as $$
  select case
    when private.sync_access__rule (p_table_id) in ('dataset_row', 'job')
      then private.util__person_may_select_resource (
        p_user_id, 'dataset', p_facts
      )
    else private.util__person_resource_role (
      p_user_id, 'dataset', p_facts
    ) is not null
  end;
$$;

revoke
execute on function private.sync_access__dataset_allows (uuid, text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Applies a table's read rule once its datasets or resource have been judged.
 * Live records and proof of deletion both end here, so they follow one rule.
 *
 * @param p_has_datasets Whether any dataset decides who reads the record.
 * @param p_is_open Whether the person may open the resource itself, or one of
 *   the datasets the record follows.
 * @param p_past See `private.util__person_is_settings_admin`.
 */
create or replace function private.sync_access__allows (
  p_user_id uuid,
  p_table_id text,
  p_workspace_id uuid,
  p_owner_id uuid,
  p_has_datasets boolean,
  p_is_open boolean,
  p_past jsonb default null
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_rule text := private.sync_access__rule (p_table_id);
  v_is_own boolean := coalesce(p_owner_id = p_user_id, false);
  v_is_member boolean;
begin
  if p_user_id is null or v_rule is null then
    return false;
  end if;

  if v_rule in ('member', 'member_or_owner', 'own_or_member', 'invite', 'job') then
    v_is_member := public.util__is_workspace_member (
      p_workspace_id, p_user_id
    );
  elsif v_rule in ('data_viewer', 'code_list', 'membership', 'layout') then
    v_is_member := private.util__person_meets_min_app_role (
      p_user_id, p_workspace_id, 'data_sources', 'viewer', p_past
    );
  end if;

  return case v_rule
    when 'anyone' then true
    when 'member' then v_is_member
    when 'member_or_owner' then v_is_member or exists (
      select 1
      from public.workspaces w
      where w.id = p_workspace_id and w.owner_id = p_user_id
    )
    when 'own' then v_is_own
    when 'own_or_member' then v_is_own or v_is_member
    when 'invite' then
      (v_is_own and v_is_member) or
      private.util__person_is_settings_admin (
        p_user_id, p_workspace_id, p_past
      )
    when 'data_editor' then private.util__person_meets_min_app_role (
      p_user_id, p_workspace_id, 'data_sources', 'editor', p_past
    )
    when 'data_viewer' then v_is_member
    when 'resource' then v_is_own or p_is_open
    when 'dataset' then p_is_open
    when 'dataset_row' then p_is_open
    when 'job' then v_is_member and (v_is_own or p_is_open)
    when 'code_list' then v_is_member or p_is_open
    when 'membership' then v_is_member and p_is_open
    when 'layout' then v_is_member and (not p_has_datasets or p_is_open)
  end;
end;
$$;

revoke
execute on function private.sync_access__allows (
  uuid,
  text,
  uuid,
  uuid,
  boolean,
  boolean,
  jsonb
)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a person may read a live synced record.
 *
 * @param p_row The whole record as JSONB.
 */
create or replace function private.sync_access__may_read (
  p_user_id uuid,
  p_table_id text,
  p_row jsonb
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_dataset_ids uuid[] := private.sync_access__dataset_ids (p_table_id, p_row);
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
begin
  return private.sync_access__allows (
    p_user_id,
    p_table_id,
    private.sync_access__workspace_id (p_table_id, p_row),
    private.sync_access__owner_id (p_row),
    cardinality(v_dataset_ids) > 0,
    case
      when v_type is not null then private.util__person_may_select_resource (
        p_user_id,
        v_type,
        private.util__resource_access_facts (v_type, (p_row ->> 'id')::uuid)
      )
      else exists (
        select 1
        from unnest(v_dataset_ids) d (id)
        where private.sync_access__dataset_allows (
          p_user_id,
          p_table_id,
          private.util__resource_access_facts ('dataset', d.id)
        )
      )
    end
  );
end;
$$;

revoke
execute on function private.sync_access__may_read (uuid, text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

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
  v_gone_layout private.sync_deletion_evidence;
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
    v_gone_layout := private.sync_deletion_evidence__followed (
      p_proof, 'crosswalks__layouts', v_layout_id
    );
    if v_gone_layout.id is null and exists (
      select 1
      from public.crosswalks__layouts l
      where
        l.id = v_layout_id and
        l.workspace_id = p_proof.workspace_id
    ) then
      v_dataset_ids := private.sync_access__dataset_ids (
        'crosswalks__layouts',
        jsonb_build_object('id', v_layout_id)
      );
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

/**
 * Stores proof just before `public.sync_apply` deletes a record.
 *
 * The caller learns nothing from it. `sync_apply` then deletes with their own
 * rights, so a person who may not delete the record is refused and the proof,
 * including the check of its previous writers, rolls back.
 */
create or replace function private.sync_before_delete (table_id text, row_id uuid) returns void language plpgsql security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  perform private.sync_deletion_evidence__capture (table_id, array[row_id]);
end;
$$;

revoke
execute on function private.sync_before_delete (text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_before_delete (text, uuid) to authenticated;

/**
 * Explains why a record is missing from the signed-in person's view.
 *
 * @param workspace_id Workspace that the request names. A record outside every
 *   workspace is found from any of them. Null finds the record in all of them.
 * @returns `deleted` for an absent record when the caller could read it at
 *   deletion and passes the current access check. Otherwise `unavailable`.
 *   Once its key is used again, nobody can say which record an edit meant, so
 *   only the person who deleted the first one is still told.
 */
create or replace function private.sync_missing_reason (
  workspace_id uuid,
  table_id text,
  row_id uuid
) returns text language plpgsql stable security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if exists (
    select 1
    from private.sync_deletion_evidence e
    where
      e.table_id = sync_missing_reason.table_id and
      e.row_id = sync_missing_reason.row_id and
      (
        e.workspace_id = sync_missing_reason.workspace_id or
        e.workspace_id is null or
        sync_missing_reason.workspace_id is null
      ) and
      (
        (e.facts ->> 'deleted_by')::uuid = auth.uid () or
        not (
          private.sync_access__exists (e.workspace_id, e.table_id, e.row_id) or
          exists (
            select 1
            from private.sync_deletion_evidence later
            where
              later.table_id = e.table_id and
              later.row_id = e.row_id and
              later.workspace_id is not distinct from e.workspace_id and
              later.position > e.position
          )
        )
      ) and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  ) then
    return 'deleted';
  end if;
  return 'unavailable';
end;
$$;

revoke
execute on function private.sync_missing_reason (uuid, text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_missing_reason (uuid, text, uuid) to authenticated;

/**
 * What decides whether the signed-in person reads the kept versions of a
 * record.
 *
 * @param workspace_id Workspace of the kept version. Null for a record outside
 *   every workspace.
 * @param table_id Table of the record, or of a child record that went in the
 *   same transaction and has proof of its own.
 * @param deletion_id Deletion that the kept version names, if any.
 * @returns Without a deletion `live` for a record that exists there, whose
 *   ordinary reads decide. With one `participant` when they deleted the record,
 *   or wrote a replaced value and could still read the record just before it
 *   was deleted, and `reader` for anybody else the proof allows. Otherwise
 *   null.
 */
create or replace function private.sync_version_access (
  workspace_id uuid,
  table_id text,
  row_id uuid,
  deletion_id uuid
) returns text language plpgsql stable security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function private\.sync_replaced_versions__readable\(uuid,text,uuid,text,jsonb,uuid\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if deletion_id is null then
    return case when private.sync_access__exists (workspace_id, table_id, row_id)
      then 'live'
    end;
  end if;
  return (
    select case
      when auth.uid () = any (e.previous_writer_ids) or
        auth.uid () = (e.facts ->> 'deleted_by')::uuid then 'participant'
      else 'reader'
    end
    from private.sync_deletion_evidence named
    inner join private.sync_deletion_evidence e on e.deleted_at = named.deleted_at
    where
      named.id = sync_version_access.deletion_id and
      e.table_id = sync_version_access.table_id and
      e.row_id = sync_version_access.row_id and
      e.workspace_id is not distinct from sync_version_access.workspace_id and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  );
end;
$$;

revoke
execute on function private.sync_version_access (uuid, text, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
grant
execute on function private.sync_version_access (uuid, text, uuid, uuid) to authenticated;

/**
 * Erases the kept versions of records whose proof of deletion was erased.
 * Nobody may read them without it, so their content must not stay either. A
 * part of child records goes with the proof of its first record, because one
 * part never mixes records of different people.
 */
create or replace function private.sync_deletion_evidence__erase_versions () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  delete from public.sync_replaced_versions v
  using erased e
  where v.deletion_id = e.id;

  delete from public.sync_replaced_versions v
  using (
    select
      k.id,
      named.workspace_id,
      named.deleted_at,
      c.table_id,
      (k.value -> 0 ->> private.sync_access__key_column (c.table_id))::uuid as row_id
    from public.sync_replaced_versions k
    inner join private.sync_deletion_evidence named on named.id = k.deletion_id
    cross join lateral (select split_part(k.field_name, ':', 2) as table_id) c
    where
      k.field_name like 'children:%' and
      k.workspace_id in (select e.workspace_id from erased e)
  ) part
  inner join erased e on
    e.table_id = part.table_id and
    e.row_id = part.row_id and
    e.workspace_id = part.workspace_id and
    e.deleted_at = part.deleted_at
  where v.id = part.id;
  return null;
end;
$$;

revoke
execute on function private.sync_deletion_evidence__erase_versions ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__sync_deletion_evidence__erase_versions
after delete on private.sync_deletion_evidence referencing old table as erased for each statement
execute function private.sync_deletion_evidence__erase_versions ();

/** Erases the kept versions of a comment once its author deletes it. */
create or replace function private.sync_replaced_versions__erase_comment () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  delete from public.sync_replaced_versions v
  where
    v.table_id = 'comments' and
    v.row_id = new.id and
    v.workspace_id = new.workspace_id and
    v.deletion_id is null;
  return null;
end;
$$;

revoke
execute on function private.sync_replaced_versions__erase_comment ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__comments__erase_replaced_versions
after
update on public.comments for each row when (
  old.deleted_at is null and
  new.deleted_at is not null
)
execute function private.sync_replaced_versions__erase_comment ();

-- In these tables the record itself decides who reads it, so what was kept of
-- one that goes without proof goes with it. Add a trigger for each new table of
-- this kind. `deletion.test.sql` fails for a table without one.
create trigger tr__dashboards__remove_unproven_versions
after delete on public.dashboards referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__data_pages__publish_settings__remove_unproven_versions
after delete on public.data_pages__publish_settings referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__dataset_columns__remove_unproven_versions
after delete on public.dataset_columns referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__remove_unproven_versions
after delete on public.datasets referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__csv_file__remove_unproven_versions
after delete on public.datasets__csv_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__google_sheets__remove_unproven_versions
after delete on public.datasets__google_sheets referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__open_data__remove_unproven_versions
after delete on public.datasets__open_data referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__pdf_file__remove_unproven_versions
after delete on public.datasets__pdf_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__virtual__remove_unproven_versions
after delete on public.datasets__virtual referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__datasets__xlsx_file__remove_unproven_versions
after delete on public.datasets__xlsx_file referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__dexie_dbs__remove_unproven_versions
after delete on public.dexie_dbs referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__maps__remove_unproven_versions
after delete on public.maps referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__tokens__google__remove_unproven_versions
after delete on public.tokens__google referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

create trigger tr__workspace_invites__remove_unproven_versions
after delete on public.workspace_invites referencing old table as removed for each statement
execute function private.sync_replaced_versions__remove_unproven ();

-- Kept versions go with their workspace.
alter table public.sync_replaced_versions
add constraint sync_replaced_versions__workspace_id_fkey foreign key (workspace_id) references public.workspaces (id) on update cascade on delete cascade;

create index sync_replaced_versions__workspace on public.sync_replaced_versions (workspace_id);

/**
 * Files a kept version under the workspace of its record, whatever scope the
 * request named. A record outside every workspace keeps a version without one.
 *
 * The record is read at the moment its version is stored: after an edit and
 * before a delete. A record that an edit moves to another workspace therefore
 * leaves its version with the new one. A version whose record cannot be found
 * keeps the workspace it was given. A deleted comment keeps no version, also
 * when the save that deletes it replaces a newer text.
 */
create or replace function private.sync_replaced_versions__set_workspace () returns trigger language plpgsql security definer
set
  search_path = '' as $$
declare
  v_row jsonb;
begin
  execute format(
    'select to_jsonb(t) from public.%I t where t.%I = $1',
    new.table_id,
    private.sync_access__key_column (new.table_id)
  )
  into v_row
  using new.row_id;
  if new.table_id = 'comments' and v_row ->> 'deleted_at' is not null then
    return null;
  end if;
  if v_row is not null then
    new.workspace_id := private.sync_access__workspace_id (new.table_id, v_row);
  end if;
  return new;
end;
$$;

revoke
execute on function private.sync_replaced_versions__set_workspace ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__sync_replaced_versions__set_workspace before insert on public.sync_replaced_versions for each row
execute function private.sync_replaced_versions__set_workspace ();
