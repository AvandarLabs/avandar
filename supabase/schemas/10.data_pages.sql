create table public.data_pages (
  -- Primary key
  id uuid primary key default gen_random_uuid(),
  -- Workspace this data page belongs to
  workspace_id uuid not null references public.workspaces (id) on update cascade on delete cascade,
  -- User id of the owner. We cannot delete users that still own a data page
  owner_id uuid not null default auth.uid () references auth.users (id) on update cascade on delete no action,
  -- User profile id of the owner for this workspace. We cannot
  -- remove users from a workspace if they still own a data page.
  owner_profile_id uuid not null references public.user_profiles (id) on update cascade on delete no action,
  -- Timestamp of when the data page was created.
  created_at timestamptz not null default now(),
  -- Timestamp of when the data page was last updated.
  updated_at timestamptz not null default now(),
  -- Name of the data page
  name text not null,
  -- Description of the data page
  description text,
  -- Publication state. See `00.enum.data_page_visibility.sql`.
  visibility public.data_page_visibility not null default 'draft',
  -- Whether the data page is public. Derived from `visibility` rather than
  -- stored, so the anon RLS policy in `17.rls.data_pages.sql`, the `is_public`
  -- short-circuits in `16.utils.resource-permissions.sql`, and every read-side
  -- TS call site keep working with no edit.
  --
  -- Declared immediately AFTER `visibility` on purpose: a generated column has
  -- to be able to see the column it reads. This is the one place we do not
  -- follow the "append new columns at the end" convention.
  is_public boolean generated always as (
    visibility = 'public'::public.data_page_visibility
  ) stored not null,
  -- Optional unique slug for sharing/data page URLs
  slug text,
  -- The data page's full config as a JSON blob
  config jsonb not null,
  -- When true, tag-based app roles do not apply; shares still can
  is_restricted boolean not null default false,
  -- UUID of the complete snapshot generation readers may access. The all-zero
  -- UUID is reserved for objects stored at the legacy unversioned path.
  snapshot_revision uuid,
  -- Durable, mutually-exclusive snapshot transition claim. For publish the
  -- revision is also the staged object generation. Cleanup transitions use it
  -- as an opaque token while retaining the prior reader boundary explicitly.
  snapshot_transition_kind public.data_page_snapshot_transition_kind,
  snapshot_transition_revision uuid,
  snapshot_transition_prior_revision uuid,
  snapshot_transition_prior_visibility public.data_page_visibility,
  snapshot_transition_target_visibility public.data_page_visibility,
  -- What the page was started as. The new editor always sends a value.
  page_type public.data_page_type not null default 'dashboard',
  constraint data_pages__settled_snapshot_consistent check (
    snapshot_transition_kind is not null or
    (
      visibility = 'draft' and
      snapshot_revision is null
    ) or
    (
      visibility in ('workspace', 'public') and
      snapshot_revision is not null
    )
  ),
  constraint data_pages__snapshot_transition_consistent check (
    (
      snapshot_transition_kind is null and
      snapshot_transition_revision is null and
      snapshot_transition_prior_revision is null and
      snapshot_transition_prior_visibility is null and
      snapshot_transition_target_visibility is null
    ) or
    (
      snapshot_transition_kind is not null and
      snapshot_transition_revision is not null and
      snapshot_transition_revision <> '00000000-0000-0000-0000-000000000000'::uuid and
      snapshot_transition_revision is distinct from snapshot_revision and
      snapshot_transition_prior_visibility is not null and
      (
        (
          snapshot_transition_kind in ('publish', 'abort_publish') and
          snapshot_transition_target_visibility in ('workspace', 'public') and
          visibility = snapshot_transition_prior_visibility and
          snapshot_revision is not distinct from snapshot_transition_prior_revision
        ) or
        (
          snapshot_transition_kind in ('unpublish', 'delete') and
          snapshot_transition_target_visibility is null and
          visibility = 'draft' and
          snapshot_revision is not distinct from snapshot_transition_prior_revision
        )
      )
    )
  )
);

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

revoke all on function private.data_pages__snapshot_state_is_unchanged (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

revoke all on function private.data_pages__snapshot_claim_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

revoke all on function private.data_pages__snapshot_progress_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

revoke all on function private.data_pages__snapshot_settlement_is_valid (public.data_pages, public.data_pages)
from
  public,
  anon,
  authenticated,
  service_role;

revoke all on function private.data_pages__validate_snapshot_transition_update ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__data_pages__validate_snapshot_transition_update before
update of visibility,
snapshot_revision,
snapshot_transition_kind,
snapshot_transition_revision,
snapshot_transition_prior_revision,
snapshot_transition_prior_visibility,
snapshot_transition_target_visibility on public.data_pages for each row
execute function private.data_pages__validate_snapshot_transition_update ();

-- Enable row level security
-- RLS and policies: `17.rls.data_pages.sql`
-- (after `16.utils__permissions.sql` defines resource helper functions).
alter table public.data_pages enable row level security;

-- Data API privileges.
grant
select
,
  insert,
update,
delete on table public.data_pages to authenticated,
service_role;

-- The only table `anon` can reach, via the public data page link.
grant
select
  on table public.data_pages to anon;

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

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no
-- Data API role needs a grant for the trigger to fire.
revoke
execute on function public.data_pages__prevent_workspace_id_change ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__data_pages__prevent_workspace_id_change before
update of workspace_id on public.data_pages for each row
execute function public.data_pages__prevent_workspace_id_change ();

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

revoke all on function private.data_pages__enforce_publish_publicly ()
from
  public,
  anon,
  authenticated,
  service_role;

-- `update of visibility, snapshot_transition_target_visibility` narrows the
-- trigger to statements that mention either column at all; the OLD comparisons
-- above are what make it exact.
create trigger tr__data_pages__enforce_publish_publicly before
update of visibility,
snapshot_transition_target_visibility on public.data_pages for each row
execute function private.data_pages__enforce_publish_publicly ();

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

revoke all on function private.data_pages__keep_publish_settings_apart ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__data_pages__keep_publish_settings_apart before insert or
update of config,
snapshot_revision on public.data_pages for each row
execute function private.data_pages__keep_publish_settings_apart ();

create trigger tr__data_pages__set_updated_at before
update on public.data_pages for each row
execute function public.util__set_updated_at ();

-- Indexes to improve performance
create index idx_data_pages__slug on public.data_pages (slug);

create index idx_data_pages__workspace_owner on public.data_pages (workspace_id, owner_id);

-- Vanity slugs live in two namespaces because they are served from two URLs.
--
-- Public data pages resolve at `/d/<slug>` for an anonymous visitor who has no
-- workspace context, so their slugs must be globally unique.
create unique index data_pages__slug_unique_when_public on public.data_pages (slug)
where
  visibility = 'public'::public.data_page_visibility and
  slug is not null;

-- Workspace-only data pages resolve at `/<workspaceSlug>/d/<slug>`, so they
-- only need to be unique inside their workspace. Scoping them here rather than
-- globally stops a data page nobody outside the workspace can see from
-- squatting a name every other tenant then cannot use.
create unique index data_pages__slug_unique_per_workspace_when_internal on public.data_pages (workspace_id, slug)
where
  visibility = 'workspace'::public.data_page_visibility and
  slug is not null;
