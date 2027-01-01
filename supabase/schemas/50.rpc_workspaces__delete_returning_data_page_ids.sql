/**
 * Deletes a workspace and returns the page IDs for its draft picture sweep.
 * The files live in Storage under page IDs only, so the admin caller needs
 * those IDs after the database cascade commits.
 */
create or replace function public.rpc_workspaces__delete_returning_data_page_ids (p_workspace_id uuid) returns uuid[] language plpgsql security invoker
set
  search_path = '' as $$
declare
  v_data_page_ids uuid[];
begin
  -- Creating a page takes a foreign key lock on its workspace. Wait for any
  -- earlier inserts and keep later ones from committing before the cascade.
  perform 1 from public.workspaces w where w.id = p_workspace_id for update;

  if not found then
    return '{}'::uuid[];
  end if;

  select coalesce(array_agg(p.id order by p.id), '{}'::uuid[]) into v_data_page_ids
  from public.data_pages p
  where p.workspace_id = p_workspace_id;

  delete from public.workspaces w where w.id = p_workspace_id;

  return v_data_page_ids;
end;
$$;

revoke
execute on function public.rpc_workspaces__delete_returning_data_page_ids (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_workspaces__delete_returning_data_page_ids (uuid) to service_role;
