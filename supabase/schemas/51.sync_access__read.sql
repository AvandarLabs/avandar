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
