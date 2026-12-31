set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_workspaces__get_missing_source_reasons(p_workspace_id uuid, p_dataset_ids uuid[], p_map_ids uuid[])
 RETURNS TABLE(source_id uuid, reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_workspaces__get_missing_source_reasons(p_workspace_id uuid, p_dataset_ids uuid[], p_map_ids uuid[]) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_workspaces__get_missing_source_reasons(p_workspace_id uuid, p_dataset_ids uuid[], p_map_ids uuid[]) to "authenticated";
