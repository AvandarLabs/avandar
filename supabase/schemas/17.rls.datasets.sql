/**
 * RLS for `datasets`. Requires `16.utils.resource-permissions`.
 *
 * Resource CRUD matrix (effective role on the row):
 *   viewer: SELECT
 *   editor: SELECT, INSERT (new row in workspace), UPDATE
 *   admin: SELECT, INSERT, UPDATE, DELETE
 *
 * SELECT follows `private.util__person_may_select_resource`, so workspace
 * editors cannot read other members' unrestricted rows without an explicit
 * share.
 *
 * Policies on `datasets` and on the tables under it accept the same rows in one
 * of two ways:
 * - Normally they ask the access rule about each row, which is cheapest for a
 *   statement that reads a few rows.
 * - While `sync.reads_in_bulk` is `on`, they read the ids below once per query
 *   as a hashed set. A workspace holds far more columns than datasets, and most
 *   of its datasets share one owner, restriction and set of shares, so each
 *   distinct combination is checked once. Building the set costs as much for
 *   one row as for all of them, so only `sync_pull` turns this on.
 *
 * Any caller can turn the setting on, so it must never change which rows are
 * accepted.
 *
 * The planner weighs both ways, although only one of them runs. The two
 * functions that return the ids therefore declare almost no rows or cost.
 * Larger estimates would make it read a whole table to find a few rows.
 */
/**
 * What decides access to each dataset the signed-in person could hold a role
 * on. Only its owner and the members of its workspace can, so the rest are
 * left out unchecked.
 */
create or replace function private.datasets__auth_user_access_facts () returns table (dataset_id uuid, facts jsonb) language sql stable
set
  search_path = '' as $$
  select ds.id, private.util__resource_access_facts ('dataset', ds.id)
  from public.datasets ds
  where
    ds.owner_id = (select auth.uid ()) or
    ds.workspace_id = any (
      array(select unnest(public.util__get_auth_user_workspaces ()))
    );
$$;

-- Reached only from the two SECURITY DEFINER functions below.
revoke
execute on function private.datasets__auth_user_access_facts ()
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * The bulk form of `util__auth_user_can_access_resource` at the viewer level:
 * the ids of exactly the datasets it accepts for the signed-in person.
 */
create or replace function private.datasets__auth_user_viewable_ids () returns setof uuid language sql security definer stable rows 1 cost 1
set
  search_path = '' as $$
  with datasets as materialized (
    select dataset_id, facts from private.datasets__auth_user_access_facts ()
  ), kinds as materialized (
    select distinct facts from datasets
  )
  select datasets.dataset_id
  from kinds
  join datasets using (facts)
  where
    private.util__person_resource_role (
      (select auth.uid ()), 'dataset', kinds.facts
    ) is not null;
$$;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
revoke
execute on function private.datasets__auth_user_viewable_ids ()
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.datasets__auth_user_viewable_ids () to authenticated;

/**
 * The bulk form of `util__auth_user_may_select_dataset`: the ids of exactly
 * the datasets it accepts for the signed-in person.
 */
create or replace function private.datasets__auth_user_selectable_ids () returns setof uuid language sql security definer stable rows 1 cost 1
set
  search_path = '' as $$
  with datasets as materialized (
    select dataset_id, facts from private.datasets__auth_user_access_facts ()
  ), kinds as materialized (
    select distinct facts from datasets
  )
  select datasets.dataset_id
  from kinds
  join datasets using (facts)
  where
    private.util__person_may_select_resource (
      (select auth.uid ()), 'dataset', kinds.facts
    );
$$;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
revoke
execute on function private.datasets__auth_user_selectable_ids ()
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.datasets__auth_user_selectable_ids () to authenticated;

-- The inline owner short-circuit lets the row owner pass SELECT RLS without
-- the helper finding the row. Required so `INSERT ... RETURNING *` works for
-- the inserting user: during INSERT, the helper's internal SELECT cannot see
-- the just-inserted row and would otherwise leave it out.
create policy "User can select datasets they have permissions for" on public.datasets for
select
  to authenticated using (
    public.datasets.owner_id = (
      select
        auth.uid ()
    ) or
    case
      when (
        select
          current_setting('sync.reads_in_bulk', true) = 'on'
      ) then public.datasets.id in (
        select
          private.datasets__auth_user_selectable_ids ()
      )
      else public.util__auth_user_may_select_dataset (public.datasets.id)
    end
  );

create policy "Users with editor app role can insert datasets" on public.datasets for insert to authenticated
with
  check (
    public.util__auth_user_can_insert_workspace_resource (
      public.datasets.workspace_id,
      'dataset'::public.resource_type,
      public.datasets.owner_id
    )
  );

create policy "Users with editor access can update datasets" on public.datasets
for update
  to authenticated using (
    public.util__auth_user_can_update_resource (
      'dataset'::public.resource_type,
      public.datasets.id
    )
  )
with
  check (
    public.util__auth_user_can_update_resource (
      'dataset'::public.resource_type,
      public.datasets.id
    ) and
    public.util__is_workspace_member (
      public.datasets.workspace_id,
      public.datasets.owner_id
    )
  );

create policy "Users with admin access can delete datasets" on public.datasets for delete to authenticated using (
  public.util__auth_user_can_delete_resource (
    'dataset'::public.resource_type,
    public.datasets.id
  )
);
