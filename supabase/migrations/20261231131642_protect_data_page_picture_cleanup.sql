set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.data_pages__guard_draft_picture_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_page_id uuid := public.util__data_page_picture_page_id(old.name);
  v_transition public.data_page_snapshot_transition_kind;
  v_document jsonb;
begin
  -- Draft saves and deletion claims lock the page before its draft.
  select p.snapshot_transition_kind into v_transition
  from public.data_pages p
  where p.id = v_page_id
  for share;

  if not found or v_transition = 'delete' then
    -- Workspace deletion removes the page first. A claimed page deletion
    -- instead clears its pictures before removing the row.
    return old;
  end if;

  select d.document into v_document
  from public.data_pages__drafts d
  where d.data_page_id = v_page_id
  for share;

  -- Look for the exact JSON string even in a document from a newer editor.
  if strpos(v_document::text, to_jsonb(split_part(old.name, '/', 2))::text) > 0 then
    return null;
  end if;

  return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_workspaces__delete_returning_data_page_ids(p_workspace_id uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.data_pages__guard_draft_picture_delete() from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_workspaces__delete_returning_data_page_ids(p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_workspaces__delete_returning_data_page_ids(p_workspace_id uuid) to "service_role";
