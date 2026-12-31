import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { applyDuringWrite, assertStoredNothing } from "./concurrentApply.mjs";
import { RestClient, asCaller, db, ids, roles, userId } from "./fixture.mjs";

async function _meetMembershipEdit(onlyIfUnchanged) {
  const workspace = randomUUID();
  const key = randomUUID();
  const admin = ids.get(userId(roles.admin));
  const viewer = ids.get(userId(roles.viewer));
  try {
    await db`insert into public.workspaces (id,owner_id,name,slug)
      values (${workspace},${admin},'Membership check',${workspace})`;
    await db`insert into public.workspace_memberships (id,workspace_id,user_id,role_group_id)
      select gen_random_uuid(),${workspace},${admin},id from public.role_groups
      where workspace_id=${workspace} and name='Global Admin'`;
    await db`insert into public.workspace_memberships (id,workspace_id,user_id,role_group_id)
      select ${key},${workspace},${viewer},id from public.role_groups
      where workspace_id=${workspace} and name='Global Viewer'`;
    const [{ id: editorGroup }] = await db`select id from public.role_groups
      where workspace_id=${workspace} and name='Global Editor'`;

    const read = async () => {
      const [membership] = await asCaller(
        "viewer",
        (sql) => sql`
        select to_jsonb(m) as row from public.workspace_memberships m where id=${key}`,
      );
      return membership?.row;
    };
    const remove = (from) => ({
      contract: 1,
      workspaceId: workspace,
      operationId: randomUUID(),
      changes: [
        {
          table: "workspace_memberships",
          key,
          kind: "delete",
          onlyIfUnchanged,
          from,
        },
      ],
    });
    const original = remove(await read());
    if (!onlyIfUnchanged) {
      // A stale field forces replacement metadata to be prepared before
      // the blocked delete, so the retry also tests its rollback.
      original.changes[0].from.role_group_id = randomUUID();
    }
    const rollback = new Error("roll back ordinary delete");
    await assert.rejects(
      asCaller("viewer", async (sql) => {
        const edit = await sql`update public.workspace_memberships
        set role_group_id=${editorGroup} where id=${key}`;
        assert.equal(
          edit.count,
          0,
          "the viewer cannot update their membership",
        );
        const deleted =
          await sql`delete from public.workspace_memberships where id=${key}`;
        assert.equal(
          deleted.count,
          1,
          "the viewer can delete their own membership",
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );

    const first = await applyDuringWrite({
      writeAs: "admin",
      write: (
        sql,
      ) => sql`update public.workspace_memberships set role_group_id=${editorGroup}
        where id=${key} returning pg_backend_pid() as writer`,
      applyAs: "viewer",
      operation: original,
    });
    await assertStoredNothing(first, original, [editorGroup, key]);
    const current = await read();
    assert.equal(
      current?.role_group_id,
      editorGroup,
      "the newer membership remains",
    );

    const second = await RestClient.applyUntilSettled("viewer", original);
    if (onlyIfUnchanged) {
      assert.deepEqual(second.body, {
        operationId: original.operationId,
        status: "refused",
        reason: "changed",
      });
      assert.deepEqual(
        (await RestClient.apply("viewer", original)).body,
        second.body,
        "the refusal replays",
      );
      const fresh = await RestClient.applyUntilSettled(
        "viewer",
        remove(current),
      );
      assert.equal(
        fresh.body.status,
        "accepted",
        "the viewer can still self-delete",
      );
    } else {
      assert.equal(
        second.body.status,
        "accepted",
        "the viewer can still self-delete",
      );
      const versions =
        await db`select value->>'role_group_id' as role from public.sync_replaced_versions
        where operation_id=${original.operationId} and field_name='$row'`;
      assert.deepEqual(
        [...versions],
        [{ role: editorGroup }],
        "retry retains the actual deleted version",
      );
    }
    assert.equal(await read(), undefined);
  } finally {
    await db`delete from public.workspaces where id=${workspace}`;
  }
}

test("apply: strict self-delete never removes a membership edited meanwhile", () =>
  _meetMembershipEdit(true));

test("apply: self-delete retains the membership version it actually removed", () =>
  _meetMembershipEdit(false));
