set check_function_bodies = off;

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

  if p_document is null and
    exists (select 1 from public.data_pages__drafts d where d.data_page_id = p_source_data_page_id) then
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

  insert into public.data_pages__publish_settings (data_page_id, settings)
  select v_data_page_id, s.settings
  from public.data_pages__publish_settings s
  where s.data_page_id = p_source_data_page_id;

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
  perform 1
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

  update public.data_pages p
  set name = v_title
  where
    p.id = p_data_page_id and
    p.visibility = 'draft'::public.data_page_visibility and
    p.snapshot_transition_kind is null and
    v_title <> '' and
    p.name is distinct from v_title;

  return v_revision;
end;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create_copy(p_source_data_page_id uuid, p_name text, p_document jsonb) to "authenticated";
revoke all privileges on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__create(p_workspace_id uuid, p_name text, p_document jsonb) to "authenticated";
revoke all privileges on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_data_pages__save_draft(p_data_page_id uuid, p_expected_revision bigint, p_document jsonb) to "authenticated";
