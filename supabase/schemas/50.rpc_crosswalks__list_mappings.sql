/**
 * The mappings of one crosswalk that the caller may read. The web editor
 * uses this query so the layout checks run once for the requested crosswalk.
 * The Data Sources role and dataset visibility match the mapping policy.
 *
 * SECURITY DEFINER to scope the authorization work before reading mappings.
 * The function returns a single JSON array so the caller can read the whole
 * set even when it exceeds the Data API row limit.
 */
create or replace function public.rpc_crosswalks__list_mappings (p_crosswalk_id uuid) returns jsonb language sql stable security definer
set
  search_path = '' as $$
  with authorized_crosswalk as materialized (
    select c.id
    from public.crosswalks c
    where
      c.id = p_crosswalk_id and
      public.util__auth_user_meets_min_app_role (
        c.workspace_id,
        'data_sources'::public.app_type,
        'viewer'::public.role_level
      )
  ), visible_layouts as materialized (
    select l.id
    from authorized_crosswalk c
    join public.crosswalks__layouts l on l.crosswalk_id = c.id
    where public.crosswalks__can_view_layout (l.id)
  )
  select coalesce(jsonb_agg(to_jsonb(m) order by m.id), '[]'::jsonb)
  from public.crosswalks__mappings m
  join visible_layouts l on l.id = m.layout_id
  where m.crosswalk_id = p_crosswalk_id;
$$;

revoke
execute on function public.rpc_crosswalks__list_mappings (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_crosswalks__list_mappings (uuid) to authenticated;
