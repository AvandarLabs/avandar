/**
 * Who had access through a role when records were deleted: the workspace's
 * owner and the app roles of each role group, by id. Proof of deletion with the
 * same workspace and time uses the row, so one deletion stores it once.
 */
create table private.sync_deletion_roles (
  workspace_id uuid not null references public.workspaces (id) on update cascade on delete cascade,
  -- When the deleting transaction began
  deleted_at timestamptz not null default now(),
  -- Null once that person's account is erased
  workspace_owner_id uuid references auth.users (id) on update cascade on delete set null,
  -- `{role_group_id: {app: role}}`
  app_roles jsonb not null,
  primary key (workspace_id, deleted_at)
);

alter table private.sync_deletion_roles enable row level security;

create index sync_deletion_roles__workspace_owner on private.sync_deletion_roles (workspace_owner_id);
