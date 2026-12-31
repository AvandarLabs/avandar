/** Distinct `user_groups` ids the auth user belongs to in this workspace. */
create or replace function public.util__get_auth_user_user_group_ids (p_workspace_id uuid) returns uuid[] language sql security definer stable
set
  search_path = public as $$
  select coalesce(
    array_agg(distinct ugm.user_group_id),
    '{}'::uuid[]
  )
  from public.user_group_memberships ugm
  inner join public.user_groups ug on ug.id = ugm.user_group_id
  where ugm.user_id = auth.uid () and ug.workspace_id = p_workspace_id;
$$;

-- No caller anywhere: no policy, no function body, no client. Revoked
-- rather than dropped, because whether the helper is still wanted is a
-- product question, not a privilege one.
revoke
execute on function public.util__get_auth_user_user_group_ids (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether any share on this resource grants a principal other than its owner.
 *
 * `principal_type <> 'user'` is what catches workspace and user_group
 * principals: workspace shares carry a NULL `principal_id` by convention, so
 * comparing `principal_id` alone would miss them. `is distinct from` keeps a
 * NULL `principal_id` on a user-type row from evaluating to NULL and silently
 * dropping that row.
 *
 * Deliberately ignores `requires_app_access`. A group share that currently
 * reaches nobody is still an expressed intent to share, so the resource is not
 * private.
 *
 * Takes the owner id from the caller rather than looking it up, because the
 * RLS-hot callers already hold it and this runs per row.
 *
 * @param p_owner_id The resource's owner, supplied by the caller.
 * @returns True when at least one non-owner share row exists.
 */
create or replace function public.util__has_non_owner_share (
  p_resource_type public.resource_type,
  p_resource_id uuid,
  p_workspace_id uuid,
  p_owner_id uuid
) returns boolean language sql security definer stable
set
  search_path = public as $$
  select exists (
    select 1
    from public.resource_shares rs
    where
      rs.resource_type = p_resource_type and
      rs.resource_id = p_resource_id and
      rs.workspace_id = p_workspace_id and
      (
        rs.principal_type <> 'user'::public.share_principal_type or
        rs.principal_id is distinct from p_owner_id
      )
  );
$$;

revoke
execute on function public.util__has_non_owner_share (public.resource_type, uuid, uuid, uuid)
from
  public,
  anon,
  authenticated;

/**
 * Whether a resource is private to its owner: restricted, with no share
 * granting any principal other than the owner.
 *
 * Resource-type generic, so it knows nothing about publication. A dashboard can
 * be `is_public` while restricted with no shares, which is world-readable and
 * emphatically not private; callers that care must compose this with their own
 * visibility condition.
 *
 * Prefer `util__has_non_owner_share` directly when you already hold the row's
 * `owner_id` and `is_restricted`, to avoid this function's extra lookup.
 *
 * @returns True when only the owner has been granted access. False when the
 *   resource does not exist.
 */
create or replace function public.util__is_resource_private_to_owner (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns boolean language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_owner_id uuid;
  v_workspace_id uuid;
  v_is_restricted boolean;
begin
  if p_resource_type = 'dashboard' then
    select
      d.owner_id,
      d.workspace_id,
      coalesce(d.is_restricted, false)
    into v_owner_id, v_workspace_id, v_is_restricted
    from public.dashboards d
    where
      d.id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    select
      ds.owner_id,
      ds.workspace_id,
      coalesce(ds.is_restricted, false)
    into v_owner_id, v_workspace_id, v_is_restricted
    from public.datasets ds
    where
      ds.id = p_resource_id;
  elsif p_resource_type = 'map' then
    select
      m.owner_id,
      m.workspace_id,
      coalesce(m.is_restricted, false)
    into v_owner_id, v_workspace_id, v_is_restricted
    from public.maps m
    where
      m.id = p_resource_id;
  else
    return false;
  end if;

  if v_owner_id is null then
    return false;
  end if;

  if not v_is_restricted then
    return false;
  end if;

  return not public.util__has_non_owner_share (
    p_resource_type,
    p_resource_id,
    v_workspace_id,
    v_owner_id
  );
end;
$$;

revoke
execute on function public.util__is_resource_private_to_owner (public.resource_type, uuid)
from
  public,
  anon,
  authenticated;

/** App catalog entry for a resource type. */
create or replace function public.util__resource_type_to_app_type (p_resource_type public.resource_type) returns public.app_type language sql immutable
set
  search_path = public as $$
  select case p_resource_type
    when 'dashboard'::public.resource_type then 'dashboards'::public.app_type
    when 'dataset'::public.resource_type then 'data_sources'::public.app_type
    when 'map'::public.resource_type then 'gis'::public.app_type
  end;
$$;

-- Reached only from inside SECURITY DEFINER bodies, which run as this
-- function's owner, so no Data API role needs EXECUTE.
revoke
execute on function public.util__resource_type_to_app_type (public.resource_type)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Everything about a dataset, dashboard or map that decides who may read it.
 *
 * Returns ids, roles and flags only, never a name or content. The rules below
 * take these facts as an argument, so they give the same answer for a live
 * resource and for the stored facts of one that was deleted.
 *
 * Facts about an earlier time carry `past`, which the role rules take as
 * `p_past`.
 *
 * @returns JSONB object `{workspace_id, owner_id, is_restricted, is_public,
 *   is_draft, shares}`, or null when the resource does not exist.
 */
create or replace function private.util__resource_access_facts (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns jsonb language plpgsql stable
set
  search_path = '' as $$
declare
  v_facts jsonb;
begin
  if p_resource_type = 'dashboard' then
    select jsonb_build_object(
      'workspace_id', d.workspace_id,
      'owner_id', d.owner_id,
      'is_restricted', coalesce(d.is_restricted, false),
      'is_public', coalesce(d.is_public, false),
      'is_draft', d.visibility = 'draft'
    )
    into v_facts
    from public.dashboards d
    where d.id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    select jsonb_build_object(
      'workspace_id', ds.workspace_id,
      'owner_id', ds.owner_id,
      'is_restricted', coalesce(ds.is_restricted, false),
      'is_public', false,
      'is_draft', false
    )
    into v_facts
    from public.datasets ds
    where ds.id = p_resource_id;
  elsif p_resource_type = 'map' then
    select jsonb_build_object(
      'workspace_id', m.workspace_id,
      'owner_id', m.owner_id,
      'is_restricted', coalesce(m.is_restricted, false),
      'is_public', false,
      'is_draft', false
    )
    into v_facts
    from public.maps m
    where m.id = p_resource_id;
  end if;

  if v_facts is null then
    return null;
  end if;

  return v_facts || jsonb_build_object('shares', (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'principal_type', rs.principal_type,
          'principal_id', rs.principal_id,
          'role', rs.role,
          'requires_app_access', rs.requires_app_access
        )
      ),
      '[]'::jsonb
    )
    from public.resource_shares rs
    where
      rs.resource_type = p_resource_type and
      rs.resource_id = p_resource_id and
      rs.workspace_id = (v_facts ->> 'workspace_id')::uuid
  ));
end;
$$;

revoke
execute on function private.util__resource_access_facts (public.resource_type, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The highest rank any share gives a person on a resource, or 0 for none.
 *
 * A share reaches the person directly, through the whole workspace, or
 * through one of their groups in that workspace. A group share carrying
 * `requires_app_access` also needs any role on the resource's app.
 *
 * @param p_facts Facts from `private.util__resource_access_facts`.
 */
create or replace function private.util__person_share_rank (
  p_user_id uuid,
  p_resource_type public.resource_type,
  p_facts jsonb
) returns int language sql stable
set
  search_path = '' as $$
  select coalesce(
    max(public.util__role_level_rank ((share ->> 'role')::public.role_level)),
    0
  )
  from jsonb_array_elements(p_facts -> 'shares') share
  where
    share ->> 'principal_type' = 'workspace' or
    (
      share ->> 'principal_type' = 'user' and
      (share ->> 'principal_id')::uuid = p_user_id
    ) or
    (
      share ->> 'principal_type' = 'user_group' and
      exists (
        select 1
        from public.user_group_memberships ugm
        inner join public.user_groups ug on ug.id = ugm.user_group_id
        where
          ugm.user_group_id = (share ->> 'principal_id')::uuid and
          ugm.user_id = p_user_id and
          ug.workspace_id = (p_facts ->> 'workspace_id')::uuid
      ) and
      (
        not (share ->> 'requires_app_access')::boolean or
        private.util__person_app_role (
          p_user_id,
          (p_facts ->> 'workspace_id')::uuid,
          public.util__resource_type_to_app_type (p_resource_type),
          p_facts -> 'past'
        ) is not null
      )
    );
$$;

revoke
execute on function private.util__person_share_rank (uuid, public.resource_type, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * A person's effective role on a resource.
 *
 * Most paths merge several independent grants (direct/group/workspace shares,
 * and optionally the user's app role on this resource's app). Each grant is
 * converted with util__role_level_rank (viewer=1, editor=2, admin=3); the
 * function keeps the single largest rank and maps it back with
 * util__rank_to_role_level. So "highest role_level" means the strongest of
 * those candidates, not "most roles" or "first match".
 *
 * Short-circuits (no merge with shares):
 * - Resource owner -> admin.
 * - Settings (global) admin in the workspace -> admin, UNLESS the resource is
 *   private to its owner (restricted with zero non-owner shares) and not a
 *   public dashboard.
 *
 * Examples (non-owner, non-settings-admin):
 * - Workspace share viewer + app role editor -> editor.
 * - Direct user share admin + app role viewer -> admin (ranks 3 vs 1).
 * - Only workspace share viewer, resource is_restricted, no other grant ->
 *   viewer.
 * - Group share editor + requires_app_access=true, user has no app role on the
 *   resource's app -> that candidate is dropped; the merge proceeds without it.
 *
 * After owner and settings-admin short-circuits, every other grant path
 * requires a `workspace_memberships` row for this resource's workspace so
 * shares and app roles cannot expose workspace data to unrelated users.
 * Public dashboard read remains handled in RLS (`is_public`), not here.
 *
 * @param p_facts Facts from `private.util__resource_access_facts`.
 * @returns Merged role_level, or null when no candidate grants access.
 */
create or replace function private.util__person_resource_role (
  p_user_id uuid,
  p_resource_type public.resource_type,
  p_facts jsonb
) returns public.role_level language plpgsql stable
set
  search_path = '' as $$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
  v_owner_id uuid := p_facts ->> 'owner_id';
  v_is_restricted boolean := p_facts ->> 'is_restricted';
  v_max_rank int;
begin
  if p_user_id is null or v_workspace_id is null then
    return null;
  end if;

  if v_owner_id = p_user_id then
    return 'admin';
  end if;

  -- Settings Admins are admin on everything in this workspace EXCEPT resources
  -- their owner has kept private (restricted, zero non-owner shares). Mirrors
  -- Google Drive: an org admin cannot read an employee's private document.
  --
  -- Public dashboards are never private however `is_restricted` is set, because
  -- the anon policy already exposes them; excluding them here keeps an admin's
  -- edit rights on a dashboard the whole internet can read.
  --
  -- Repeats the predicate of util__has_non_owner_share over shares already in
  -- scope, because RLS calls this function per row.
  if private.util__person_is_settings_admin (
    p_user_id, v_workspace_id, p_facts -> 'past'
  ) and (
    (p_facts ->> 'is_public')::boolean or
    not v_is_restricted or
    exists (
      select 1
      from jsonb_array_elements(p_facts -> 'shares') share
      where
        share ->> 'principal_type' <> 'user' or
        (share ->> 'principal_id')::uuid is distinct from v_owner_id
    )
  ) then
    return 'admin';
  end if;

  -- Shares and app-role grants never apply to users who are not workspace
  -- members (prevents workspace-wide or direct shares from opening rows to
  -- arbitrary authenticated users). Owner and settings-admin paths above
  -- already returned.
  if not public.util__is_workspace_member (v_workspace_id, p_user_id) then
    return null;
  end if;

  v_max_rank := private.util__person_share_rank (
    p_user_id, p_resource_type, p_facts
  );

  if not v_is_restricted then
    v_max_rank := greatest(
      v_max_rank,
      public.util__role_level_rank (
        private.util__person_app_role (
          p_user_id,
          v_workspace_id,
          public.util__resource_type_to_app_type (p_resource_type),
          p_facts -> 'past'
        )
      )
    );
  end if;

  return public.util__rank_to_role_level (v_max_rank);
end;
$$;

revoke
execute on function private.util__person_resource_role (uuid, public.resource_type, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a person who may already open a resource also sees its row.
 *
 * `private.util__person_may_select_resource` calls this after workspace
 * membership and viewer-level access have passed.
 *
 * A restricted resource ignores workspace app roles and needs a share. On an
 * unrestricted one an app role of `editor` or above is deliberately NOT
 * sufficient on its own, while a role below `editor` is. The editor role
 * exists so a member can create their own, and without this rule granting it
 * would also hand them read access to every colleague's. Such a member needs a
 * share like anyone else. A viewer-tier role is the read-only consumption
 * grant, so reading the workspace's unrestricted resources is what it is for.
 *
 * @param p_facts Facts from `private.util__resource_access_facts`.
 */
create or replace function private.util__person_may_select_grant (
  p_user_id uuid,
  p_resource_type public.resource_type,
  p_facts jsonb
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
begin
  if (p_facts ->> 'owner_id')::uuid = p_user_id or
    private.util__person_can_manage_workspace_settings (
      p_user_id, v_workspace_id, p_facts -> 'past'
    ) or
    private.util__person_share_rank (p_user_id, p_resource_type, p_facts) > 0
  then
    return true;
  end if;

  if (p_facts ->> 'is_restricted')::boolean then
    return false;
  end if;

  -- A member with neither an app role nor a share has no effective role, so
  -- the viewer-level check has already refused them.
  return coalesce(
    public.util__role_level_rank (
      private.util__person_app_role (
        p_user_id,
        v_workspace_id,
        public.util__resource_type_to_app_type (p_resource_type),
        p_facts -> 'past'
      )
    ), 0
  ) < public.util__role_level_rank ('editor');
end;
$$;

revoke
execute on function private.util__person_may_select_grant (uuid, public.resource_type, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a person may SELECT a dataset, dashboard or map row.
 *
 * Public dashboards are readable by any signed-in person. Everything else
 * needs workspace membership, at least viewer access and a grant that
 * `private.util__person_may_select_grant` accepts.
 *
 * A `draft` dashboard is visible only to those who could edit it: the owner,
 * whoever manages the workspace settings, and any grant worth `editor` or
 * better. A viewer-level grant, whether a share or a workspace app role, does
 * NOT open a draft. That is what gives `draft` its product meaning, that the
 * owner decides when the dashboard is ready for others to see, and it keeps
 * the `config` jsonb off the wire for readers the UI would refuse anyway.
 *
 * @param p_facts Facts from `private.util__resource_access_facts`.
 */
create or replace function private.util__person_may_select_resource (
  p_user_id uuid,
  p_resource_type public.resource_type,
  p_facts jsonb
) returns boolean language plpgsql stable
set
  search_path = '' as $$
declare
  v_workspace_id uuid := p_facts ->> 'workspace_id';
  v_role public.role_level;
begin
  if p_user_id is null or v_workspace_id is null then
    return false;
  end if;

  if (p_facts ->> 'is_public')::boolean then
    return true;
  end if;

  if not public.util__is_workspace_member (v_workspace_id, p_user_id) then
    return false;
  end if;

  v_role := private.util__person_resource_role (
    p_user_id, p_resource_type, p_facts
  );

  if v_role is null then
    return false;
  end if;

  if (p_facts ->> 'is_draft')::boolean and
    v_role = 'viewer' and
    not private.util__person_can_manage_workspace_settings (
      p_user_id, v_workspace_id, p_facts -> 'past'
    )
  then
    return false;
  end if;

  return private.util__person_may_select_grant (
    p_user_id, p_resource_type, p_facts
  );
end;
$$;

revoke
execute on function private.util__person_may_select_resource (uuid, public.resource_type, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The auth user's effective role on a resource, from
 * `private.util__person_resource_role`.
 */
create or replace function public.util__resource_effective_role (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns public.role_level language sql security definer stable
set
  search_path = '' as $$
  select private.util__person_resource_role (
    auth.uid (),
    p_resource_type,
    private.util__resource_access_facts (p_resource_type, p_resource_id)
  );
$$;

-- `authenticated` only, the one role that calls this as an rpc.
revoke
execute on function public.util__resource_effective_role (public.resource_type, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__resource_effective_role (public.resource_type, uuid) to authenticated;

/** Whether the auth user's effective role on a resource meets `p_min_role`. */
create or replace function public.util__auth_user_can_access_resource (
  p_resource_type public.resource_type,
  p_resource_id uuid,
  p_min_role public.role_level
) returns boolean language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_eff public.role_level;
  v_eff_rank int;
  v_min_rank int;
begin
  v_eff := public.util__resource_effective_role (p_resource_type, p_resource_id);

  if v_eff is null then
    return false;
  end if;

  v_eff_rank := public.util__role_level_rank (v_eff);
  v_min_rank := public.util__role_level_rank (p_min_role);
  return v_eff_rank >= v_min_rank;
end;
$$;

-- `authenticated` only: named by `to authenticated` policies, which are
-- evaluated as the calling role, and called directly as an rpc by the
-- signed-in client.
revoke
execute on function public.util__auth_user_can_access_resource (
  public.resource_type,
  uuid,
  public.role_level
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_can_access_resource (
  public.resource_type,
  uuid,
  public.role_level
) to authenticated;

/**
 * Whether the auth user has the requested resource role in the given workspace.
 *
 * Binding the workspace to the resource prevents a caller from authorizing a
 * share row with a workspace id that does not belong to the resource.
 */
create or replace function public.util__auth_user_can_access_resource_in_workspace (
  p_resource_type public.resource_type,
  p_resource_id uuid,
  p_workspace_id uuid,
  p_required_role public.role_level
) returns boolean language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_resource_workspace_id uuid;
begin
  if p_resource_type = 'dashboard' then
    select d.workspace_id into v_resource_workspace_id
    from public.dashboards d
    where d.id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    select ds.workspace_id into v_resource_workspace_id
    from public.datasets ds
    where ds.id = p_resource_id;
  elsif p_resource_type = 'map' then
    select m.workspace_id into v_resource_workspace_id
    from public.maps m
    where m.id = p_resource_id;
  else
    return false;
  end if;

  return
    v_resource_workspace_id = p_workspace_id and
    public.util__auth_user_can_access_resource (
      p_resource_type,
      p_resource_id,
      p_required_role
    );
end;
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_can_access_resource_in_workspace (
  public.resource_type,
  uuid,
  uuid,
  public.role_level
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_can_access_resource_in_workspace (
  public.resource_type,
  uuid,
  uuid,
  public.role_level
) to authenticated;

/**
 * INSERT on `dashboards` / `datasets`: editor+ app role in workspace, caller
 * owns the row, workspace is a member workspace.
 */
create or replace function public.util__auth_user_can_insert_workspace_resource (
  p_workspace_id uuid,
  p_resource_type public.resource_type,
  p_owner_id uuid
) returns boolean language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_uid uuid := auth.uid ();
  v_app public.app_type;
begin
  if v_uid is null or p_owner_id is distinct from v_uid then
    return false;
  end if;

  if not (
    p_workspace_id = any (
      array(
        select
          unnest(public.util__get_auth_user_workspaces ())
      )
    )
  ) then
    return false;
  end if;

  v_app := public.util__resource_type_to_app_type (p_resource_type);

  return public.util__auth_user_meets_min_app_role (
    p_workspace_id,
    v_app,
    'editor'::public.role_level
  );
end;
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_can_insert_workspace_resource (uuid, public.resource_type, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_can_insert_workspace_resource (uuid, public.resource_type, uuid) to authenticated;

/** UPDATE on a dashboard or dataset: effective role is at least editor. */
create or replace function public.util__auth_user_can_update_resource (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns boolean language sql security definer stable
set
  search_path = public as $$
  select public.util__auth_user_can_access_resource (
    p_resource_type,
    p_resource_id,
    'editor'::public.role_level
  );
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_can_update_resource (public.resource_type, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_can_update_resource (public.resource_type, uuid) to authenticated;

/** DELETE on a dashboard or dataset: effective role is at least admin. */
create or replace function public.util__auth_user_can_delete_resource (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns boolean language sql security definer stable
set
  search_path = public as $$
  select public.util__auth_user_can_access_resource (
    p_resource_type,
    p_resource_id,
    'admin'::public.role_level
  );
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_can_delete_resource (public.resource_type, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_can_delete_resource (public.resource_type, uuid) to authenticated;

/**
 * Whether the auth user may SELECT a dataset row under hardened RLS.
 *
 * Blocks workspace members whose only grant on an unrestricted row is a
 * workspace-wide app role at editor+ (e.g. Global Editor) from reading
 * another user's dataset, while keeping viewers, owners, settings/workspace
 * managers, restricted-resource paths, and explicit `resource_shares` grants.
 * Group shares with requires_app_access=true additionally require the auth
 * user to have a data_sources app role.
 *
 * @param p_dataset_id Primary key of `public.datasets`.
 * @returns True when the row should be visible to `auth.uid()`.
 */
create or replace function public.util__auth_user_may_select_dataset (p_dataset_id uuid) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select private.util__person_may_select_resource (
    auth.uid (),
    'dataset',
    private.util__resource_access_facts ('dataset', p_dataset_id)
  );
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_may_select_dataset (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_may_select_dataset (uuid) to authenticated;

/**
 * Whether the auth user may SELECT a dashboard row under hardened RLS.
 *
 * Public dashboards (`is_public`) are readable by any authenticated user.
 * Otherwise applies the same editor-only block as
 * `util__auth_user_may_select_dataset` with app `dashboards`.
 * Group shares with requires_app_access=true additionally require the auth
 * user to have a dashboards app role.
 *
 * Dashboards additionally have a publication state that datasets do not.
 * A `draft` is visible only to those who could edit it: the owner, a settings
 * admin, and any grant worth `editor` or better. A viewer-level grant, whether
 * a share or a workspace app role, does NOT open a draft. That is what gives
 * `draft` its product meaning, that the owner decides when the dashboard is
 * ready for others to see, and it keeps the `config` jsonb off the wire for
 * readers the UI would refuse anyway.
 *
 * @param p_dashboard_id Primary key of `public.dashboards`.
 * @returns True when the row should be visible to `auth.uid()`.
 */
create or replace function public.util__auth_user_may_select_dashboard (p_dashboard_id uuid) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select private.util__person_may_select_resource (
    auth.uid (),
    'dashboard',
    private.util__resource_access_facts ('dashboard', p_dashboard_id)
  );
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__auth_user_may_select_dashboard (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_may_select_dashboard (uuid) to authenticated;

/** Checks membership and viewer access before map row visibility checks. */
create or replace function public.util__auth_user_may_select_resource_base (
  p_resource_type public.resource_type,
  p_resource_id uuid,
  p_workspace_id uuid
) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select
    p_workspace_id = any (
      array(
        select unnest(public.util__get_auth_user_workspaces ())
      )
    ) and
    public.util__auth_user_can_access_resource (
      p_resource_type,
      p_resource_id,
      'viewer'::public.role_level
    );
$$;

revoke
execute on function public.util__auth_user_may_select_resource_base (public.resource_type, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether a GIS grant lets the auth user SELECT one map row.
 *
 * `maps__auth_user_may_select` calls this after workspace membership and
 * viewer-level access have already passed, so this decides the grant
 * question alone, by the rule in `private.util__person_may_select_grant`.
 * It takes the row's fields as arguments because that caller has already
 * fetched them.
 */
create or replace function public.maps__auth_user_may_select_grant (
  p_map_id uuid,
  p_workspace_id uuid,
  p_owner_id uuid,
  p_is_restricted boolean
) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select private.util__person_may_select_grant (
    auth.uid (),
    'map',
    private.util__resource_access_facts ('map', p_map_id) ||
      jsonb_build_object(
        'workspace_id', p_workspace_id,
        'owner_id', p_owner_id,
        'is_restricted', p_is_restricted
      )
  );
$$;

revoke
execute on function public.maps__auth_user_may_select_grant (uuid, uuid, uuid, boolean)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether the auth user may SELECT a map row under hardened RLS.
 *
 * Map visibility has no public-column shortcut. Workspace membership, viewer
 * access, owner access, settings-manager access, shares, and GIS app roles are
 * all evaluated by the composed helpers below.
 */
create or replace function public.maps__auth_user_may_select (p_map_id uuid) returns boolean language plpgsql security definer stable
set
  search_path = '' as $$
declare
  v_workspace_id uuid;
  v_owner_id uuid;
  v_is_restricted boolean;
begin
  select m.workspace_id, m.owner_id, coalesce(m.is_restricted, false)
  into v_workspace_id, v_owner_id, v_is_restricted
  from public.maps m
  where m.id = p_map_id;

  if v_workspace_id is null or not public.util__auth_user_may_select_resource_base (
    'map'::public.resource_type, p_map_id, v_workspace_id
  ) then
    return false;
  end if;

  return public.maps__auth_user_may_select_grant (
    p_map_id, v_workspace_id, v_owner_id, v_is_restricted
  );
end;
$$;

revoke
execute on function public.maps__auth_user_may_select (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.maps__auth_user_may_select (uuid) to authenticated;

/**
 * Dataset id encoded in a `workspaces` storage bucket object name, or null.
 *
 * Exactly two object shapes are recognised, both directly under
 * `<workspaceId>/datasets/`:
 *
 *   <datasetId>.parquet         the transcoded data
 *   <datasetId>.original.<ext>  the retained source file
 *
 * The original is kept because some source formats, PDF above all, cannot be
 * reconstructed from the parquet extracted out of them. The parquet path is
 * built by getDatasetParquetStoragePath in
 * src/clients/storage/DatasetParquetStorageClient/utils.ts.
 *
 * The dataset id lives in the FILENAME, not a folder segment, so
 * `storage.foldername()` cannot reach it and the name is matched whole instead.
 *
 * SECURITY: every policy on the `workspaces` bucket gates on this function, so
 * whatever it accepts is granted the named dataset's permissions. Callers MUST
 * treat null as "deny": an object whose dataset cannot be identified is not one
 * we can prove the caller may read. It returns null rather than raising so that
 * a storage policy referencing it can never error on an unexpected name.
 *
 * Three properties of the pattern below carry that weight, and each is pinned
 * by `storage_original_file_object_names.test.sql` in
 * `supabase/tests/database/permissions/`:
 *
 *   1. The suffix is an allow-list, not a prefix match. Accepting any name
 *      that merely BEGINS with a uuid would let an arbitrary object claim a
 *      dataset's permissions.
 *   2. The whole name is matched, so the path depth is exactly three segments.
 *      A `split_part(p_object_name, '/', 4) = ''` depth guard would NOT be
 *      sufficient: split_part returns '' both for a trailing slash
 *      (`ws/datasets/x.parquet/`) and for an empty segment followed by more
 *      (`ws/datasets/x.parquet//extra`).
 *   3. Anchoring is whole-string. Postgres ARE only makes `^`/`$` line anchors
 *      under newline-sensitive matching, which is off here, so neither a
 *      trailing newline nor a valid line smuggled after a newline matches.
 *      That differs from PCRE, where `$` matches before a trailing newline by
 *      default, and object names are arbitrary text.
 *
 * The extension is capped at ten characters so an over-long tail reads as
 * smuggled content rather than a file type, and is case-insensitive because
 * clients are inconsistent about extension case and the extension is not
 * itself a boundary: the dataset id in front of it is.
 *
 * @returns The dataset id, or null when the name is not a dataset object path.
 */
create or replace function public.util__storage_object_dataset_id (p_object_name text) returns uuid language sql immutable
set
  search_path = public as $$
  select case
    when p_object_name ~
      '^[^/]+/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(\.parquet|\.original\.[A-Za-z0-9]{1,10})$'
    -- Safe: the regex above has already proven segment 3 begins with a uuid,
    -- and a uuid contains no dot, so field 1 of the dot-split is exactly it.
    then split_part(split_part(p_object_name, '/', 3), '.', 1)::uuid
    else null
  end;
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__storage_object_dataset_id (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__storage_object_dataset_id (text) to authenticated;

/**
 * Extracts a workspace UUID from the first segment of a storage object path.
 *
 * @returns The UUID, or NULL when the path segment is not a UUID.
 */
create or replace function public.util__storage_object_workspace_id (p_object_name text) returns uuid language sql immutable
set
  search_path = public as $$
  select case
    when split_part(p_object_name, '/', 1) ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then split_part(p_object_name, '/', 1)::uuid
    else null
  end;
$$;

-- `authenticated` only, because a policy expression is evaluated as the
-- calling role and the policies that name this are `to authenticated`.
revoke
execute on function public.util__storage_object_workspace_id (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__storage_object_workspace_id (text) to authenticated;

/**
 * Extracts a dashboard UUID from a published snapshot object path.
 *
 * Versioned snapshot objects are named
 * `dashboards/<dashboardId>/revisions/<revision>/datasets/<datasetId>.parquet`
 * for a dataset and
 * `dashboards/<dashboardId>/revisions/<revision>/maps/<mapId>.json` for a
 * map's rendered output. Legacy objects use
 * `dashboards/<dashboardId>/datasets/<datasetId>.parquet`. Map snapshots have
 * no legacy form.
 *
 * Returns NULL for any name that does not match that shape, including a
 * non-UUID id segment. NULL is DENY in the storage policies that call this:
 * an object whose dashboard cannot be identified is not one we can prove the
 * caller may read. Returning NULL rather than casting blindly also keeps a
 * malformed upload a policy denial instead of a storage error.
 *
 * @param p_object_name The `storage.objects.name` value.
 * @returns The dashboard UUID, or NULL when the path is not a snapshot path.
 */
create or replace function public.util__storage_object_dashboard_id (p_object_name text) returns uuid language sql immutable
set
  search_path = public as $$
  select case
    when p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
      or p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/maps/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.json$'
      or p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
    then split_part(p_object_name, '/', 2)::uuid
    else null
  end;
$$;

-- `anon` too, and that is load-bearing: the anon SELECT policy on the
-- `published` bucket calls this to parse a public dashboard's snapshot
-- path, and a policy is evaluated as the calling role.
revoke
execute on function public.util__storage_object_dashboard_id (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__storage_object_dashboard_id (text) to anon;

grant
execute on function public.util__storage_object_dashboard_id (text) to authenticated;

/**
 * Extracts a revision UUID from an exact published snapshot object path.
 *
 * Accepts a revisioned dataset Parquet or a revisioned map JSON. Exact legacy
 * dataset paths map to the all-zero UUID reserved for the legacy generation.
 * Returns NULL for malformed or extended paths so storage policies fail closed
 * instead of authorizing an object whose generation is ambiguous.
 *
 * @param p_object_name The `storage.objects.name` value.
 * @returns The snapshot revision, or NULL when the path is not exact.
 */
create or replace function public.util__storage_object_snapshot_revision (p_object_name text) returns uuid language sql immutable
set
  search_path = public as $$
  select case
    when p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
      or p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/maps/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.json$'
    then split_part(p_object_name, '/', 4)::uuid
    when p_object_name ~
      '^dashboards/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
    then '00000000-0000-0000-0000-000000000000'::uuid
    else null
  end;
$$;

-- `anon` too, and that is load-bearing: the anon SELECT policy on the
-- `published` bucket calls this to parse a public dashboard's snapshot
-- path, and a policy is evaluated as the calling role.
revoke
execute on function public.util__storage_object_snapshot_revision (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__storage_object_snapshot_revision (text) to anon;

grant
execute on function public.util__storage_object_snapshot_revision (text) to authenticated;

/**
 * Whether the auth user may mutate an uncommitted dashboard snapshot object.
 *
 * The security-definer lookup is required because dashboard SELECT RLS can
 * hide draft dashboards from workspace editors who still have update access.
 * The authorization check prevents callers from using this helper to probe or
 * mutate dashboards they cannot edit.
 *
 * The bucket is the discriminator for the extra admin requirement because the
 * bucket, not the claim, is what decides who can read the bytes.
 * `private.dashboards__enforce_publish_publicly` guards the DECISION to expose
 * a dashboard to the open internet; this guards the CONTENT that decision
 * publishes. Without the bucket check an editor could overwrite the objects of
 * an admin's open public claim, and the admin would then settle a transition
 * over data no admin ever approved. `published-private` stays editor-tier
 * because publishing internally is ordinary editor work.
 *
 * The admin bar is `util__auth_user_meets_min_app_role`, the same predicate the
 * transition trigger uses, so the two gates agree; in particular both treat the
 * workspace owner as an admin.
 *
 * @param p_bucket_id The `storage.objects.bucket_id` value.
 * @param p_object_name The exact `storage.objects.name` value.
 * @returns True only for an editor, the active staged revision, and its bucket,
 *   and additionally only for a dashboards admin when the bucket is public.
 */
create or replace function private.util__auth_user_can_write_dashboard_snapshot_object (p_bucket_id text, p_object_name text) returns boolean language plpgsql security definer volatile
set
  search_path = '' as $$
declare
  can_write boolean;
begin
  select
    public.util__auth_user_can_update_resource (
      'dashboard'::public.resource_type,
      dashboards.id
    ) and
    (
      p_bucket_id <> 'published' or
      public.util__auth_user_meets_min_app_role (
        dashboards.workspace_id,
        'dashboards'::public.app_type,
        'admin'::public.role_level
      )
    ) and
    dashboards.snapshot_transition_kind = 'publish' and
    dashboards.snapshot_transition_revision =
      public.util__storage_object_snapshot_revision (p_object_name) and
    (
      (
        dashboards.snapshot_transition_target_visibility = 'public' and
        p_bucket_id = 'published'
      ) or (
        dashboards.snapshot_transition_target_visibility = 'workspace' and
        p_bucket_id = 'published-private'
      )
    )
  into can_write
  from public.dashboards
  where
    dashboards.id = public.util__storage_object_dashboard_id (p_object_name)
  for share;

  return coalesce(can_write, false);
end;
$$;

revoke all on function private.util__auth_user_can_write_dashboard_snapshot_object (text, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.util__auth_user_can_write_dashboard_snapshot_object (text, text) to authenticated;

/**
 * Whether the auth user may delete a dashboard snapshot object.
 *
 * Delete transitions require admin access. Other cleanup paths require editor
 * access because editors may unpublish or abort their own publication attempt.
 *
 * Deliberately NOT mirrored from
 * `util__auth_user_can_write_dashboard_snapshot_object`: the bucket is not a
 * discriminator here. Writing into `published` CREATES exposure, so it takes
 * the dashboards admin bar; deleting from it REMOVES exposure. Requiring admin
 * to delete would only strand staged bytes in the world-readable bucket
 * whenever the editor who uploaded them cannot clean them up.
 *
 * @param p_bucket_id The `storage.objects.bucket_id` value.
 * @param p_object_name The exact `storage.objects.name` value.
 * @returns True only with the required role and matching durable cleanup claim.
 */
create or replace function private.util__auth_user_can_delete_dashboard_snapshot_object (p_bucket_id text, p_object_name text) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select coalesce(
    exists (
      select 1
      from public.dashboards
      where
        dashboards.id = public.util__storage_object_dashboard_id (
          p_object_name
        ) and
        case dashboards.snapshot_transition_kind
          when 'delete' then
            public.util__auth_user_can_delete_resource (
              'dashboard'::public.resource_type,
              dashboards.id
            )
          else
            public.util__auth_user_can_update_resource (
              'dashboard'::public.resource_type,
              dashboards.id
            )
        end and
        case dashboards.snapshot_transition_kind
          when 'unpublish' then true
          when 'delete' then true
          when 'abort_publish' then
            dashboards.snapshot_transition_revision =
              public.util__storage_object_snapshot_revision (p_object_name) and
            (
              (
                dashboards.snapshot_transition_target_visibility = 'public' and
                p_bucket_id = 'published'
              ) or (
                dashboards.snapshot_transition_target_visibility = 'workspace' and
                p_bucket_id = 'published-private'
              )
            )
          when 'publish' then
            dashboards.snapshot_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name) and
            dashboards.snapshot_transition_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name)
          else
            dashboards.snapshot_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name)
        end
    ),
    false
  );
$$;

revoke all on function private.util__auth_user_can_delete_dashboard_snapshot_object (text, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.util__auth_user_can_delete_dashboard_snapshot_object (text, text) to authenticated;
