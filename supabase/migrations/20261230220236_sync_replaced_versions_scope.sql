drop trigger if exists "tr__workspaces__remove_replaced_versions" on "public"."workspaces";

drop function if exists "private"."sync_replaced_versions__remove_workspace"();

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__set_workspace()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if v_row is not null then
    new.workspace_id := private.sync_access__workspace_id (new.table_id, v_row);
  end if;
  return new;
end;
$function$
;

CREATE TRIGGER tr__sync_replaced_versions__set_workspace BEFORE INSERT ON public.sync_replaced_versions FOR EACH ROW EXECUTE FUNCTION private.sync_replaced_versions__set_workspace();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_replaced_versions__set_workspace() from public, anon, authenticated, service_role;
