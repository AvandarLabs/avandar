/**
 * For datasets and maps the caller cannot read, says whether each one exists
 * in the workspace but is not shared with them, or is gone. A page uses it to
 * tell its author why a block has no data. It returns no name and no content,
 * and treats a source of another workspace as gone.
 */
create or replace function public.rpc_workspaces__get_missing_source_reasons (
  p_workspace_id uuid,
  p_dataset_ids uuid[],
  p_map_ids uuid[]
) returns table (source_id uuid, reason text) language plpgsql security definer stable
set
  search_path = '' as $$
begin
  if not public.util__is_workspace_member (p_workspace_id, (select auth.uid())) then
    raise exception 'Not a member of this workspace'
      using errcode = '42501', hint = 'workspace_member_required';
  end if;

  return query
    select ids.id, case when d.id is null then 'deleted' else 'restricted' end
    from unnest(p_dataset_ids) as ids (id)
    left join public.datasets d
      on d.id = ids.id and d.workspace_id = p_workspace_id
    union all
    select ids.id, case when m.id is null then 'deleted' else 'restricted' end
    from unnest(p_map_ids) as ids (id)
    left join public.maps m
      on m.id = ids.id and m.workspace_id = p_workspace_id;
end;
$$;

revoke
execute on function public.rpc_workspaces__get_missing_source_reasons (uuid, uuid[], uuid[])
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_workspaces__get_missing_source_reasons (uuid, uuid[], uuid[]) to authenticated;
