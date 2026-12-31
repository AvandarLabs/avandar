CREATE INDEX sync_replaced_versions__workspace ON public.sync_replaced_versions USING btree (workspace_id);

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions__workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."sync_replaced_versions" validate constraint "sync_replaced_versions__workspace_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__remove_workspace()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.sync_replaced_versions v
  where v.table_id = 'workspaces' and v.row_id = old.id;
  return null;
end;
$function$
;

CREATE TRIGGER tr__workspaces__remove_replaced_versions AFTER DELETE ON public.workspaces FOR EACH ROW EXECUTE FUNCTION private.sync_replaced_versions__remove_workspace();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_replaced_versions__remove_workspace() from public, anon, authenticated, service_role;
