/**
 * RLS for `data_pages`. Requires `16.utils.resource-permissions`.
 *
 * Resource CRUD matrix (effective role on the row):
 *   viewer: SELECT
 *   editor: SELECT, INSERT (new row in workspace), UPDATE
 *   admin: SELECT, INSERT, UPDATE, DELETE
 *
 * The role is necessary but no longer sufficient. The durable snapshot
 * transition in `10.data_pages.sql` adds a state requirement to three of the
 * four verbs:
 *
 *   SELECT - also uses `util__auth_user_may_select_data_page`, so workspace
 *            editors cannot read other members' unrestricted rows without an
 *            explicit share, and a `draft` needs edit rights rather than mere
 *            read access.
 *   INSERT - draft-only, and with no transition claim. A data page can reach
 *            `workspace` or `public` only through the guarded two-step
 *            transition, never by being born there.
 *   UPDATE - editor rights, EXCEPT on a row already claimed for `delete`,
 *            which takes delete rights. Otherwise an editor could settle or
 *            interfere with an admin's pending delete.
 *   DELETE - admin rights AND a settled `delete` claim on the row. A data page
 *            cannot be removed until its snapshot objects have been cleaned up
 *            under that claim.
 */
create policy "Anon can read public data pages" on public.data_pages for
select
  to anon using (public.data_pages.is_public = true);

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

create policy "Users with editor app role can insert data pages" on public.data_pages for insert to authenticated
with
  check (
    public.util__auth_user_can_insert_workspace_resource (
      public.data_pages.workspace_id,
      'data_page'::public.resource_type,
      public.data_pages.owner_id
    ) and
    public.data_pages.snapshot_transition_kind is null and
    -- A data page is always born a draft. Publication is reachable only through
    -- the guarded two-step snapshot transition, so
    -- `tr__data_pages__enforce_publish_publicly` does not have to be duplicated
    -- for INSERT. Without this, a plain editor could insert a row that is
    -- already `public`, which is anon-readable, squats the global slug
    -- namespace, and can point at a chosen `snapshot_revision`.
    public.data_pages.visibility = 'draft'::public.data_page_visibility
  );

create policy "Users with editor access can update data pages" on public.data_pages
for update
  to authenticated using (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages.id
    ) and
    (
      public.data_pages.snapshot_transition_kind is distinct from 'delete'::public.data_page_snapshot_transition_kind or
      public.util__auth_user_can_delete_resource (
        'data_page'::public.resource_type,
        public.data_pages.id
      )
    )
  )
with
  check (
    public.util__auth_user_can_update_resource (
      'data_page'::public.resource_type,
      public.data_pages.id
    ) and
    (
      public.data_pages.snapshot_transition_kind is distinct from 'delete'::public.data_page_snapshot_transition_kind or
      public.util__auth_user_can_delete_resource (
        'data_page'::public.resource_type,
        public.data_pages.id
      )
    ) and
    public.util__is_workspace_member (
      public.data_pages.workspace_id,
      public.data_pages.owner_id
    )
  );

-- Deleting a data page through the Data API is the last step of a `delete`
-- transition, never a standalone act. Admin rights alone are not enough: the
-- row must already hold a `delete` claim, which is what proves the caller went
-- through `10.data_pages.sql`'s claim path and cleaned up the snapshot objects
-- first.
--
-- What a `delete` claim looks like is defined ONCE, by the `delete` arm of
-- `data_pages__snapshot_transition_consistent` in `10.data_pages.sql`. That
-- constraint is validated, so every row in the table satisfies it, and
-- `snapshot_transition_kind = 'delete'` therefore implies the whole arm: a
-- non-null revision that is neither the reserved all-zero uuid nor the live
-- `snapshot_revision`, a null target visibility, a non-null prior visibility,
-- `visibility = 'draft'`, and `snapshot_revision` equal to the recorded prior
-- revision. Restating those seven conditions here would be a second copy of a
-- definition that is still evolving, and the failure mode of a divergent copy
-- is silent: RLS filters the row out, DELETE reports zero rows, and the caller
-- is told the data page was removed when it was not.
--
-- The dependency is pinned by `data_pages_delete_relies_on_the_claim_constraint`
-- in `supabase/tests/database/data_pages/durable_snapshot_transitions.test.sql`,
-- which fails if the constraint is dropped or left NOT VALID.
--
-- SCOPE. This governs `authenticated` only, which is the whole of the Data API
-- surface but not the whole of the system. `service_role` holds BYPASSRLS and
-- the `workspaces` foreign key cascades on delete, so a workspace deletion
-- removes data page rows without any claim. Snapshot object cleanup for those
-- paths is the caller's job, not this policy's; see the workspace delete route.
create policy "Users with admin access can delete data pages" on public.data_pages for delete to authenticated using (
  public.util__auth_user_can_delete_resource (
    'data_page'::public.resource_type,
    public.data_pages.id
  ) and
  public.data_pages.snapshot_transition_kind = 'delete'::public.data_page_snapshot_transition_kind
);
