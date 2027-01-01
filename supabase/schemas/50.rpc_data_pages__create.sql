/**
 * Makes a private page with its first draft, owned by the caller, and returns
 * its id. The page editor calls it when an author creates a page. A null type
 * starts the page as blank.
 */
create or replace function public.rpc_data_pages__create (
  p_workspace_id uuid,
  p_name text,
  p_document jsonb,
  p_page_type public.data_page_type default null
) returns uuid language plpgsql security invoker
set
  search_path = '' as $$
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
$$;

revoke
execute on function public.rpc_data_pages__create (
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
execute on function public.rpc_data_pages__create (
  uuid,
  text,
  jsonb,
  public.data_page_type
) to authenticated;
