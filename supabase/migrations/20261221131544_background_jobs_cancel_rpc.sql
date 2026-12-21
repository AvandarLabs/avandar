set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_background_jobs__cancel(p_job_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid;
  v_created_by uuid;
  v_workspace_id uuid;
  v_dataset_id uuid;
  v_is_allowed boolean;
begin
  v_user_id := auth.uid ();

  -- Read without a lock: the caller has not been authorized yet.
  select j.created_by, j.workspace_id, j.dataset_id
  into v_created_by, v_workspace_id, v_dataset_id
  from public.background_jobs j
  where j.id = p_job_id;

  -- Short-circuit non-members and missing jobs before dataset permission
  -- helpers run, so zero-workspace callers get the same refusal.
  if
    v_created_by is null or
    v_user_id is null or
    not public.util__is_workspace_member (v_workspace_id, v_user_id)
  then
    raise exception 'Only the person who started a job or an editor of its dataset can cancel it'
      using errcode = '42501', hint = 'cancel_not_allowed';
  end if;

  v_is_allowed :=
    v_created_by = v_user_id or
    (
      v_dataset_id is not null and
      public.util__auth_user_may_select_dataset (v_dataset_id) and
      public.util__auth_user_can_access_resource (
        'dataset'::public.resource_type,
        v_dataset_id,
        'editor'::public.role_level
      )
    );

  if not coalesce(v_is_allowed, false) then
    raise exception 'Only the person who started a job or an editor of its dataset can cancel it'
      using errcode = '42501', hint = 'cancel_not_allowed';
  end if;

  update public.background_jobs j
  set
    status = 'cancelled',
    finished_at = clock_timestamp()
  where
    j.id = p_job_id and
    j.status in ('queued', 'running');

  if found then
    delete from public.background_jobs__payloads p
    where p.job_id = p_job_id;
  end if;
end;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_background_jobs__cancel(p_job_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_background_jobs__cancel(p_job_id uuid) to "authenticated";
