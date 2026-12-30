  create table "public"."data_pages__drafts" (
    "data_page_id" uuid not null,
    "document" jsonb not null,
    "revision" bigint not null,
    "original_config" jsonb,
    "updated_at" timestamp with time zone not null default now(),
    "updated_by" uuid
      );


alter table "public"."data_pages__drafts" enable row level security;

CREATE UNIQUE INDEX data_pages__drafts_pkey ON public.data_pages__drafts USING btree (data_page_id);

alter table "public"."data_pages__drafts" add constraint "data_pages__drafts_pkey" PRIMARY KEY using index "data_pages__drafts_pkey";

alter table "public"."data_pages__drafts" add constraint "data_pages__drafts_data_page_id_fkey" FOREIGN KEY (data_page_id) REFERENCES public.data_pages(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "public"."data_pages__drafts" validate constraint "data_pages__drafts_data_page_id_fkey";

alter table "public"."data_pages__drafts" add constraint "data_pages__drafts_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE SET NULL not valid;

alter table "public"."data_pages__drafts" validate constraint "data_pages__drafts_updated_by_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.data_pages__auth_user_has_draft_grant(p_data_page_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.data_pages p
    where
      p.id = p_data_page_id and
      (select auth.uid()) is not null and
      (
        p.owner_id = (select auth.uid()) or
        public.util__can_manage_workspace_settings(p.workspace_id) or
        public.util__auth_user_has_resource_share(
          'data_page'::public.resource_type,
          p.id,
          p.workspace_id,
          'data_pages'::public.app_type
        )
      )
  );
$function$
;

CREATE OR REPLACE FUNCTION public.data_pages__drafts__guard_revision()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Deleting an account clears its name from the rows it saved.
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and
    new.updated_by is null and
    new.data_page_id = old.data_page_id and
    new.revision = old.revision and
    new.document = old.document and
    new.original_config is not distinct from old.original_config and
    new.updated_at = old.updated_at then
    return new;
  end if;

  if jsonb_typeof(new.document) is distinct from 'object' then
    raise exception 'A page draft must be a JSON object'
      using errcode = 'invalid_parameter_value', hint = 'invalid_draft_document';
  end if;

  if (tg_op = 'INSERT' and new.revision is distinct from 1) or
    (
      tg_op = 'UPDATE' and
      (new.data_page_id <> old.data_page_id or new.revision is distinct from old.revision + 1)
    ) then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;

  if tg_op = 'INSERT' then
    -- Serialize the first draft with saves to the same page. At READ COMMITTED
    -- a prior config write supplies the latest content. A later one waits for
    -- the draft to commit before its trigger checks for the draft.
    select nullif(p.config, '{}'::jsonb)
    into new.original_config
    from public.data_pages p
    where p.id = new.data_page_id
    for no key update;

    -- The page's update policy can hide a row during deletion. Do not mistake
    -- an inaccessible config for an empty one.
    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  else
    new.original_config := old.original_config;
  end if;

  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.data_pages__keep_config_with_draft()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.config is distinct from old.config and
    new.config <> '{}'::jsonb and
    exists (select 1 from public.data_pages__drafts d where d.data_page_id = new.id) then
    raise exception 'This page is in a newer format'
      using errcode = 'check_violation', hint = 'data_page_has_draft';
  end if;
  return new;
end;
$function$
;

grant insert on table "public"."data_pages__drafts" to "authenticated";

grant select on table "public"."data_pages__drafts" to "authenticated";

grant update on table "public"."data_pages__drafts" to "authenticated";

grant delete on table "public"."data_pages__drafts" to "service_role";

grant insert on table "public"."data_pages__drafts" to "service_role";

grant select on table "public"."data_pages__drafts" to "service_role";

grant update on table "public"."data_pages__drafts" to "service_role";


  create policy "People who can edit a page can add its draft"
  on "public"."data_pages__drafts"
  as permissive
  for insert
  to authenticated
with check ((public.util__auth_user_can_update_resource('data_page'::public.resource_type, data_page_id) AND public.util__auth_user_may_select_data_page(data_page_id) AND public.data_pages__auth_user_has_draft_grant(data_page_id)));



  create policy "People who can edit a page can change its draft"
  on "public"."data_pages__drafts"
  as permissive
  for update
  to authenticated
using ((public.util__auth_user_can_update_resource('data_page'::public.resource_type, data_page_id) AND public.util__auth_user_may_select_data_page(data_page_id) AND public.data_pages__auth_user_has_draft_grant(data_page_id)))
with check ((public.util__auth_user_can_update_resource('data_page'::public.resource_type, data_page_id) AND public.util__auth_user_may_select_data_page(data_page_id) AND public.data_pages__auth_user_has_draft_grant(data_page_id)));



  create policy "People who can edit a page can read its draft"
  on "public"."data_pages__drafts"
  as permissive
  for select
  to authenticated
using ((public.util__auth_user_can_update_resource('data_page'::public.resource_type, data_page_id) AND public.util__auth_user_may_select_data_page(data_page_id) AND public.data_pages__auth_user_has_draft_grant(data_page_id)));


CREATE TRIGGER tr__data_pages__keep_config_with_draft BEFORE UPDATE OF config ON public.data_pages FOR EACH ROW EXECUTE FUNCTION public.data_pages__keep_config_with_draft();

CREATE TRIGGER tr__data_pages__drafts__guard_revision BEFORE INSERT OR UPDATE ON public.data_pages__drafts FOR EACH ROW EXECUTE FUNCTION public.data_pages__drafts__guard_revision();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.data_pages__auth_user_has_draft_grant(p_data_page_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.data_pages__auth_user_has_draft_grant(p_data_page_id uuid) to "authenticated";
revoke all privileges on function public.data_pages__drafts__guard_revision() from public, anon, authenticated, service_role;
revoke all privileges on function public.data_pages__keep_config_with_draft() from public, anon, authenticated, service_role;
