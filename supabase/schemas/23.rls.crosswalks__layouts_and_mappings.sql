/**
 * RLS for `crosswalks__layouts` and `crosswalks__mappings`, which follow
 * their datasets the way `crosswalks__datasets` rows do. Requires
 * `21.crosswalks__datasets` and `22.crosswalks__mappings`.
 */
/**
 * Whether the signed-in user may see a crosswalk layout and its mappings:
 * the layout holds no dataset, or one the user can view by the same test
 * the membership policy uses. Read by the layout and mapping SELECT
 * policies, and by `rpc_crosswalks__save` and
 * `rpc_crosswalks__count_hidden_layouts` to find the layouts a caller
 * cannot see.
 *
 * SECURITY DEFINER because "holds no dataset" must count memberships the
 * caller's RLS hides.
 */
create or replace function public.crosswalks__can_view_layout (p_layout_id uuid) returns boolean language sql stable security definer
set
  search_path = '' as $$
  select
    not exists (
      select 1
      from public.crosswalks__datasets cd
      where cd.layout_id = p_layout_id
    ) or
    exists (
      select 1
      from public.crosswalks__datasets cd
      where
        cd.layout_id = p_layout_id and
        public.util__auth_user_can_access_resource (
          'dataset'::public.resource_type,
          cd.dataset_id,
          'viewer'::public.role_level
        )
    );
$$;

revoke
execute on function public.crosswalks__can_view_layout (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
grant
execute on function public.crosswalks__can_view_layout (uuid) to authenticated;

/**
 * The ids of every crosswalk layout the signed-in user may see, in the
 * workspaces they own or where they hold the Data Sources viewer role,
 * the same gate the layout and mapping SELECT policies apply. The
 * mapping SELECT policy reads the ids once per
 * query as a hashed set, rather than asking `crosswalks__can_view_layout`
 * for each mapping row.
 *
 * SECURITY DEFINER for the same reason as `crosswalks__can_view_layout`.
 */
create or replace function public.crosswalks__visible_layout_ids () returns setof uuid language sql stable security definer
set
  search_path = '' as $$
  with caller_workspaces as (
    select wm.workspace_id
    from public.workspace_memberships wm
    where wm.user_id = (select auth.uid ())
    union
    select w.id
    from public.workspaces w
    where w.owner_id = (select auth.uid ())
  ), data_sources_workspaces as materialized (
    select workspace_id
    from caller_workspaces
    where public.util__auth_user_meets_min_app_role (
      workspace_id,
      'data_sources'::public.app_type,
      'viewer'::public.role_level
    )
  )
  select l.id
  from data_sources_workspaces w
  join public.crosswalks c on c.workspace_id = w.workspace_id
  join public.crosswalks__layouts l on l.crosswalk_id = c.id
  where public.crosswalks__can_view_layout (l.id);
$$;

revoke
execute on function public.crosswalks__visible_layout_ids ()
from
  public,
  anon,
  authenticated,
  service_role;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
grant
execute on function public.crosswalks__visible_layout_ids () to authenticated;

-- A viewer never reads the column names or signature of a layout that
-- holds only datasets they cannot open.
create policy "Dataset viewers can select their crosswalk layouts" on public.crosswalks__layouts for
select
  to authenticated using (
    public.util__auth_user_meets_min_app_role (
      public.crosswalks__layouts.workspace_id,
      'data_sources'::public.app_type,
      'viewer'::public.role_level
    ) and
    public.crosswalks__can_view_layout (public.crosswalks__layouts.id)
  );

-- A mapping is visible exactly when its layout is. The visible layouts are
-- read once per query, not once per mapping row.
create policy "Dataset viewers can select their crosswalk mappings" on public.crosswalks__mappings for
select
  to authenticated using (
    public.util__auth_user_meets_min_app_role (
      public.crosswalks__mappings.workspace_id,
      'data_sources'::public.app_type,
      'viewer'::public.role_level
    ) and
    public.crosswalks__mappings.layout_id in (
      select
        public.crosswalks__visible_layout_ids ()
    )
  );
