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

CREATE OR REPLACE FUNCTION public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_data_page_id uuid := gen_random_uuid();
  v_profile_id uuid;
begin
  select up.id
  into v_profile_id
  from public.user_profiles up
  where up.user_id = (select auth.uid()) and up.workspace_id = p_workspace_id;

  if v_profile_id is null then
    raise exception 'You cannot create pages in this workspace'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
  values (v_data_page_id, p_workspace_id, (select auth.uid()), v_profile_id, btrim(p_name), '{}'::jsonb);

  insert into public.data_pages__drafts (data_page_id, document, revision)
  values (v_data_page_id, p_document, 1);

  return v_data_page_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_data_page_id uuid := gen_random_uuid();
  v_source public.data_pages%rowtype;
  v_profile_id uuid;
  v_can_copy boolean;
  v_has_draft boolean;
  v_settings jsonb;
begin
  if not (
    public.util__auth_user_can_update_resource ('data_page'::public.resource_type, p_source_data_page_id) and
    public.util__auth_user_may_select_data_page (p_source_data_page_id) and
    public.data_pages__auth_user_has_draft_grant (p_source_data_page_id)
  ) then
    raise exception 'You cannot copy this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  -- Keep the source and its cascading settings alive until the copy commits.
  -- SHARE also orders first drafts and config saves, while allowing copies to
  -- read the same source together.
  select p.*
  into v_source
  from public.data_pages p
  where p.id = p_source_data_page_id
  for share;

  if not found then
    raise exception 'You cannot copy this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  -- Recheck access after waiting, and read private source data in that same
  -- snapshot. Later revocation must not silently remove part of the copy.
  select
    public.util__auth_user_can_update_resource ('data_page'::public.resource_type, p.id) and
    public.util__auth_user_may_select_data_page (p.id) and
    public.data_pages__auth_user_has_draft_grant (p.id),
    exists (select 1 from public.data_pages__drafts d where d.data_page_id = p.id),
    s.settings
  into v_can_copy, v_has_draft, v_settings
  from public.data_pages p
  left join public.data_pages__publish_settings s on s.data_page_id = p.id
  where p.id = p_source_data_page_id;

  if not found or v_can_copy is not true then
    raise exception 'You cannot copy this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  if p_document is null and v_has_draft then
    raise exception 'This page is in a newer format'
      using errcode = 'check_violation', hint = 'data_page_has_draft';
  end if;

  select up.id
  into v_profile_id
  from public.user_profiles up
  where up.user_id = (select auth.uid()) and up.workspace_id = v_source.workspace_id;

  if v_profile_id is null then
    raise exception 'You cannot create pages in this workspace'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  insert into public.data_pages (
    id, workspace_id, owner_id, owner_profile_id, name, description, is_restricted, config
  )
  values (
    v_data_page_id, v_source.workspace_id, (select auth.uid()), v_profile_id, btrim(p_name),
    v_source.description, v_source.is_restricted,
    case when p_document is null then v_source.config else '{}'::jsonb end
  );

  if p_document is not null then
    insert into public.data_pages__drafts (data_page_id, document, revision)
    values (v_data_page_id, p_document, 1);
  end if;

  if v_settings is not null then
    insert into public.data_pages__publish_settings (data_page_id, settings)
    values (v_data_page_id, v_settings);
  end if;

  return v_data_page_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_revision bigint;
  v_title text := btrim(p_document -> 'header' ->> 'title');
  v_rename_required boolean;
begin
  if not (
    public.util__auth_user_can_update_resource ('data_page'::public.resource_type, p_data_page_id) and
    public.util__auth_user_may_select_data_page (p_data_page_id) and
    public.data_pages__auth_user_has_draft_grant (p_data_page_id)
  ) then
    raise exception 'You cannot edit this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  -- Always lock the page before its draft. A stale first insert also locks
  -- the page in its trigger before waiting on the draft's unique key.
  select
    p.visibility = 'draft'::public.data_page_visibility and
    p.snapshot_transition_kind is null and
    v_title <> '' and
    p.name is distinct from v_title
  into v_rename_required
  from public.data_pages p
  where p.id = p_data_page_id
  for no key update;

  if not found then
    raise exception 'You cannot edit this page'
      using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
  end if;

  if p_expected_revision = 0 then
    insert into public.data_pages__drafts as d (data_page_id, document, revision)
    values (p_data_page_id, p_document, 1)
    on conflict (data_page_id) do nothing
    returning d.revision into v_revision;
  else
    update public.data_pages__drafts d
    set document = p_document, revision = d.revision + 1
    where d.data_page_id = p_data_page_id and d.revision = p_expected_revision
    returning d.revision into v_revision;
  end if;

  if v_revision is null then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;

  if v_rename_required then
    update public.data_pages p
    set name = v_title
    where p.id = p_data_page_id;

    -- Access can change after the draft write. A required rename must succeed
    -- with it, or the exception rolls back the draft as well.
    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  end if;

  return v_revision;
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
revoke all privileges on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb) to "authenticated";
revoke all privileges on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb) to "authenticated";
revoke all privileges on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb) to "authenticated";
