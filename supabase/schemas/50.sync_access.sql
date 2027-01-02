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
