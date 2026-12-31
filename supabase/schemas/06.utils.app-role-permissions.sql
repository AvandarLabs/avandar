/** Rank ordering for `role_level`: viewer 1, editor 2, admin 3. */
create or replace function public.util__role_level_rank (p_role public.role_level) returns int language sql immutable as $$
  select case p_role
    when 'viewer' then 1
    when 'editor' then 2
    when 'admin' then 3
  end;
$$;

-- Reached only from inside SECURITY DEFINER bodies, which run as this
-- function's owner, so no Data API role needs EXECUTE.
revoke
execute on function public.util__role_level_rank (public.role_level)
from
  public,
  anon,
  authenticated,
  service_role;

/** Maps a rank back to a `role_level`, or null when the rank is zero. */
create or replace function public.util__rank_to_role_level (p_rank int) returns public.role_level language sql immutable as $$
  select case p_rank
    when 1 then 'viewer'::public.role_level
    when 2 then 'editor'::public.role_level
    when 3 then 'admin'::public.role_level
    else null::public.role_level
  end;
$$;

-- Reached only from inside SECURITY DEFINER bodies, which run as this
-- function's owner, so no Data API role needs EXECUTE.
revoke
execute on function public.util__rank_to_role_level (integer)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a person is a Settings admin (global admin) in a workspace.
 *
 * The `private.util__person_*` functions hold the access rules and take the
 * person to ask about. The public `util__*` helpers apply the same rules to
 * the signed-in person. Clients cannot call the private ones, so nobody can
 * look up what someone else may do.
 *
 * @param p_past What the person was at an earlier time, as
 *   `{is_owner, app_roles: {app: role}}`. Null asks about today. The other
 *   functions here take it too.
 */
create or replace function private.util__person_is_settings_admin (
  p_user_id uuid,
  p_workspace_id uuid,
  p_past jsonb default null
) returns boolean language sql stable
set
  search_path = '' as $$
  select exists (
    select 1
    from public.workspace_memberships wm
    inner join public.role_group_app_roles rgar on
      rgar.role_group_id = wm.role_group_id
    where
      p_past is null and
      wm.workspace_id = p_workspace_id and
      wm.user_id = p_user_id and
      rgar.app = 'settings' and
      rgar.role = 'admin'
  ) or coalesce(p_past #>> '{app_roles,settings}' = 'admin', false);
$$;

revoke
execute on function private.util__person_is_settings_admin (uuid, uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/** Whether the auth user is a Settings admin (global admin) in a workspace. */
create or replace function public.util__is_settings_admin (p_workspace_id uuid) returns boolean language sql security definer stable
set
  search_path = public as $$
  select private.util__person_is_settings_admin (auth.uid (), p_workspace_id);
$$;

-- `authenticated` only: named by `to authenticated` policies, which are
-- evaluated as the calling role, and called directly as an rpc by the
-- signed-in client.
revoke
execute on function public.util__is_settings_admin (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__is_settings_admin (uuid) to authenticated;

/** A person's role level for one app in a workspace, if they have one. */
create or replace function private.util__person_app_role (
  p_user_id uuid,
  p_workspace_id uuid,
  p_app public.app_type,
  p_past jsonb default null
) returns public.role_level language sql stable
set
  search_path = '' as $$
  select (p_past -> 'app_roles' ->> p_app::text)::public.role_level
  where p_past is not null
  union all
  select rgar.role
  from public.workspace_memberships wm
  inner join public.role_group_app_roles rgar on
    rgar.role_group_id = wm.role_group_id
  where
    p_past is null and
    wm.workspace_id = p_workspace_id and
    wm.user_id = p_user_id and
    rgar.app = p_app
  limit 1;
$$;

revoke
execute on function private.util__person_app_role (uuid, uuid, public.app_type, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/** The auth user's role level for one app in a workspace, if they have one. */
create or replace function public.util__get_auth_user_app_role (
  p_workspace_id uuid,
  p_app public.app_type
) returns public.role_level language sql security definer stable
set
  search_path = public as $$
  select private.util__person_app_role (auth.uid (), p_workspace_id, p_app);
$$;

-- Reached only from inside SECURITY DEFINER bodies, which run as this
-- function's owner, so no Data API role needs EXECUTE.
revoke
execute on function public.util__get_auth_user_app_role (uuid, public.app_type)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a person has at least `p_min_role` on `p_app` in the workspace.
 * Workspace owners always satisfy any minimum.
 */
create or replace function private.util__person_meets_min_app_role (
  p_user_id uuid,
  p_workspace_id uuid,
  p_app public.app_type,
  p_min_role public.role_level,
  p_past jsonb default null
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_role public.role_level;
begin
  if p_user_id is null then
    return false;
  end if;

  if (p_past ->> 'is_owner')::boolean or exists (
    select 1
    from public.workspaces w
    where
      p_past is null and
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  ) then
    return true;
  end if;

  v_role := private.util__person_app_role (
    p_user_id, p_workspace_id, p_app, p_past
  );

  if v_role is null then
    return false;
  end if;

  return public.util__role_level_rank (v_role) >=
    public.util__role_level_rank (p_min_role);
end;
$$;

revoke
execute on function private.util__person_meets_min_app_role (
  uuid,
  uuid,
  public.app_type,
  public.role_level,
  jsonb
)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether the auth user has at least `p_min_role` on `p_app` in the workspace.
 */
create or replace function public.util__auth_user_meets_min_app_role (
  p_workspace_id uuid,
  p_app public.app_type,
  p_min_role public.role_level
) returns boolean language sql security definer stable
set
  search_path = public as $$
  select private.util__person_meets_min_app_role (
    auth.uid (), p_workspace_id, p_app, p_min_role
  );
$$;

-- `authenticated` (and `service_role` where it writes) because the
-- SECURITY INVOKER trigger that calls this runs as whoever ran the
-- statement, so that role needs EXECUTE on the callee as well.
revoke
execute on function public.util__auth_user_meets_min_app_role (
  uuid,
  public.app_type,
  public.role_level
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_meets_min_app_role (
  uuid,
  public.app_type,
  public.role_level
) to authenticated;

/**
 * Whether a person may manage workspace-level settings. The workspace owner
 * and any Settings (global) admin may.
 */
create or replace function private.util__person_can_manage_workspace_settings (
  p_user_id uuid,
  p_workspace_id uuid,
  p_past jsonb default null
) returns boolean language sql stable
set
  search_path = '' as $$
  select exists (
    select 1
    from public.workspaces w
    where
      p_past is null and
      w.id = p_workspace_id and
      w.owner_id = p_user_id
  )
  or coalesce((p_past ->> 'is_owner')::boolean, false)
  or private.util__person_is_settings_admin (
    p_user_id, p_workspace_id, p_past
  );
$$;

revoke
execute on function private.util__person_can_manage_workspace_settings (uuid, uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/** Whether the auth user may manage workspace-level settings. */
create or replace function public.util__can_manage_workspace_settings (p_workspace_id uuid) returns boolean language sql security definer stable
set
  search_path = public as $$
  select private.util__person_can_manage_workspace_settings (
    auth.uid (), p_workspace_id
  );
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__can_manage_workspace_settings (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__can_manage_workspace_settings (uuid) to authenticated;
