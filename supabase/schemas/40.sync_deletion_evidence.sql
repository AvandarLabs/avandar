/**
 * Proof that a synced record was deleted, and who could read it at that time.
 *
 * A record that disappears from a person's view was either deleted or closed
 * to them. `private.sync_missing_reason` uses these rows to tell the two
 * apart, for that person only. A row holds ids, flags and roles, never a name
 * or any content.
 *
 * A record is its table, its key and its workspace together. The same key in
 * another workspace names another record, and so does the same key once its
 * record was deleted. Every deletion therefore has its own proof.
 *
 * Nothing expires. A row lasts as long as its workspace and the account of the
 * person whose record it was. The table lives in `private`, which PostgREST
 * does not serve, and grants nothing to any Data API role.
 */
create table private.sync_deletion_evidence (
  -- Table the record was in
  table_id text not null,
  -- Primary key of the deleted record
  row_id uuid not null,
  -- Workspace of the record. Null for a record outside every workspace
  workspace_id uuid references public.workspaces (id) on update cascade on delete cascade,
  -- The person whose record it was. Erasing their account removes the proof
  owner_id uuid references auth.users (id) on update cascade on delete cascade,
  -- When the deleting transaction began
  deleted_at timestamptz not null default now(),
  -- `resource`: access facts of a deleted dataset, dashboard or map.
  -- `datasets`: the datasets that decided who could read any other record,
  -- each `{id, facts}`. `facts` is absent when that dataset was deleted in the
  -- same transaction, because its own row here holds them.
  -- `layout_id`: the crosswalk layout of a record whose readers follow one. A
  -- layout that still exists decides who may read the record today.
  -- `deleted_by`: the person who deleted the record, by id. Null when no
  -- signed-in person did
  facts jsonb not null default '{}'::jsonb,
  -- Previous writers of a kept version who could still read the record just
  -- before it was deleted
  previous_writer_ids uuid[] not null default '{}'::uuid[],
  -- Names this deletion. The kept versions of the record carry it
  id uuid primary key default gen_random_uuid(),
  -- The order of deletions. Transactions can end in another order than they
  -- began, so `deleted_at` does not show it
  position bigint generated always as identity,
  constraint sync_deletion_evidence__deletion unique nulls not distinct (
    table_id,
    row_id,
    workspace_id,
    deleted_at
  )
);

alter table private.sync_deletion_evidence enable row level security;

create index sync_deletion_evidence__workspace on private.sync_deletion_evidence (workspace_id);

create index sync_deletion_evidence__owner on private.sync_deletion_evidence (owner_id);
