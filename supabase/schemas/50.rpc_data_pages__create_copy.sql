/**
 * Copies a page into a new private page owned by the caller, in one step, and
 * returns its id. The editor uses this to keep a conflicting version. Its
 * content, publish settings, and restriction come along or nothing is made.
 * Pictures are files, which the caller copies afterwards.
 *
 * `p_document` is the copy's content. Null copies `config` for an old-format
 * page without a draft. A null type keeps the source page's type.
 */
create or replace function public.rpc_data_pages__create_copy (
  p_source_data_page_id uuid,
  p_name text,
  p_document jsonb default null,
  p_page_type public.data_page_type default null
) returns uuid language plpgsql security invoker
set
  search_path = '' as $$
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
$$;

revoke
execute on function public.rpc_data_pages__create_copy (
  uuid,
  text,
  jsonb,
  public.data_page_type
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_data_pages__create_copy (
  uuid,
  text,
  jsonb,
  public.data_page_type
) to authenticated;
