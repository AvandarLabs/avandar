/**
 * A workspace's address lookups for the current UTC month: what its plan
 * allows, what it has used, and what is left, never below zero. The flow
 * that finds locations shows it before a run.
 *
 * SECURITY DEFINER so a member can read the billing row behind the
 * allowance. Only members of the workspace may call it.
 */
create or replace function public.rpc_workspaces__get_geocoding_allowance (p_workspace_id uuid) returns table (
  monthly_allowance integer,
  used_this_month integer,
  remaining integer
) language plpgsql security definer stable
set
  search_path = '' as $$
declare
  v_allowance integer;
  v_used integer;
begin
  if not public.util__is_workspace_member (p_workspace_id, auth.uid ()) then
    raise exception 'Only a member of this workspace can read its lookup allowance'
      using errcode = '42501', hint = 'workspace_member_required';
  end if;

  v_allowance := public.util__geocoding_monthly_allowance (p_workspace_id);
  v_used := public.workspaces__geocoding_usage__used_this_month (p_workspace_id);

  return query select v_allowance, v_used, greatest(v_allowance - v_used, 0);
end;
$$;

-- `authenticated` only. The function checks membership itself.
revoke
execute on function public.rpc_workspaces__get_geocoding_allowance (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_workspaces__get_geocoding_allowance (uuid) to authenticated;
