create type "public"."data_page_type" as enum ('blank', 'dashboard', 'article', 'wrapup', 'donor_report');

drop function if exists "public"."rpc_data_pages__create"(p_workspace_id uuid, p_name text, p_document jsonb);

drop function if exists "public"."rpc_data_pages__create_copy"(p_source_data_page_id uuid, p_name text, p_document jsonb);

drop function if exists "public"."rpc_data_pages__save_draft"(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb);

alter table "public"."data_pages" add column "page_type" public.data_page_type not null default 'dashboard'::public.data_page_type;

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb, p_page_type public.data_page_type DEFAULT NULL::public.data_page_type)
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

  insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config, page_type)
  values (
    v_data_page_id, p_workspace_id, (select auth.uid()), v_profile_id, btrim(p_name), '{}'::jsonb,
    coalesce(p_page_type, 'blank'::public.data_page_type)
  );

  insert into public.data_pages__drafts (data_page_id, document, revision)
  values (v_data_page_id, p_document, 1);

  return v_data_page_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb DEFAULT NULL::jsonb, p_page_type public.data_page_type DEFAULT NULL::public.data_page_type)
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
    id, workspace_id, owner_id, owner_profile_id, name, description, is_restricted, config, page_type
  )
  values (
    v_data_page_id, v_source.workspace_id, (select auth.uid()), v_profile_id, btrim(p_name),
    v_source.description, v_source.is_restricted,
    case when p_document is null then v_source.config else '{}'::jsonb end,
    coalesce(p_page_type, v_source.page_type)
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

CREATE OR REPLACE FUNCTION public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb, p_page_type public.data_page_type DEFAULT NULL::public.data_page_type)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_revision bigint;
  v_title text := btrim(p_document -> 'header' ->> 'title');
  v_rename_required boolean;
  v_type_change_required boolean;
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
    p.name is distinct from v_title,
    p_page_type is not null and
    p.snapshot_transition_kind is null and
    p.page_type <> p_page_type
  into v_rename_required, v_type_change_required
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

  if v_type_change_required then
    update public.data_pages p
    set page_type = p_page_type
    where p.id = p_data_page_id;

    if not found then
      raise exception 'You cannot edit this page'
        using errcode = 'insufficient_privilege', hint = 'data_page_not_editable';
    end if;
  end if;

  return v_revision;
end;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb, p_page_type data_page_type) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb, p_page_type data_page_type) to "authenticated";
revoke all privileges on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb, p_page_type data_page_type) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb, p_page_type data_page_type) to "authenticated";
revoke all privileges on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb, p_page_type data_page_type) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb, p_page_type data_page_type) to "authenticated";
