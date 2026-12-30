-- Renames dashboards to data pages everywhere in the database.
--
-- Hand-written, not generated: `supabase db diff` cannot detect a rename. It
-- would drop `dashboards` and create an empty `data_pages`. Every object is
-- renamed in place instead, so rows, ids, owners and privileges stay.
--
-- One file on purpose. Migrations are applied file by file, so a failure
-- between two files would leave half a rename. This file runs in one
-- transaction: it is applied completely or not at all.

-- Fail when a table is busy, so that nobody waits behind this migration. And
-- load `pg_trgm`: only a session that has loaded it may set one of its
-- parameters, which `rpc_gadgets__search` below does.
do $$
begin
  perform set_config('lock_timeout', '3s', true);
  perform extensions.word_similarity('', '');
end;
$$;

-- Types and values. Renaming a value changes every row that holds it.
alter type public.dashboard_visibility rename to data_page_visibility;

alter type public.dashboard_snapshot_transition_kind rename to data_page_snapshot_transition_kind;

alter type public.app_type rename value 'dashboards' to 'data_pages';

alter type public.resource_type rename value 'dashboard' to 'data_page';

alter type public.gadget_type rename value 'dashboard' to 'data_page';

alter type public.gadget_type rename value 'dashboard_tile' to 'data_page_tile';

-- Table and columns
alter table public.dashboards rename to data_pages;

alter table public.subscriptions rename column max_shareable_dashboards_allowed to max_shareable_data_pages_allowed;

-- Constraints. Renaming the primary key also renames its index.
alter table public.data_pages rename constraint dashboards_pkey to data_pages_pkey;

alter table public.data_pages rename constraint dashboards_owner_id_fkey to data_pages_owner_id_fkey;

alter table public.data_pages rename constraint dashboards_owner_profile_id_fkey to data_pages_owner_profile_id_fkey;

alter table public.data_pages rename constraint dashboards_workspace_id_fkey to data_pages_workspace_id_fkey;

alter table public.data_pages rename constraint dashboards__settled_snapshot_consistent to data_pages__settled_snapshot_consistent;

alter table public.data_pages rename constraint dashboards__snapshot_transition_consistent to data_pages__snapshot_transition_consistent;

-- Triggers
alter trigger tr_dashboards__set_updated_at on public.data_pages rename to tr__data_pages__set_updated_at;

alter trigger tr__dashboards__prevent_workspace_id_change on public.data_pages rename to tr__data_pages__prevent_workspace_id_change;

alter trigger tr__dashboards__validate_snapshot_transition_update on public.data_pages rename to tr__data_pages__validate_snapshot_transition_update;

alter trigger tr__dashboards__enforce_publish_publicly on public.data_pages rename to tr__data_pages__enforce_publish_publicly;

alter trigger tr__dashboards__enforce_shareable_limit on public.data_pages rename to tr__data_pages__enforce_shareable_limit;

alter trigger tr__dashboards__keep_publish_settings_apart on public.data_pages rename to tr__data_pages__keep_publish_settings_apart;

alter trigger tr__dashboards__log_deleted_analytics_event on public.data_pages rename to tr__data_pages__log_deleted_analytics_event;

-- Indexes. Dropped and created again, not renamed: SQLite has no
-- `alter index`, and the desktop migration is generated from this file.
drop index public.idx_dashboards__slug;

drop index public.idx_dashboards__workspace_owner;

drop index public.dashboards__slug_unique_when_public;

drop index public.dashboards__slug_unique_per_workspace_when_internal;

create index idx_data_pages__slug on public.data_pages (slug);

create index idx_data_pages__workspace_owner on public.data_pages (workspace_id, owner_id);

create unique index data_pages__slug_unique_when_public on public.data_pages (slug)
where
  visibility = 'public' and
  slug is not null;

create unique index data_pages__slug_unique_per_workspace_when_internal on public.data_pages (workspace_id, slug)
where
  visibility = 'workspace' and
  slug is not null;


-- Functions
--
-- A function whose parameters keep their names is renamed first, so its
-- privileges, its triggers and the rules that call it stay as they are.

alter function private.dashboards__enforce_publish_publicly () rename to data_pages__enforce_publish_publicly;

alter function private.dashboards__enforce_shareable_limit () rename to data_pages__enforce_shareable_limit;

alter function private.dashboards__keep_publish_settings_apart () rename to data_pages__keep_publish_settings_apart;

alter function private.dashboards__validate_snapshot_transition_update () rename to data_pages__validate_snapshot_transition_update;

alter function private.util__auth_user_can_delete_dashboard_snapshot_object (text, text) rename to util__auth_user_can_delete_data_page_snapshot_object;

alter function private.util__auth_user_can_write_dashboard_snapshot_object (text, text) rename to util__auth_user_can_write_data_page_snapshot_object;

alter function public.dashboards__log_deleted_analytics_event () rename to data_pages__log_deleted_analytics_event;

alter function public.dashboards__prevent_workspace_id_change () rename to data_pages__prevent_workspace_id_change;

alter function public.util__storage_object_dashboard_id (text) rename to util__storage_object_data_page_id;

alter function public.util__workspace_max_shareable_dashboards (uuid) rename to util__workspace_max_shareable_data_pages;

-- The count has a new column name, so it cannot be replaced in place.
drop function public.rpc_workspaces__private_resource_counts (uuid);

/**
 * Ensures built-in role groups and their per-app matrices exist for one
 * workspace. Idempotent (safe on every workspace create).
 */
create or replace function public.util__seed_builtin_role_groups_for_workspace (p_workspace_id uuid) returns void language plpgsql security definer
set
  search_path = '' as $$
begin
  insert into
    public.role_groups (
      workspace_id,
      name,
      is_builtin
    )
  select
    p_workspace_id,
    v.name,
    true
  from
    (
      values
        ('Global Admin'),
        ('Global Editor'),
        ('Global Viewer')
    ) as v (name)
  on conflict (
    workspace_id,
    name
  ) do nothing;

  insert into
    public.role_group_app_roles (
      role_group_id,
      app,
      role
    )
  select
    rg.id,
    a.app,
    a.role
  from
    public.role_groups rg
    cross join lateral (
      values
        (
          'data_sources'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'data_explorer'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'data_pages'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'gis'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'case_types'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'case_records'::public.app_type,
          'admin'::public.role_level
        ),
        (
          'settings'::public.app_type,
          'admin'::public.role_level
        )
    ) as a (
      app,
      role
    )
  where
    rg.workspace_id = p_workspace_id and
    rg.is_builtin and
    rg.name = 'Global Admin'
  on conflict (
    role_group_id,
    app
  ) do nothing;

  insert into
    public.role_group_app_roles (
      role_group_id,
      app,
      role
    )
  select
    rg.id,
    a.app,
    a.role
  from
    public.role_groups rg
    cross join lateral (
      values
        (
          'data_sources'::public.app_type,
          'editor'::public.role_level
        ),
        (
          'data_explorer'::public.app_type,
          'editor'::public.role_level
        ),
        (
          'data_pages'::public.app_type,
          'editor'::public.role_level
        ),
        (
          'gis'::public.app_type,
          'editor'::public.role_level
        ),
        (
          'case_types'::public.app_type,
          'editor'::public.role_level
        ),
        (
          'case_records'::public.app_type,
          'editor'::public.role_level
        )
    ) as a (
      app,
      role
    )
  where
    rg.workspace_id = p_workspace_id and
    rg.is_builtin and
    rg.name = 'Global Editor'
  on conflict (
    role_group_id,
    app
  ) do nothing;

  insert into
    public.role_group_app_roles (
      role_group_id,
      app,
      role
    )
  select
    rg.id,
    a.app,
    a.role
  from
    public.role_groups rg
    cross join lateral (
      values
        (
          'data_sources'::public.app_type,
          'viewer'::public.role_level
        ),
        (
          'data_explorer'::public.app_type,
          'viewer'::public.role_level
        ),
        (
          'data_pages'::public.app_type,
          'viewer'::public.role_level
        ),
        (
          'gis'::public.app_type,
          'viewer'::public.role_level
        ),
        (
          'case_types'::public.app_type,
          'viewer'::public.role_level
        ),
        (
          'case_records'::public.app_type,
          'viewer'::public.role_level
        )
    ) as a (
      app,
      role
    )
  where
    rg.workspace_id = p_workspace_id and
    rg.is_builtin and
    rg.name = 'Global Viewer'
  on conflict (
    role_group_id,
    app
  ) do nothing;
end;
$$;

/** Whether an update preserves every snapshot boundary and transition field. */
create or replace function private.data_pages__snapshot_state_is_unchanged (
  p_old_data_page public.data_pages,
  p_new_data_page public.data_pages
) returns boolean language sql immutable
set
  search_path = '' as $$
  select row(
    (p_old_data_page).visibility,
    (p_old_data_page).snapshot_revision,
    (p_old_data_page).snapshot_transition_kind,
    (p_old_data_page).snapshot_transition_revision,
    (p_old_data_page).snapshot_transition_prior_revision,
    (p_old_data_page).snapshot_transition_prior_visibility,
    (p_old_data_page).snapshot_transition_target_visibility
  ) is not distinct from row(
    (p_new_data_page).visibility,
    (p_new_data_page).snapshot_revision,
    (p_new_data_page).snapshot_transition_kind,
    (p_new_data_page).snapshot_transition_revision,
    (p_new_data_page).snapshot_transition_prior_revision,
    (p_new_data_page).snapshot_transition_prior_visibility,
    (p_new_data_page).snapshot_transition_target_visibility
  );
$$;

revoke all on function private.data_pages__snapshot_state_is_unchanged (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

/** Whether a settled data page update acquires a valid transition claim. */
create or replace function private.data_pages__snapshot_claim_is_valid (
  p_old_data_page public.data_pages,
  p_new_data_page public.data_pages
) returns boolean language sql immutable
set
  search_path = '' as $$
  select
    (p_old_data_page).snapshot_transition_kind is null and
    (p_new_data_page).snapshot_transition_kind is not null and
    (p_new_data_page).snapshot_transition_revision is not null and
    (p_new_data_page).snapshot_transition_revision <>
      '00000000-0000-0000-0000-000000000000'::uuid and
    (p_new_data_page).snapshot_transition_revision is distinct from
      (p_old_data_page).snapshot_revision and
    (p_new_data_page).snapshot_transition_prior_revision is not distinct from
      (p_old_data_page).snapshot_revision and
    (p_new_data_page).snapshot_transition_prior_visibility =
      (p_old_data_page).visibility and
    (
      (
        (p_new_data_page).snapshot_transition_kind = 'publish' and
        (p_new_data_page).snapshot_transition_target_visibility in ('workspace', 'public') and
        (p_new_data_page).visibility = (p_old_data_page).visibility and
        (p_new_data_page).snapshot_revision is not distinct from
          (p_old_data_page).snapshot_revision
      ) or (
        (p_new_data_page).snapshot_transition_kind in ('unpublish', 'delete') and
        (p_new_data_page).snapshot_transition_target_visibility is null and
        (p_new_data_page).visibility = 'draft' and
        (p_new_data_page).snapshot_revision is not distinct from
          (p_old_data_page).snapshot_revision
      )
    );
$$;

revoke all on function private.data_pages__snapshot_claim_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Whether clearing an active transition commits or restores its boundary.
 *
 * Every `data_page_snapshot_transition_kind` value has an arm here, so no
 * claim is terminal. A claim nobody settles pins the row: the
 * update trigger below accepts only a heartbeat, the publish fence, or a
 * settlement, and it has no caller exemption, so a kind missing from this
 * function could not be cleared by `service_role` or even by a repair
 * migration without dropping the trigger first.
 *
 * `publish` commits the staged generation: adopt the target visibility and the
 * staged revision.
 *
 * `abort_publish` restores the boundary the publish started from. Safe to
 * restore because a publish stages a NEW revision and never touches the
 * objects of the prior one.
 *
 * `unpublish` already set `visibility` to `draft` when it was claimed, so
 * settling only drops the now-deleted `snapshot_revision`.
 *
 * `delete` settles the same way, and deliberately NOT like `abort_publish`. It
 * is the escape hatch for a delete whose client crashed or whose storage
 * cleanup cannot be finished: without it the row could never be published,
 * deleted or repaired again. It does not restore
 * `snapshot_transition_prior_visibility`, because a `delete` claim authorises
 * removing EVERY generation of the data page's snapshots (`when 'delete' then
 * true` in `private.util__auth_user_can_delete_data_page_snapshot_object`), so
 * republishing the prior revision could point a live audience at objects that
 * are already gone. Abandoning a delete leaves a draft, which is also what the
 * user asked for when they started deleting. Only a caller with delete rights
 * can reach it: `17.rls.data_pages.sql` requires them for any UPDATE of a
 * `delete`-claimed row.
 */
create or replace function private.data_pages__snapshot_settlement_is_valid (
  p_old_data_page public.data_pages,
  p_new_data_page public.data_pages
) returns boolean language sql immutable
set
  search_path = '' as $$
  select
    (
      (p_old_data_page).snapshot_transition_kind = 'publish' and
      (p_new_data_page).visibility =
        (p_old_data_page).snapshot_transition_target_visibility and
      (p_new_data_page).snapshot_revision =
        (p_old_data_page).snapshot_transition_revision
    ) or (
      (p_old_data_page).snapshot_transition_kind = 'abort_publish' and
      (p_new_data_page).visibility =
        (p_old_data_page).snapshot_transition_prior_visibility and
      (p_new_data_page).snapshot_revision is not distinct from
        (p_old_data_page).snapshot_transition_prior_revision
    ) or (
      (p_old_data_page).snapshot_transition_kind in ('unpublish', 'delete') and
      (p_new_data_page).visibility = 'draft' and
      (p_new_data_page).snapshot_revision is null
    );
$$;

revoke all on function private.data_pages__snapshot_settlement_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

/** Whether an active transition update is a heartbeat, fence, or settlement. */
create or replace function private.data_pages__snapshot_progress_is_valid (
  p_old_data_page public.data_pages,
  p_new_data_page public.data_pages
) returns boolean language sql immutable
set
  search_path = '' as $$
  select
    (p_old_data_page).snapshot_transition_kind is not null and
    (
      private.data_pages__snapshot_state_is_unchanged (
        p_old_data_page,
        p_new_data_page
      ) or (
        (p_old_data_page).snapshot_transition_kind = 'publish' and
        (p_new_data_page).snapshot_transition_kind = 'abort_publish' and
        row(
          (p_new_data_page).visibility,
          (p_new_data_page).snapshot_revision,
          (p_new_data_page).snapshot_transition_revision,
          (p_new_data_page).snapshot_transition_prior_revision,
          (p_new_data_page).snapshot_transition_prior_visibility,
          (p_new_data_page).snapshot_transition_target_visibility
        ) is not distinct from row(
          (p_old_data_page).visibility,
          (p_old_data_page).snapshot_revision,
          (p_old_data_page).snapshot_transition_revision,
          (p_old_data_page).snapshot_transition_prior_revision,
          (p_old_data_page).snapshot_transition_prior_visibility,
          (p_old_data_page).snapshot_transition_target_visibility
        )
      ) or (
        (p_new_data_page).snapshot_transition_kind is null and
        (p_new_data_page).snapshot_transition_revision is null and
        (p_new_data_page).snapshot_transition_prior_revision is null and
        (p_new_data_page).snapshot_transition_prior_visibility is null and
        (p_new_data_page).snapshot_transition_target_visibility is null and
        private.data_pages__snapshot_settlement_is_valid (
          p_old_data_page,
          p_new_data_page
        )
      )
    );
$$;

revoke all on function private.data_pages__snapshot_progress_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

/** Rejects snapshot boundary updates that bypass the durable transition. */
create or replace function private.data_pages__validate_snapshot_transition_update () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  if
    private.data_pages__snapshot_state_is_unchanged (old, new) or
    private.data_pages__snapshot_claim_is_valid (old, new) or
    private.data_pages__snapshot_progress_is_valid (old, new)
  then
    return new;
  end if;

  raise exception 'illegal dashboard snapshot transition'
    using errcode = '23514';
end;
$$;

/** Prevents a data page from being reassigned to another workspace. */
create or replace function public.data_pages__prevent_workspace_id_change () returns trigger language plpgsql
set
  search_path = public as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'dashboard workspace_id cannot be changed'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

/**
 * Blocks a transition into `public` for callers below the Data pages admin
 * tier.
 *
 * The server-side counterpart of the `data_pages__can_publish_publicly`
 * permission key in
 * `shared/models/Permissions/PermissionsModule/PermissionRegistry.ts`. That
 * registry is a UI catalog and grants nothing on its own, so without this
 * trigger the client gate would be the only thing between an editor and the
 * open internet.
 *
 * It is a trigger rather than an RLS `with check` because the rule is about the
 * TRANSITION, and `with check` cannot see OLD. A state-based check would reject
 * an editor re-saving a data page an admin published, which is a working flow.
 *
 * A publish reaches `public` in two steps: a durable claim that stages
 * `snapshot_transition_target_visibility`, then a settlement that flips
 * `visibility`. Both are guarded, so an unauthorized editor is stopped when the
 * publish starts rather than after a full snapshot has been staged.
 *
 * @returns NEW, or raises 42501 (insufficient_privilege).
 */
create or replace function private.data_pages__enforce_publish_publicly () returns trigger language plpgsql
set
  search_path = public as $$
begin
  -- The rule governs end-user requests, which PostgREST runs as `authenticated`
  -- with a JWT. The service role and direct psql writes (migrations, seeds,
  -- pgTAP setup) already bypass RLS entirely, so gating them here would break
  -- trusted paths without adding a boundary.
  --
  -- Both halves are load-bearing. `auth.uid()` alone is not enough because a
  -- psql session that switches to `postgres` can still carry a leftover
  -- `request.jwt.claims`, which is exactly what the storage pgTAP fixtures do.
  -- `current_user` alone is not enough because an `authenticated` request with
  -- no resolvable subject has no role to check against. The function is
  -- SECURITY INVOKER on purpose: under SECURITY DEFINER `current_user` would be
  -- the function owner rather than the caller.
  if current_user <> 'authenticated' or auth.uid () is null then
    return new;
  end if;

  if (
    (
      new.visibility = 'public'::public.data_page_visibility and
      old.visibility is distinct from 'public'::public.data_page_visibility
    ) or
    (
      new.snapshot_transition_target_visibility =
        'public'::public.data_page_visibility and
      old.snapshot_transition_target_visibility is distinct from
        'public'::public.data_page_visibility
    )
  )
    -- The role is checked against OLD.workspace_id, never NEW.workspace_id.
    -- NEW is attacker-controlled in the same statement, so reading it would let
    -- a caller name a workspace they are admin of to authorize publishing a
    -- data page that lives somewhere else.
    -- `tr__data_pages__prevent_workspace_id_change` also rejects that, but only
    -- because its name happens to sort after this one, and trigger firing order
    -- is not a boundary worth depending on.
    and not public.util__auth_user_meets_min_app_role (
      old.workspace_id,
      'data_pages'::public.app_type,
      'admin'::public.role_level
    ) then
    raise exception 'Publishing a dashboard publicly requires the Dashboards admin role'
    using errcode = '42501';
  end if;

  return new;
end;
$$;

/**
 * Keeps page content separate from the choices in data_pages__publish_settings.
 * Page inserts, saves and unpublish settlements omit publish_config. Publishing
 * a non-null snapshot requires separate settings, even without a config write.
 *
 * @returns NEW without publish_config, or raises 23514 with the hint
 * publish_settings_moved.
 */
create or replace function private.data_pages__keep_publish_settings_apart () returns trigger language plpgsql
set
  search_path = '' as $$
declare
  v_snapshot_is_changing boolean;
begin
  if not (new.config ? 'publish_config') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_snapshot_is_changing := new.snapshot_revision is not null;
  else
    v_snapshot_is_changing := new.snapshot_revision is distinct from old.snapshot_revision;
  end if;

  if new.snapshot_revision is not null and v_snapshot_is_changing then
    raise exception 'Publish settings are stored in data_pages__publish_settings'
      using errcode = '23514',
        hint = 'publish_settings_moved';
  end if;

  new.config := new.config - 'publish_config';
  return new;
end;
$$;

/**
 * Rejects a share whose workspace does not own the referenced resource.
 *
 * A polymorphic resource id cannot use a conventional foreign key, so this
 * trigger maintains the equivalent workspace invariant for every resource
 * table.
 */
create or replace function public.resource_shares__validate_resource_workspace () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_resource_workspace_id uuid;
begin
  if new.resource_type = 'data_page'::public.resource_type then
    select d.workspace_id into v_resource_workspace_id
    from public.data_pages d
    where d.id = new.resource_id;
  elsif new.resource_type = 'dataset'::public.resource_type then
    select ds.workspace_id into v_resource_workspace_id
    from public.datasets ds
    where ds.id = new.resource_id;
  elsif new.resource_type = 'map'::public.resource_type then
    select m.workspace_id into v_resource_workspace_id
    from public.maps m
    where m.id = new.resource_id;
  end if;

  if v_resource_workspace_id is distinct from new.workspace_id then
    raise exception 'resource share workspace must match the resource workspace'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

/**
 * Whether a resource is private to its owner: restricted, with no share
 * granting any principal other than the owner.
 *
 * Resource-type generic, so it knows nothing about publication. A data page can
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
  if p_resource_type = 'data_page' then
    select
      d.owner_id,
      d.workspace_id,
      coalesce(d.is_restricted, false)
    into v_owner_id, v_workspace_id, v_is_restricted
    from public.data_pages d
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

/**
 * Effective role for auth.uid() on a resource row.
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
 *   public data page.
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
 * Public data page read remains handled in RLS (`is_public`), not here.
 *
 * @returns Merged role_level, or null when no candidate grants access.
 */
create or replace function public.util__resource_effective_role (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns public.role_level language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_workspace_id uuid;
  v_owner_id uuid;
  v_is_restricted boolean;
  v_is_public boolean := false;
  v_app public.app_type;
  v_uid uuid := auth.uid ();
  v_max_rank int := 0;
  v_share_rank int;
  v_user_app_role public.role_level;
begin
  if v_uid is null then
    return null;
  end if;

  if p_resource_type = 'data_page' then
    select
      d.workspace_id,
      d.owner_id,
      coalesce(d.is_restricted, false),
      coalesce(d.is_public, false)
    into v_workspace_id, v_owner_id, v_is_restricted, v_is_public
    from public.data_pages d
    where
      d.id = p_resource_id;
    v_app := 'data_pages';
  elsif p_resource_type = 'dataset' then
    select
      ds.workspace_id,
      ds.owner_id,
      coalesce(ds.is_restricted, false)
    into v_workspace_id, v_owner_id, v_is_restricted
    from public.datasets ds
    where
      ds.id = p_resource_id;
    v_app := 'data_sources';
  elsif p_resource_type = 'map' then
    select
      m.workspace_id,
      m.owner_id,
      coalesce(m.is_restricted, false)
    into v_workspace_id, v_owner_id, v_is_restricted
    from public.maps m
    where
      m.id = p_resource_id;
    v_app := 'gis';
  else
    return null;
  end if;

  if v_workspace_id is null then
    return null;
  end if;

  if v_owner_id = v_uid then
    return 'admin';
  end if;

  -- Settings Admins are admin on everything in this workspace EXCEPT resources
  -- their owner has kept private (restricted, zero non-owner shares). Mirrors
  -- Google Drive: an org admin cannot read an employee's private document.
  --
  -- Public data pages are never private however `is_restricted` is set, because
  -- the anon policy already exposes them; excluding them here keeps an admin's
  -- edit rights on a data page the whole internet can read.
  --
  -- Composed inline from values already in scope rather than calling
  -- util__is_resource_private_to_owner, which would re-fetch the row. RLS calls
  -- this function per row.
  if public.util__is_settings_admin (v_workspace_id) and (
    v_is_public or
    not (
      v_is_restricted and
      not public.util__has_non_owner_share (
        p_resource_type,
        p_resource_id,
        v_workspace_id,
        v_owner_id
      )
    )
  ) then
    return 'admin';
  end if;

  -- Shares and app-role grants never apply to users who are not workspace
  -- members (prevents workspace-wide or direct shares from opening rows to
  -- arbitrary authenticated users). Owner and settings-admin paths above
  -- already returned.
  if not exists (
    select 1
    from public.workspace_memberships wm
    where
      wm.workspace_id = v_workspace_id and
      wm.user_id = v_uid
  ) then
    return null;
  end if;

  select coalesce(max(public.util__role_level_rank (rs.role)), 0)
  into v_share_rank
  from public.resource_shares rs
  where
    rs.workspace_id = v_workspace_id and
    rs.resource_type = p_resource_type and
    rs.resource_id = p_resource_id and
    (
      (
        rs.principal_type = 'user' and
        rs.principal_id = v_uid
      ) or
      (
        rs.principal_type = 'workspace' and
        rs.principal_id is null
      ) or
      (
        rs.principal_type = 'user_group' and
        rs.principal_id is not null and
        exists (
          select 1
          from public.user_group_memberships ugm
          inner join public.user_groups ug on ug.id = ugm.user_group_id
          where
            ugm.user_group_id = rs.principal_id and
            ugm.user_id = v_uid and
            ug.workspace_id = v_workspace_id
        ) and
        (
          rs.requires_app_access = false or
          public.util__get_auth_user_app_role (v_workspace_id, v_app) is not null
        )
      )
    );

  v_max_rank := greatest(v_max_rank, coalesce(v_share_rank, 0));

  if not v_is_restricted then
    select public.util__get_auth_user_app_role (v_workspace_id, v_app)
    into v_user_app_role;

    if v_user_app_role is not null then
      v_max_rank := greatest(
        v_max_rank,
        public.util__role_level_rank (v_user_app_role)
      );
    end if;
  end if;

  if v_max_rank = 0 then
    return null;
  end if;

  return public.util__rank_to_role_level (v_max_rank);
end;
$$;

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
  if p_resource_type = 'data_page' then
    select d.workspace_id into v_resource_workspace_id
    from public.data_pages d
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

/** App catalog entry for a resource type. */
create or replace function public.util__resource_type_to_app_type (p_resource_type public.resource_type) returns public.app_type language sql immutable
set
  search_path = public as $$
  select case p_resource_type
    when 'data_page'::public.resource_type then 'data_pages'::public.app_type
    when 'dataset'::public.resource_type then 'data_sources'::public.app_type
    when 'map'::public.resource_type then 'gis'::public.app_type
  end;
$$;

/**
 * Whether the auth user may SELECT a data page row under hardened RLS.
 *
 * Public data pages (`is_public`) are readable by any authenticated user.
 * Otherwise applies the same editor-only block as
 * `util__auth_user_may_select_dataset` with app `data_pages`.
 * Group shares with requires_app_access=true additionally require the auth
 * user to have a data pages app role.
 *
 * Data pages additionally have a publication state that datasets do not.
 * A `draft` is visible only to those who could edit it: the owner, a settings
 * admin, and any grant worth `editor` or better. A viewer-level grant, whether
 * a share or a workspace app role, does NOT open a draft. That is what gives
 * `draft` its product meaning, that the owner decides when the data page is
 * ready for others to see, and it keeps the `config` jsonb off the wire for
 * readers the UI would refuse anyway.
 *
 * @param p_data_page_id Primary key of `public.data_pages`.
 * @returns True when the row should be visible to `auth.uid()`.
 */
create or replace function public.util__auth_user_may_select_data_page (p_data_page_id uuid) returns boolean language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_uid uuid := auth.uid ();
  v_ws uuid;
  v_owner uuid;
  v_restricted boolean;
  v_public boolean;
  v_visibility public.data_page_visibility;
  v_app_role public.role_level;
  v_editor_rank int := public.util__role_level_rank ('editor'::public.role_level);
  v_user_rank int;
  v_eff_rank int;
  v_has_share boolean;
begin
  if v_uid is null then
    return false;
  end if;

  select
    d.workspace_id,
    d.owner_id,
    coalesce(d.is_restricted, false),
    coalesce(d.is_public, false),
    d.visibility
  into v_ws, v_owner, v_restricted, v_public, v_visibility
  from
    public.data_pages d
  where
    d.id = p_data_page_id;

  if v_ws is null then
    return false;
  end if;

  if v_public then
    return true;
  end if;

  if not (
    v_ws = any (
      array(
        select
          public.util__get_auth_user_workspaces ()
      )
    )
  ) then
    return false;
  end if;

  -- The effective role is resolved ONCE and reused by both the viewer gate
  -- below and the `draft` gate further down. `util__auth_user_can_access_resource`
  -- is exactly `rank(effective_role) >= rank(min_role)` with a null effective
  -- role meaning "no access", so ranking it here is behaviour-identical to two
  -- calls, but it avoids re-entering `util__resource_effective_role` (a second
  -- data pages fetch, settings-admin join, share aggregate and app-role probe)
  -- for every draft row the caller does not own. `stable` does not memoize
  -- across rows, so the duplicate call would double per-row cost on the whole
  -- data pages index.
  v_eff_rank := coalesce(
    public.util__role_level_rank (
      public.util__resource_effective_role (
        'data_page'::public.resource_type,
        p_data_page_id
      )
    ), 0);

  if v_eff_rank < public.util__role_level_rank ('viewer'::public.role_level) then
    return false;
  end if;

  if public.util__can_manage_workspace_settings (v_ws) then
    return true;
  end if;

  if v_owner = v_uid then
    return true;
  end if;

  -- `draft` means the owner has not decided this data page is ready for anyone
  -- else. Owners and settings admins short-circuit above; what remains here is
  -- share holders and workspace app roles, and for a draft those need edit
  -- rights rather than mere read access.
  if v_visibility = 'draft'::public.data_page_visibility
    and v_eff_rank < v_editor_rank then
    return false;
  end if;

  select exists (
    select
      1
    from
      public.resource_shares rs
    where
      rs.workspace_id = v_ws and
      rs.resource_type = 'data_page'::public.resource_type and
      rs.resource_id = p_data_page_id and
      (
        rs.principal_type = 'workspace'::public.share_principal_type or
        (
          rs.principal_type = 'user'::public.share_principal_type and
          rs.principal_id = v_uid
        ) or
        (
          rs.principal_type = 'user_group'::public.share_principal_type and
          exists (
            select
              1
            from
              public.user_group_memberships ugm
            where
              ugm.user_group_id = rs.principal_id and
              ugm.user_id = v_uid
          ) and
          (
            rs.requires_app_access = false or
            public.util__get_auth_user_app_role (
              v_ws,
              'data_pages'::public.app_type
            ) is not null
          )
        )
      )
  )
  into v_has_share;

  -- Restricted rows never inherit workspace app roles; require a share grant.
  if v_restricted then
    return coalesce(v_has_share, false);
  end if;

  v_app_role := public.util__get_auth_user_app_role (
    v_ws,
    'data_pages'::public.app_type
  );
  v_user_rank := coalesce(public.util__role_level_rank (v_app_role), 0);

  if v_user_rank < v_editor_rank then
    return true;
  end if;

  if v_has_share then
    return true;
  end if;

  return false;
end;
$$;

revoke
execute on function public.util__auth_user_may_select_data_page (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.util__auth_user_may_select_data_page (uuid) to authenticated;

/**
 * Extracts a data page UUID from a published snapshot object path.
 *
 * Versioned snapshot objects are named
 * `data-pages/<dataPageId>/revisions/<revision>/datasets/<datasetId>.parquet`
 * for a dataset and
 * `data-pages/<dataPageId>/revisions/<revision>/maps/<mapId>.json` for a
 * map's rendered output. Legacy objects use
 * `data-pages/<dataPageId>/datasets/<datasetId>.parquet`. Map snapshots have
 * no legacy form.
 *
 * Returns NULL for any name that does not match that shape, including a
 * non-UUID id segment. NULL is DENY in the storage policies that call this:
 * an object whose data page cannot be identified is not one we can prove the
 * caller may read. Returning NULL rather than casting blindly also keeps a
 * malformed upload a policy denial instead of a storage error.
 *
 * @param p_object_name The `storage.objects.name` value.
 * @returns The data page UUID, or NULL when the path is not a snapshot path.
 */
create or replace function public.util__storage_object_data_page_id (p_object_name text) returns uuid language sql immutable
set
  search_path = public as $$
  select case
    when p_object_name ~
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
      or p_object_name ~
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/maps/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.json$'
      or p_object_name ~
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
    then split_part(p_object_name, '/', 2)::uuid
    else null
  end;
$$;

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
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
      or p_object_name ~
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/revisions/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/maps/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.json$'
    then split_part(p_object_name, '/', 4)::uuid
    when p_object_name ~
      '^data-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/datasets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.parquet$'
    then '00000000-0000-0000-0000-000000000000'::uuid
    else null
  end;
$$;

/**
 * Whether the auth user may mutate an uncommitted data page snapshot object.
 *
 * The security-definer lookup is required because data page SELECT RLS can
 * hide draft data pages from workspace editors who still have update access.
 * The authorization check prevents callers from using this helper to probe or
 * mutate data pages they cannot edit.
 *
 * The bucket is the discriminator for the extra admin requirement because the
 * bucket, not the claim, is what decides who can read the bytes.
 * `private.data_pages__enforce_publish_publicly` guards the DECISION to expose
 * a data page to the open internet; this guards the CONTENT that decision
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
 *   and additionally only for a data pages admin when the bucket is public.
 */
create or replace function private.util__auth_user_can_write_data_page_snapshot_object (p_bucket_id text, p_object_name text) returns boolean language plpgsql security definer volatile
set
  search_path = '' as $$
declare
  can_write boolean;
begin
  select
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      data_pages.id
    ) and
    (
      p_bucket_id <> 'published' or
      public.util__auth_user_meets_min_app_role (
        data_pages.workspace_id,
        'data_pages'::public.app_type,
        'admin'::public.role_level
      )
    ) and
    data_pages.snapshot_transition_kind = 'publish' and
    data_pages.snapshot_transition_revision =
      public.util__storage_object_snapshot_revision (p_object_name) and
    (
      (
        data_pages.snapshot_transition_target_visibility = 'public' and
        p_bucket_id = 'published'
      ) or (
        data_pages.snapshot_transition_target_visibility = 'workspace' and
        p_bucket_id = 'published-private'
      )
    )
  into can_write
  from public.data_pages
  where
    data_pages.id = public.util__storage_object_data_page_id (p_object_name)
  for share;

  return coalesce(can_write, false);
end;
$$;

/**
 * Whether the auth user may delete a data page snapshot object.
 *
 * Delete transitions require admin access. Other cleanup paths require editor
 * access because editors may unpublish or abort their own publication attempt.
 *
 * Deliberately NOT mirrored from
 * `util__auth_user_can_write_data_page_snapshot_object`: the bucket is not a
 * discriminator here. Writing into `published` CREATES exposure, so it takes
 * the data pages admin bar; deleting from it REMOVES exposure. Requiring admin
 * to delete would only strand staged bytes in the world-readable bucket
 * whenever the editor who uploaded them cannot clean them up.
 *
 * @param p_bucket_id The `storage.objects.bucket_id` value.
 * @param p_object_name The exact `storage.objects.name` value.
 * @returns True only with the required role and matching durable cleanup claim.
 */
create or replace function private.util__auth_user_can_delete_data_page_snapshot_object (p_bucket_id text, p_object_name text) returns boolean language sql security definer stable
set
  search_path = '' as $$
  select coalesce(
    exists (
      select 1
      from public.data_pages
      where
        data_pages.id = public.util__storage_object_data_page_id (
          p_object_name
        ) and
        case data_pages.snapshot_transition_kind
          when 'delete' then
            public.util__auth_user_can_delete_resource (
              'data_page'::public.resource_type,
              data_pages.id
            )
          else
            public.util__auth_user_can_update_resource (
              'data_page'::public.resource_type,
              data_pages.id
            )
        end and
        case data_pages.snapshot_transition_kind
          when 'unpublish' then true
          when 'delete' then true
          when 'abort_publish' then
            data_pages.snapshot_transition_revision =
              public.util__storage_object_snapshot_revision (p_object_name) and
            (
              (
                data_pages.snapshot_transition_target_visibility = 'public' and
                p_bucket_id = 'published'
              ) or (
                data_pages.snapshot_transition_target_visibility = 'workspace' and
                p_bucket_id = 'published-private'
              )
            )
          when 'publish' then
            data_pages.snapshot_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name) and
            data_pages.snapshot_transition_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name)
          else
            data_pages.snapshot_revision is distinct from
              public.util__storage_object_snapshot_revision (p_object_name)
        end
    ),
    false
  );
$$;

/**
 * Whether a data page counts against
 * `subscriptions.max_shareable_data_pages_allowed`.
 *
 * A data page counts when somebody other than its owner can reach it:
 *
 *   draft                        -> no, nobody outside its editors can open it
 *   workspace + private to owner -> no, every non-owner share was revoked
 *   workspace + shared           -> yes
 *   public                       -> yes, ALWAYS
 *
 * The unconditional `public` arm is load-bearing. A public data page is
 * world-readable through the anon policy regardless of its share rows, so
 * letting `is_restricted` hide it from the count would let a free workspace
 * publish unlimited data pages to the open internet.
 *
 * Mirrored in TypeScript by `countShareableDataPages` in
 * `shared/models/DataPage/countShareableDataPages/`, which is what the
 * `can_publish_shareable_data_page` branch of the subscriptions edge function
 * calls. The two definitions exist because Postgres
 * cannot call TypeScript; they are pinned by pgTAP and by vitest respectively,
 * and a change to either arm of the table above must be made in both.
 *
 * @returns False for an unknown id, so a deleted row is never counted.
 */
create or replace function public.util__data_page_counts_as_shareable (p_data_page_id uuid) returns boolean language sql security definer stable
set
  search_path = public as $$
  select coalesce(
    (
      select
        d.visibility = 'public'::public.data_page_visibility or
        (
          d.visibility = 'workspace'::public.data_page_visibility and
          not public.util__is_resource_private_to_owner (
            'data_page'::public.resource_type,
            d.id
          )
        )
      from public.data_pages d
      where d.id = p_data_page_id
    ),
    false
  );
$$;

revoke
execute on function public.util__data_page_counts_as_shareable (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The workspace's effective shareable-data-page cap, or null for unlimited.
 *
 * Two values here are duplicated from TypeScript because Postgres cannot call
 * into it. Both are pinned by pgTAP, and both must be changed in step:
 *
 *   ('active', 'trialing') mirrors
 *     SubscriptionModule.doesSubscriptionGrantEntitlements
 *   the literal 1 mirrors
 *     FreePlanLimitsConfig.maxShareableDataPagesAllowed
 *     in shared/config/FeaturePlansConfig.ts
 *
 * Any status outside that pair collapses to the free limit rather than reading
 * the stored column. A lapsed paid row still carries
 * `max_shareable_data_pages_allowed = null`, meaning unlimited, so reading it
 * directly would grant unlimited publishing to a workspace that stopped paying.
 *
 * A missing subscription row resolves to the free limit rather than to a
 * denial. Denying would break any path that creates a workspace before its
 * subscription row, and it would make this trigger stricter than
 * `getEffectiveEntitlementLimits`, which is the function that already answers
 * "what limits apply".
 *
 * @returns The cap, or null when the workspace may publish without limit.
 */
create or replace function public.util__workspace_max_shareable_data_pages (p_workspace_id uuid) returns integer language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_free_limit constant integer := 1;
  v_status public.subscriptions__status;
  v_max integer;
begin
  select s.subscription_status, s.max_shareable_data_pages_allowed
  into v_status, v_max
  from public.subscriptions s
  where s.workspace_id = p_workspace_id
  limit 1;

  if v_status is null then
    return v_free_limit;
  end if;

  if v_status not in ('active'::public.subscriptions__status,
                      'trialing'::public.subscriptions__status) then
    return v_free_limit;
  end if;

  return v_max;
end;
$$;

/**
 * Raises when the workspace has already spent its shareable-data-page
 * allowance on data pages OTHER than `p_data_page_id`.
 *
 * Shared by both enforcement triggers so the publish path and the share path
 * can never disagree about what the limit means. Returns without raising in
 * three cases:
 *
 *   - the caller is not an end user (see the exemption below)
 *   - the data page's new state does not count as shareable, which is what
 *     makes narrowing always legal. Unpublishing, unsharing and making a
 *     data page private stay available to a workspace that is already over its
 *     cap, so a workspace that published freely before this existed always has
 *     a way back under the limit
 *   - the cap is null, meaning unlimited
 *
 * The count EXCLUDES the data page being modified. That exclusion is the whole
 * reason republishing, renaming and adding a second reader to an
 * already-counting data page stay free: without it a free workspace could
 * publish its one allowed data page and then never save it again.
 *
 * SECURITY DEFINER because the count has to see every data page in the
 * workspace. Read through the caller's own RLS it would silently miss another
 * member's restricted-but-shared data page, undercount, and wave the write
 * through.
 */
create or replace function private.data_pages__assert_shareable_within_limit (p_data_page_id uuid) returns void language plpgsql security definer
set
  search_path = public as $$
declare
  v_workspace_id uuid;
  v_max integer;
  v_count integer;
begin
  -- The same exemption as `private.data_pages__enforce_publish_publicly`, and
  -- for the same reason: end-user traffic arrives as `authenticated` through
  -- PostgREST, while the service role, edge functions, migrations and pgTAP
  -- fixtures write through paths that already bypass RLS, so gating them here
  -- would break trusted work without adding a boundary. `auth.uid()` alone is
  -- not enough, because a psql session that switches to `postgres` can still
  -- carry a leftover `request.jwt.claims`.
  --
  -- `current_setting('role')` rather than that trigger's `current_user`, and
  -- the difference is load-bearing. This function is SECURITY DEFINER, so
  -- `current_user` here is its owner and never the caller: phrased on
  -- `current_user` the exemption would fire for everybody and silently disable
  -- the entire cap. The `role` GUC is what `set role` writes, so it still
  -- reports `authenticated` inside a definer function, which was verified
  -- directly before this was written. It reads `none` on a psql session that
  -- never switched role.
  if
    coalesce(current_setting('role', true), 'none') <> 'authenticated' or
    auth.uid () is null
  then
    return;
  end if;

  if not public.util__data_page_counts_as_shareable (p_data_page_id) then
    return;
  end if;

  select d.workspace_id into v_workspace_id
  from public.data_pages d
  where d.id = p_data_page_id;

  if v_workspace_id is null then
    return;
  end if;

  v_max := public.util__workspace_max_shareable_data_pages (v_workspace_id);

  if v_max is null then
    return;
  end if;

  select count(*)::int into v_count
  from public.data_pages d
  where
    d.workspace_id = v_workspace_id and
    d.id <> p_data_page_id and
    public.util__data_page_counts_as_shareable (d.id);

  if v_count >= v_max then
    -- The `hint` is a CONTRACT with the client and must not be reworded.
    -- PostgREST passes `hint` through to the JSON error body, so
    -- `isShareableDataPageLimitError` in
    -- `src/utils/isShareableDataPageLimitError/isShareableDataPageLimitError.ts`
    -- matches on this exact string to tell the plan limit apart from every
    -- other rejection. Matching on the message instead would break the moment
    -- the copy is edited, and `42501` alone is raised by other policies
    -- (`data_pages__enforce_publish_publicly` among them), so neither the
    -- message nor the code is usable as the marker on its own.
    raise exception
      'This workspace''s plan allows % shared or public dashboard(s)', v_max
    using errcode = '42501', hint = 'shareable_data_page_limit';
  end if;
end;
$$;

revoke
execute on function private.data_pages__assert_shareable_within_limit (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Publish path: an UPDATE that makes a data page shareable.
 *
 * `after` rather than `before`, and that is load-bearing rather than
 * stylistic. `util__data_page_counts_as_shareable` re-reads the data page row
 * from the table instead of taking it as an argument, so a `before` trigger
 * would judge the row as it still is rather than as it is about to become,
 * which gets the answer backwards in both directions at once. Publishing a
 * second data page on a free plan would stop being refused, because the guard
 * would still see the draft; and narrowing cases, unpublishing among them,
 * would start raising, because the guard would still see the published row
 * being retracted. `shareable_entitlement_triggers.test.sql` pins both
 * directions. Raising from an `after` trigger still aborts the whole statement.
 *
 * SECURITY DEFINER so that it can reach the guard, whose execute is revoked
 * from every role. The guard makes its own decision about the caller and does
 * not rely on this function's identity.
 */
create or replace function private.data_pages__enforce_shareable_limit () returns trigger language plpgsql security definer
set
  search_path = public as $$
begin
  perform private.data_pages__assert_shareable_within_limit (new.id);
  return null;
end;
$$;

/**
 * Share path: an INSERT or UPDATE on `resource_shares` that gives a published
 * data page, private to its owner until now, its first non-owner reader.
 *
 * Not an exotic bypass: it is a plain PostgREST write with no edge function
 * anywhere in front of it, and it makes a data page reachable by somebody
 * other than its owner exactly as a publish does. Without this second trigger
 * a free workspace could publish one data page to itself, keep it private, and
 * then hand it to the entire company for free.
 *
 * `after` for the same reason as the publish trigger: the privacy predicate
 * reads the share rows, so a `before` trigger would judge a state that does not
 * include the row being inserted.
 *
 * No DELETE trigger. Removing a share can only lower the count.
 */
create or replace function private.resource_shares__enforce_shareable_limit () returns trigger language plpgsql security definer
set
  search_path = public as $$
begin
  if new.resource_type = 'data_page'::public.resource_type then
    perform private.data_pages__assert_shareable_within_limit (new.resource_id);
  end if;

  return null;
end;
$$;

/**
 * Rebuilds a comment's `comment_gadget_refs` from the `gadgetLink` and
 * `gadgetEmbed` nodes in its stored document, keeping only nodes with a
 * known gadget type, a valid uuid id, and a `subId` only when the type is
 * `data_page_tile`. A deleted comment references nothing. Fires on every
 * update (no column list) for the same reason as `comments__sync_mentions`.
 * It does not check that the gadget exists or that the author can see it:
 * reading a reference goes through the reader's own access.
 */
create or replace function public.comments__sync_gadget_refs () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.body is not distinct from old.body then
    return null;
  end if;

  delete from public.comment_gadget_refs r where r.comment_id = new.id;

  if new.body is null then
    return null;
  end if;

  insert into public.comment_gadget_refs (comment_id, workspace_id, gadget_type, gadget_id, sub_id, display)
  select distinct new.id, new.workspace_id, ref.gadget_type, ref.gadget_id, ref.sub_id, ref.display
  from (
    select
      case
        when (node -> 'attrs' ->> 'gadgetType') = any (enum_range(null::public.gadget_type)::text[])
          then (node -> 'attrs' ->> 'gadgetType')::public.gadget_type
      end as gadget_type,
      case
        when (node -> 'attrs' ->> 'gadgetId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (node -> 'attrs' ->> 'gadgetId')::uuid
      end as gadget_id,
      nullif(node -> 'attrs' ->> 'subId', '') as sub_id,
      case when node ->> 'type' = 'gadgetEmbed' then 'embed' else 'link' end as display
    from jsonb_path_query(
      new.body,
      'lax $.** ? (@.type == "gadgetLink" || @.type == "gadgetEmbed")'
    ) as node
  ) as ref
  where ref.gadget_type is not null
    and ref.gadget_id is not null
    and (ref.gadget_type = 'data_page_tile') = (ref.sub_id is not null);

  return null;
end;
$$;

/**
 * Maps a stable event name to its funnel stage. This is the single source of
 * truth for `usage_analytics_events.event_category`, and
 * `tr__usage_analytics_events__set_category` is its only caller.
 *
 * The mapping lives in SQL rather than in the TypeScript event registry because
 * Postgres triggers emit many of these events and cannot read TypeScript. The
 * registry at `shared/analytics/analyticsEvents/analyticsEvents.ts` mirrors it
 * for developer reference, and a Vitest drift guard fails if the two disagree.
 *
 * @param p_event_name The event's stable name.
 * @returns The event's funnel stage. An unknown name returns `other` rather
 *   than raising, because recording analytics must never reject a user action.
 */
create or replace function public.util__analytics_event_category (p_event_name text) returns public.usage_analytics_events__category as $$
  select (
    case p_event_name
      -- acquisition
      when 'user.registered' then 'acquisition'
      when 'user.email_confirmed' then 'acquisition'
      -- activation
      when 'workspace.created' then 'activation'
      when 'dataset.imported' then 'activation'
      when 'query.ran' then 'activation'
      when 'data_page.published' then 'activation'
      -- Every nux event is an activation-funnel signal, including the two
      -- negative ones: a dismissal is a drop-off inside activation, and a
      -- restart is a re-entry into it. Filing them elsewhere would split one
      -- funnel across two categories.
      when 'nux.started' then 'activation'
      when 'nux.milestone_completed' then 'activation'
      when 'nux.dismissed' then 'activation'
      when 'nux.completed' then 'activation'
      when 'nux.restarted' then 'activation'
      -- engagement
      when 'user.signed_in' then 'engagement'
      when 'chat.message_sent' then 'engagement'
      when 'chat.sql_generated' then 'engagement'
      when 'chat.turn_completed' then 'engagement'
      when 'chat.turn_failed' then 'engagement'
      when 'data_page.block_added_via_chat' then 'engagement'
      when 'data_page.filter_changed' then 'engagement'
      when 'data_page.share_settings_updated' then 'engagement'
      when 'data_page.unpublished' then 'engagement'
      when 'data_page.pdf_export_opened' then 'engagement'
      when 'data_page.pdf_exported' then 'engagement'
      when 'query.failed' then 'engagement'
      -- expansion
      when 'workspace.invite_sent' then 'expansion'
      when 'workspace.invite_accepted' then 'expansion'
      when 'member.removed' then 'expansion'
      when 'data_page.public_viewed' then 'expansion'
      -- Deletions are shrink signals, and `expansion` is the only category
      -- that models the account shrinking (see the enum's own comment, and
      -- `member.removed` above). Filing them under `engagement` would inflate
      -- engagement with churn.
      when 'dataset.deleted' then 'expansion'
      when 'data_page.deleted' then 'expansion'
      -- revenue
      when 'subscription.created' then 'revenue'
      when 'subscription.plan_changed' then 'revenue'
      when 'subscription.status_changed' then 'revenue'
      else 'other'
    end
  )::public.usage_analytics_events__category;
$$ language sql immutable;

/** Records a `data_page.deleted` event. */
create or replace function public.data_pages__log_deleted_analytics_event () returns trigger as $$
begin
  perform public.util__log_analytics_event(
    'data_page.deleted',
    old.workspace_id,
    auth.uid(),
    'data_pages'::public.app_type,
    jsonb_build_object(
      'dataPageId', old.id,
      'wasPublic', old.is_public,
      'ageDays', floor(extract(epoch from (now() - old.created_at)) / 86400)
    )
  );
  return null;
end;
$$ language plpgsql security definer
set
  search_path = '';

/**
 * Searches every gadget type in a workspace for the `@` menu. Runs as the
 * caller, so RLS filters each branch and a restricted gadget the caller
 * cannot read never appears. A caller outside the workspace gets nothing,
 * even gadgets RLS would let them read, such as a public data page. Tiles are
 * the DataViz blocks inside each visible data page's config, labeled by their
 * query prompt. With a blank query, returns the most recently updated
 * gadgets.
 *
 * Each type contributes at most five rows, so one type with many matches
 * cannot crowd the others out of the menu. The query matches a label that
 * contains it literally, or by trigram word similarity.
 *
 * `has_limited_audience` is true when not everyone in the workspace can open
 * the gadget: a restricted or draft data page, a restricted dataset or map,
 * or a tile on such a data page. The `@` menu warns the author about those.
 */
create or replace function public.rpc_gadgets__search (
  p_workspace_id uuid,
  p_query text,
  p_limit integer default 20
) returns table (
  gadget_type public.gadget_type,
  gadget_id uuid,
  sub_id text,
  label text,
  sub_label text,
  has_limited_audience boolean,
  updated_at timestamptz,
  rank real
) language sql stable security invoker
set
  search_path = ''
set
  pg_trgm.word_similarity_threshold = 0.3 as $$
  with
    params as (
      select
        -- Null when the caller is not a member, which empties every branch.
        case
          when p_workspace_id = any (array(select public.util__get_auth_user_workspaces ()))
            then p_workspace_id
        end as workspace_id,
        lower(nullif(btrim(p_query), '')) as q,
        least(greatest(coalesce(p_limit, 20), 1), 100) as row_limit
    ),
    visible_data_pages as materialized (
      select
        d.id,
        d.name,
        d.config,
        d.updated_at,
        d.is_restricted or d.visibility = 'draft' as has_limited_audience
      from public.data_pages d
      where d.workspace_id = (select workspace_id from params)
    ),
    candidates as (
      select 'data_page'::public.gadget_type as gadget_type, d.id as gadget_id, null::text as sub_id,
        d.name as label, null::text as sub_label, d.has_limited_audience, d.updated_at
      from visible_data_pages d
      union all
      select 'data_page_tile', d.id, tiles.block_id, tiles.prompt, d.name, d.has_limited_audience, d.updated_at
      from visible_data_pages d
      -- `strict`, because lax `.**` yields every block inside an array twice.
      -- Saved configs are snake-cased, so the prompt is under `nl_query`.
      -- `nlQuery` covers a config written before that.
      cross join lateral (
        select
          node -> 'props' ->> 'id' as block_id,
          coalesce(
            node -> 'props' -> 'nl_query' ->> 'prompt',
            node -> 'props' -> 'nlQuery' ->> 'prompt'
          ) as prompt
        from jsonb_path_query(d.config, 'strict $.** ? (@.type == "DataViz")') as node
      ) as tiles
      where coalesce(btrim(tiles.prompt), '') <> ''
        and nullif(tiles.block_id, '') is not null
      union all
      select 'dataset', ds.id, null, ds.name, null, ds.is_restricted, ds.updated_at
      from public.datasets ds
      where ds.workspace_id = (select workspace_id from params)
      union all
      select 'map', m.id, null, m.name, null, m.is_restricted, m.updated_at
      from public.maps m
      where m.workspace_id = (select workspace_id from params)
      union all
      select 'concept', c.id, null, c.name, null, false, c.updated_at
      from public.concepts c
      where c.workspace_id = (select workspace_id from params)
      union all
      select 'individual', i.id, null, i.name, c.name, false, i.updated_at
      from public.individuals i
      join public.concepts c on c.id = i.concept_id
      where i.workspace_id = (select workspace_id from params)
    ),
    matches as (
      select
        candidate.*,
        case
          when params.q is null then 0::real
          else (
            -- `strpos` and `left` match the query literally, so `%`, `_`,
            -- and `\` in it are not pattern characters.
            case when left(lower(candidate.label), length(params.q)) = params.q then 1 else 0 end
            + extensions.word_similarity(params.q, candidate.label)
          )::real
        end as rank
      from candidates as candidate
      cross join params
      where params.q is null
        or strpos(lower(candidate.label), params.q) > 0
        or params.q operator(extensions.<%) candidate.label
    ),
    ranked as (
      select
        match.*,
        row_number() over (
          partition by match.gadget_type
          order by match.rank desc, match.updated_at desc, match.label, match.gadget_id, match.sub_id
        ) as type_position
      from matches as match
    )
  select
    ranked.gadget_type,
    ranked.gadget_id,
    ranked.sub_id,
    ranked.label,
    ranked.sub_label,
    ranked.has_limited_audience,
    ranked.updated_at,
    ranked.rank
  from ranked
  where ranked.type_position <= 5
  order by ranked.rank desc, ranked.updated_at desc, ranked.label, ranked.gadget_id, ranked.sub_id
  limit (select row_limit from params);
$$;

/**
 * Makes a resource private to its owner in one transaction: deletes every
 * non-owner share and sets `is_restricted`.
 *
 * SECURITY INVOKER, deliberately, unlike every other permissions rpc_ function
 * (rpc_resources__transfer_ownership, rpc_workspaces__private_resource_counts
 * and rpc_workspaces__transfer_all_owned_resources are all security definer).
 * It never needs to touch a row the caller cannot already see: the
 * owner short-circuits to `admin` in util__resource_effective_role, which
 * satisfies both the resource_shares DELETE policy and the resource UPDATE
 * policy. Running as the caller keeps existing RLS as the backstop and adds no
 * new privilege surface. It also closes the existence oracle that
 * rpc_resources__transfer_ownership has to handle by hand: the lookup below is
 * subject to the resource SELECT policy, so a row the caller cannot see and a
 * row that does not exist both leave v_owner_id null and raise the same error.
 *
 * Owner-only. A non-owner resource admin who ran this would delete their own
 * share and lock themselves out on the spot, so they are refused, not warned.
 *
 * Handles every `resource_type`, and every arm has to stay handled. The GIS
 * app renders the same `ShareResourceButton` as datasets with
 * `resourceType="map"`, so General Access -> Private reaches this rpc with
 * 'map'; an unhandled arm falls through to the raise below and that resource
 * cannot be made private at all.
 *
 * Does not touch `is_public`. For now, a published data page stays
 * world-readable after this runs, because the anon SELECT policy keys on
 * `is_public` alone; publishing is a separate control.
 */
create or replace function public.rpc_resources__make_private (
  p_resource_type public.resource_type,
  p_resource_id uuid
) returns void language plpgsql
set
  search_path = public as $$
declare
  v_owner_id uuid;
  v_workspace_id uuid;
begin
  -- `for update` on an RLS table also applies the UPDATE policy's USING
  -- clause, not just the SELECT policy. The owner satisfies both.
  if p_resource_type = 'data_page' then
    select d.owner_id, d.workspace_id
    into v_owner_id, v_workspace_id
    from public.data_pages d
    where d.id = p_resource_id
    for update;
  elsif p_resource_type = 'dataset' then
    select ds.owner_id, ds.workspace_id
    into v_owner_id, v_workspace_id
    from public.datasets ds
    where ds.id = p_resource_id
    for update;
  elsif p_resource_type = 'map' then
    select m.owner_id, m.workspace_id
    into v_owner_id, v_workspace_id
    from public.maps m
    where m.id = p_resource_id
    for update;
  else
    raise exception 'unsupported resource type: %', p_resource_type;
  end if;

  -- `is distinct from`, not `<>`. With a null auth.uid() (an unauthenticated or
  -- service-role caller) `v_owner_id <> auth.uid()` evaluates to null, the `if`
  -- would not fire, and execution would fall through to the DELETE with no gate
  -- at all. `is distinct from` is null-safe and refuses.
  if v_owner_id is null or v_owner_id is distinct from auth.uid () then
    raise exception 'insufficient_privilege'
      using errcode = '42501';
  end if;

  -- Shares first, restriction second. Not load-bearing while this is
  -- owner-only, because the owner short-circuit does not read is_restricted.
  -- Written this way so that if the gate is ever widened past the owner,
  -- restricting first cannot revoke the caller's own DELETE rights midway.
  delete from public.resource_shares rs
  where
    rs.resource_type = p_resource_type and
    rs.resource_id = p_resource_id and
    rs.workspace_id = v_workspace_id and
    (
      rs.principal_type <> 'user'::public.share_principal_type or
      rs.principal_id is distinct from v_owner_id
    );

  if p_resource_type = 'data_page' then
    update public.data_pages
       set is_restricted = true
     where id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    update public.datasets
       set is_restricted = true
     where id = p_resource_id;
  else
    update public.maps
       set is_restricted = true
     where id = p_resource_id;
  end if;

  -- The DELETE above is RLS-filtered. If a policy silently skipped a row, this
  -- would return success on a still-shared resource, which is the exact
  -- failure mode the function exists to remove. Raise so the whole transaction
  -- rolls back rather than half-landing. Purely a tripwire: no known
  -- configuration reaches it in production.
  -- rpc_resources__make_private_rollback.test.sql provokes it by injecting a
  -- restrictive DELETE policy, which proves the raise really does undo both
  -- the surviving DELETE and the is_restricted UPDATE.
  --
  -- Repeats util__has_non_owner_share's predicate rather than calling it.
  -- Execute on that helper is revoked from `authenticated` precisely so it
  -- cannot be used as a "does this resource have shares" probe, and this
  -- function is SECURITY INVOKER, so it could not call the helper unless
  -- execute were granted back to `authenticated`, which would re-open exactly
  -- the probe the revoke exists to close. Reading through the caller's own RLS
  -- loses nothing here: the resource_shares SELECT policy shows a workspace
  -- member every share row in their workspace, so no surviving share on their
  -- own resource can hide from this check.
  if exists (
    select 1
    from public.resource_shares rs
    where
      rs.resource_type = p_resource_type and
      rs.resource_id = p_resource_id and
      rs.workspace_id = v_workspace_id and
      (
        rs.principal_type <> 'user'::public.share_principal_type or
        rs.principal_id is distinct from v_owner_id
      )
  ) then
    raise exception 'make_private_incomplete';
  end if;
end;
$$;

/**
 * Reassigns a resource's owner without granting the caller any read access.
 *
 * Security definer so a Settings Admin can act on a row RLS hides from them
 * because owner-private resources are invisible to admins. Returns void
 * precisely so no private data can leak through a return value.
 *
 * Unblocks offboarding: `owner_id` on every resource table is
 * ON DELETE NO ACTION, so a member who owns resources cannot otherwise be
 * removed from the workspace.
 *
 * Updates `owner_profile_id` as well as `owner_id`. Data pages, datasets and
 * maps each declare `owner_profile_id uuid not null` referencing
 * `user_profiles` with ON DELETE NO ACTION, so moving `owner_id` alone would
 * leave that FK pointing at the departing member. The removal would stay
 * blocked while this function appeared to succeed.
 *
 * @param p_new_owner_id Must already be a member of the resource's workspace.
 */
create or replace function public.rpc_resources__transfer_ownership (
  p_resource_type public.resource_type,
  p_resource_id uuid,
  p_new_owner_id uuid
) returns void language plpgsql security definer
set
  search_path = public as $$
declare
  v_workspace_id uuid;
  v_current_owner_id uuid;
  v_new_profile_id uuid;
  v_app public.app_type;
begin
  if p_resource_type = 'data_page' then
    select d.workspace_id, d.owner_id
    into v_workspace_id, v_current_owner_id
    from public.data_pages d
    where d.id = p_resource_id
    for update;
    v_app := 'data_pages';
  elsif p_resource_type = 'dataset' then
    select ds.workspace_id, ds.owner_id
    into v_workspace_id, v_current_owner_id
    from public.datasets ds
    where ds.id = p_resource_id
    for update;
    v_app := 'data_sources';
  elsif p_resource_type = 'map' then
    select m.workspace_id, m.owner_id
    into v_workspace_id, v_current_owner_id
    from public.maps m
    where m.id = p_resource_id
    for update;
    v_app := 'gis';
  else
    raise exception 'unsupported resource type: %', p_resource_type;
  end if;

  -- A missing resource raises the SAME error as an unauthorised caller, on
  -- purpose. This function is security definer, so its lookup above spans every
  -- workspace, not just the caller's. Raising a distinct "not found" here would
  -- turn the function into an existence oracle: any authenticated user could
  -- probe arbitrary ids and learn from which error came back whether a resource
  -- exists anywhere in the system, all before any authorisation check runs.
  --
  -- Authorisation cannot simply be checked first, because the workspace to
  -- authorise against is only known after the lookup. Making the two cases
  -- indistinguishable is the fix. The cost is that an authorised admin passing
  -- a genuinely stale id also sees insufficient_privilege; that only happens on
  -- a delete race, and leaking existence to everyone is the worse trade.
  if
    v_workspace_id is null or
    not public.util__can_manage_workspace_settings (v_workspace_id)
  then
    raise exception 'insufficient_privilege'
      using errcode = '42501';
  end if;

  -- A security definer function bypasses the resource UPDATE policy, which
  -- normally enforces that owner_id stays inside the workspace. Re-check here
  -- so this function cannot move a resource out of its workspace.
  if not exists (
    select 1
    from public.workspace_memberships wm
    where
      wm.workspace_id = v_workspace_id and
      wm.user_id = p_new_owner_id
  ) then
    raise exception 'new owner must be a member of the resource workspace';
  end if;

  -- Nothing to do, and nothing worth auditing.
  if v_current_owner_id = p_new_owner_id then
    return;
  end if;

  select up.id
  into v_new_profile_id
  from public.user_profiles up
  where
    up.user_id = p_new_owner_id and
    up.workspace_id = v_workspace_id;

  if v_new_profile_id is null then
    raise exception 'new owner has no user_profile in this workspace';
  end if;

  if p_resource_type = 'data_page' then
    update public.data_pages
       set owner_id = p_new_owner_id,
           owner_profile_id = v_new_profile_id
     where id = p_resource_id;
  elsif p_resource_type = 'dataset' then
    update public.datasets
       set owner_id = p_new_owner_id,
           owner_profile_id = v_new_profile_id
     where id = p_resource_id;
  else
    update public.maps
       set owner_id = p_new_owner_id,
           owner_profile_id = v_new_profile_id
     where id = p_resource_id;
  end if;

  insert into public.usage_analytics_events (
    workspace_id,
    user_id,
    event_name,
    app,
    payload
  )
  values (
    v_workspace_id,
    auth.uid (),
    'resource.ownership_transferred',
    v_app,
    jsonb_build_object(
      'resourceType', p_resource_type,
      'resourceId', p_resource_id,
      'previousOwnerId', v_current_owner_id,
      'newOwnerId', p_new_owner_id
    )
  );
end;
$$;

/**
 * Per-member counts of owner-private resources for the workspace privacy log.
 *
 * Security definer because callers cannot read the underlying private rows.
 * This function returns counts only: never add resource names or ids.
 *
 * @param p_workspace_id Workspace to report on.
 * @returns One row per workspace member, including zero-count members.
 */
create or replace function public.rpc_workspaces__private_resource_counts (p_workspace_id uuid) returns table (
  user_id uuid,
  private_data_page_count bigint,
  private_dataset_count bigint,
  private_map_count bigint
) language plpgsql security definer
set
  search_path = public as $$
#variable_conflict use_column
begin
  if not public.util__can_manage_workspace_settings (p_workspace_id) then
    raise exception 'insufficient_privilege'
      using errcode = '42501';
  end if;

  return query
  with private_data_pages as (
    select d.owner_id, count(*) as resource_count
    from public.data_pages d
    where
      d.workspace_id = p_workspace_id and
      d.is_restricted and
      not d.is_public and
      not public.util__has_non_owner_share (
        'data_page'::public.resource_type,
        d.id,
        d.workspace_id,
        d.owner_id
      )
    group by d.owner_id
  ),
  private_datasets as (
    select ds.owner_id, count(*) as resource_count
    from public.datasets ds
    where
      ds.workspace_id = p_workspace_id and
      ds.is_restricted and
      not public.util__has_non_owner_share (
        'dataset'::public.resource_type,
        ds.id,
        ds.workspace_id,
        ds.owner_id
      )
    group by ds.owner_id
  ),
  private_maps as (
    select m.owner_id, count(*) as resource_count
    from public.maps m
    where
      m.workspace_id = p_workspace_id and
      m.is_restricted and
      not public.util__has_non_owner_share (
        'map'::public.resource_type,
        m.id,
        m.workspace_id,
        m.owner_id
      )
    group by m.owner_id
  )
  select
    wm.user_id,
    coalesce(pd.resource_count, 0),
    coalesce(pds.resource_count, 0),
    coalesce(pm.resource_count, 0)
  from public.workspace_memberships wm
  left join private_data_pages pd on pd.owner_id = wm.user_id
  left join private_datasets pds on pds.owner_id = wm.user_id
  left join private_maps pm on pm.owner_id = wm.user_id
  where wm.workspace_id = p_workspace_id;
end;
$$;

revoke
execute on function public.rpc_workspaces__private_resource_counts (uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.rpc_workspaces__private_resource_counts (uuid) to authenticated;

/**
 * Moves every data page, dataset and map a workspace member owns to a new
 * owner.
 *
 * Locks each selected resource before delegating so a concurrent transfer
 * cannot change its owner between selection and audit logging.
 *
 * @returns The number of resources moved.
 */
create or replace function public.rpc_workspaces__transfer_all_owned_resources (
  p_workspace_id uuid,
  p_from_user_id uuid,
  p_new_owner_id uuid
) returns integer language plpgsql security definer
set
  search_path = public as $$
declare
  v_moved integer := 0;
  v_resource_id uuid;
begin
  if not public.util__can_manage_workspace_settings (p_workspace_id) then
    raise exception 'insufficient_privilege'
      using errcode = '42501';
  end if;

  for v_resource_id in
    select d.id
    from public.data_pages d
    where
      d.workspace_id = p_workspace_id and
      d.owner_id = p_from_user_id
    for update
  loop
    perform public.rpc_resources__transfer_ownership (
      'data_page'::public.resource_type,
      v_resource_id,
      p_new_owner_id
    );
    v_moved := v_moved + 1;
  end loop;

  for v_resource_id in
    select ds.id
    from public.datasets ds
    where
      ds.workspace_id = p_workspace_id and
      ds.owner_id = p_from_user_id
    for update
  loop
    perform public.rpc_resources__transfer_ownership (
      'dataset'::public.resource_type,
      v_resource_id,
      p_new_owner_id
    );
    v_moved := v_moved + 1;
  end loop;

  for v_resource_id in
    select m.id
    from public.maps m
    where
      m.workspace_id = p_workspace_id and
      m.owner_id = p_from_user_id
    for update
  loop
    perform public.rpc_resources__transfer_ownership (
      'map'::public.resource_type,
      v_resource_id,
      p_new_owner_id
    );
    v_moved := v_moved + 1;
  end loop;

  return v_moved;
end;
$$;

-- Access rules

alter policy "Anon can read public dashboards" on public.data_pages rename to "Anon can read public data pages";

alter policy "Users with editor app role can insert dashboards" on public.data_pages rename to "Users with editor app role can insert data pages";

alter policy "Users with editor access can update dashboards" on public.data_pages rename to "Users with editor access can update data pages";

alter policy "Users with admin access can delete dashboards" on public.data_pages rename to "Users with admin access can delete data pages";

drop policy "Users can read dashboards they have permissions for" on public.data_pages;

-- The inline owner short-circuit lets the row owner pass SELECT RLS without the
-- helper re-fetching the row. Required so `INSERT ... RETURNING *` works for
-- the inserting user: during INSERT, the helper's internal SELECT cannot see
-- the just-inserted row and would otherwise return false.
create policy "Users can read data pages they have permissions for" on public.data_pages for
select
  to authenticated using (
    public.data_pages.owner_id = (
      select
        auth.uid ()
    ) or
    public.util__auth_user_may_select_data_page (public.data_pages.id)
  );

drop policy "Page editors can read publish settings" on public.data_pages__publish_settings;

create policy "Page editors can read publish settings" on public.data_pages__publish_settings for
select
  to authenticated using (
    public.util__auth_user_may_select_data_page (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

drop policy "Page editors can add publish settings" on public.data_pages__publish_settings;

create policy "Page editors can add publish settings" on public.data_pages__publish_settings for insert to authenticated
with
  check (
    public.util__auth_user_may_select_data_page (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

drop policy "Page editors can change publish settings" on public.data_pages__publish_settings;

create policy "Page editors can change publish settings" on public.data_pages__publish_settings
for update
  to authenticated using (
    public.util__auth_user_may_select_data_page (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  )
with
  check (
    public.util__auth_user_may_select_data_page (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

drop policy "Anonymous users can SELECT public dashboard datasets" on storage.objects;

--
-- Bucket `published` (private, world-readable only through RLS after the
-- associated data page row has committed public visibility and the matching
-- revision). Editors can read only the exact active staged object generation so
-- Storage upsert remains retryable without exposing committed snapshots they
-- cannot select. Keeping the bucket private prevents every other download from
-- bypassing these SELECT gates.
--
-- Write access requires edit rights on the data page parsed from the object
-- path, preventing cross-data-page snapshot changes.
--
create policy "Anonymous users can SELECT public data page datasets" on storage.objects for
select
  to anon using (
    bucket_id = 'published' and
    exists (
      select
        1
      from
        public.data_pages
      where
        data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
        data_pages.visibility = 'public'::public.data_page_visibility and
        data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
    )
  );

drop policy "Authorized users can SELECT published dashboard datasets" on storage.objects;

create policy "Authorized users can SELECT published data page datasets" on storage.objects for
select
  to authenticated using (
    bucket_id = 'published' and
    (
      exists (
        select
          1
        from
          public.data_pages
        where
          data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
          data_pages.snapshot_transition_kind in ('publish', 'abort_publish') and
          data_pages.snapshot_transition_revision = public.util__storage_object_snapshot_revision (storage.objects.name) and
          data_pages.snapshot_transition_target_visibility = 'public' and
          public.util__auth_user_can_update_resource (
            'data_page'::public.resource_type,
            data_pages.id
          ) and
          public.util__auth_user_may_select_data_page (data_pages.id)
      ) or
      (
        exists (
          select
            1
          from
            public.data_pages
          where
            data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
            data_pages.visibility = 'public'::public.data_page_visibility and
            data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
        ) and
        public.util__auth_user_may_select_data_page (
          public.util__storage_object_data_page_id (storage.objects.name)
        )
      )
    )
  );

drop policy "Authenticated users can UPLOAD published datasets" on storage.objects;

create policy "Authenticated users can UPLOAD published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy "Authenticated users can UPDATE published datasets" on storage.objects;

create policy "Authenticated users can UPDATE published datasets" on storage.objects
for update
  to authenticated using (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  )
with
  check (
    bucket_id = 'published' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy "Authenticated users can DELETE published datasets" on storage.objects;

create policy "Authenticated users can DELETE published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);

drop policy "Users can SELECT private published datasets" on storage.objects;

--
-- Bucket `published-private` (workspace-only snapshots). Same object paths as
-- `published`; only the bucket varies with visibility. Editors may read staged
-- objects for the exact active publish claim. Viewer-level access starts only
-- after the data page commits workspace visibility.
--
create policy "Users can SELECT private published datasets" on storage.objects for
select
  to authenticated using (
    bucket_id = 'published-private' and
    (
      exists (
        select
          1
        from
          public.data_pages
        where
          data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
          data_pages.snapshot_transition_kind in ('publish', 'abort_publish') and
          data_pages.snapshot_transition_revision = public.util__storage_object_snapshot_revision (storage.objects.name) and
          data_pages.snapshot_transition_target_visibility = 'workspace' and
          public.util__auth_user_can_update_resource (
            'data_page'::public.resource_type,
            data_pages.id
          ) and
          public.util__auth_user_may_select_data_page (data_pages.id)
      ) or
      (
        exists (
          select
            1
          from
            public.data_pages
          where
            data_pages.id = public.util__storage_object_data_page_id (storage.objects.name) and
            data_pages.visibility = 'workspace'::public.data_page_visibility and
            data_pages.snapshot_revision = public.util__storage_object_snapshot_revision (storage.objects.name)
        ) and
        public.util__auth_user_may_select_data_page (
          public.util__storage_object_data_page_id (storage.objects.name)
        )
      )
    )
  );

drop policy "Users can UPLOAD private published datasets" on storage.objects;

create policy "Users can UPLOAD private published datasets" on storage.objects for insert to authenticated
with
  check (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy "Users can UPDATE private published datasets" on storage.objects;

create policy "Users can UPDATE private published datasets" on storage.objects
for update
  to authenticated using (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  )
with
  check (
    bucket_id = 'published-private' and
    private.util__auth_user_can_write_data_page_snapshot_object (
      storage.objects.bucket_id,
      storage.objects.name
    )
  );

drop policy "Users can DELETE private published datasets" on storage.objects;

create policy "Users can DELETE private published datasets" on storage.objects for delete to authenticated using (
  bucket_id = 'published-private' and
  private.util__auth_user_can_delete_data_page_snapshot_object (
    storage.objects.bucket_id,
    storage.objects.name
  )
);

-- The functions above replace these. Nothing points to them any more.

drop function private.dashboards__assert_shareable_within_limit (uuid);

drop function private.dashboards__snapshot_claim_is_valid (public.data_pages, public.data_pages);

drop function private.dashboards__snapshot_progress_is_valid (public.data_pages, public.data_pages);

drop function private.dashboards__snapshot_settlement_is_valid (public.data_pages, public.data_pages);

drop function private.dashboards__snapshot_state_is_unchanged (public.data_pages, public.data_pages);

drop function public.util__auth_user_may_select_dashboard (uuid);

drop function public.util__dashboard_counts_as_shareable (uuid);

-- Reports
alter view analytics.activation rename column first_dashboard_published_at to first_data_page_published_at;

alter view analytics.activation rename column days_to_first_dashboard_published to days_to_first_data_page_published;

create or replace view analytics.activation as
select
  w.id as workspace_id,
  w.created_at as workspace_created_at,
  min(e.created_at) filter (
    where
      e.event_name = 'dataset.imported'
  ) as first_dataset_at,
  min(e.created_at) filter (
    where
      e.event_name = 'query.ran'
  ) as first_query_at,
  min(e.created_at) filter (
    where
      e.event_name = 'data_page.published'
  ) as first_data_page_published_at,
  extract(
    epoch
    from
      (
        min(e.created_at) filter (
          where
            e.event_name = 'dataset.imported'
        ) - w.created_at
      )
  ) / 86400 as days_to_first_dataset,
  extract(
    epoch
    from
      (
        min(e.created_at) filter (
          where
            e.event_name = 'query.ran'
        ) - w.created_at
      )
  ) / 86400 as days_to_first_query,
  extract(
    epoch
    from
      (
        min(e.created_at) filter (
          where
            e.event_name = 'data_page.published'
        ) - w.created_at
      )
  ) / 86400 as days_to_first_data_page_published
from
  public.workspaces w
  left join public.usage_analytics_events e on e.workspace_id = w.id
group by
  w.id,
  w.created_at
order by
  w.created_at desc;

drop policy "Authenticated users can INSERT analytics events for workspaces they belong to" on public.usage_analytics_events;

create policy "Authenticated users can INSERT analytics events for workspaces they belong to" on public.usage_analytics_events for insert to authenticated
with
  check (
    user_id = (
      select
        auth.uid ()
    ) and
    client in ('web', 'desktop') and
    event_name in (
      'dataset.imported',
      'query.ran',
      'query.failed',
      'data_page.published',
      'data_page.share_settings_updated',
      'data_page.unpublished',
      'data_page.block_added_via_chat',
      'data_page.filter_changed',
      'data_page.pdf_export_opened',
      'data_page.pdf_exported',
      'chat.message_sent',
      'chat.sql_generated',
      'nux.started',
      'nux.milestone_completed',
      'nux.dismissed',
      'nux.completed',
      'nux.restarted'
    ) and
    (
      workspace_id is null or
      exists (
        select
          1
        from
          public.workspace_memberships m
        where
          m.workspace_id = usage_analytics_events.workspace_id and
          m.user_id = (
            select
              auth.uid ()
          )
      )
    )
  );

-- Saved values that hold the old names
--
-- Nobody edited anything, so the triggers that record an edit are off.
alter table public.comments disable trigger user;

alter table public.workspace_invites disable trigger user;

alter table public.user_nux_progress disable trigger user;

-- What a comment mentions. The same characters typed by a person are stored
-- with escaped quotes, so they never match.
update public.comments
set
  body = replace(
    replace(body::text, '"gadgetType": "dashboard"', '"gadgetType": "data_page"'),
    '"gadgetType": "dashboard_tile"',
    '"gadgetType": "data_page_tile"'
  )::jsonb
where
  body::text like '%"gadgetType": "dashboard%';

update public.comment_revisions
set
  body = replace(
    replace(body::text, '"gadgetType": "dashboard"', '"gadgetType": "data_page"'),
    '"gadgetType": "dashboard_tile"',
    '"gadgetType": "data_page_tile"'
  )::jsonb
where
  body::text like '%"gadgetType": "dashboard%';

-- The roles an invited person gets
update public.workspace_invites
set
  role_overrides = replace(role_overrides::text, '"app": "dashboards"', '"app": "data_pages"')::jsonb
where
  role_overrides::text like '%"app": "dashboards"%';

-- The tutorial and its steps
alter table public.user_nux_progress
alter column tutorial_key
set default 'first_data_page';

-- A website from the other side of the rename can still be open, and on load it
-- adds a row under its own tutorial name. The row that holds the progress is
-- the one renamed below, so the added one goes first.
delete from public.user_nux_progress as stray
where
  stray.tutorial_key = 'first_data_page' and
  exists (
    select
      1
    from
      public.user_nux_progress as kept
    where
      kept.user_id = stray.user_id and
      kept.tutorial_key = 'first_dashboard'
  );

update public.user_nux_progress
set
  tutorial_key = replace(tutorial_key, 'first_dashboard', 'first_data_page'),
  completed_milestones = array_replace(
    array_replace(completed_milestones, 'build_dashboard', 'build_data_page'),
    'share_dashboard',
    'share_data_page'
  )
where
  tutorial_key = 'first_dashboard' or
  completed_milestones && array['build_dashboard', 'share_dashboard'];

alter table public.comments enable trigger user;

alter table public.workspace_invites enable trigger user;

alter table public.user_nux_progress enable trigger user;

-- Usage events, so that reports do not split in two
update public.usage_analytics_events
set
  event_name = regexp_replace(event_name, '^dashboard\.', 'data_page.'),
  payload = case jsonb_typeof(payload)
    when 'object' then (
      select
        coalesce(
          jsonb_object_agg(
            case detail.key
              when 'dashboardId' then 'dataPageId'
              else detail.key
            end,
            case
              when detail.key in (
                'milestoneKey',
                'outcome',
                'pageApp',
                'resourceType',
                'startedAtMilestone',
                'surface'
              ) then replace(detail.value::text, 'dashboard', 'data_page')::jsonb
              else detail.value
            end
          ),
          '{}'::jsonb
        )
      from
        jsonb_each(payload) as detail
    )
    else payload
  end
where
  event_name like 'dashboard.%' or
  payload::text like '%dashboard%';

