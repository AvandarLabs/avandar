import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { seedApplyCase } from "./applyFixture.mjs";
import { applyDuringWrite, assertStoredNothing } from "./concurrentApply.mjs";
import {
  RestClient,
  asCaller,
  db,
  envelope,
  ids,
  roles,
  userId,
  workspaceId,
} from "./fixture.mjs";

test("apply: kept versions go with their workspace", async () => {
  const workspace = randomUUID();
  const group = randomUUID();
  const right = randomUUID();
  const admin = ids.get(userId(roles.admin));
  try {
    await db`insert into public.workspaces (id,owner_id,name,slug)
      values (${workspace},${admin},'Kept versions',${workspace})`;
    await db`insert into public.workspace_memberships (workspace_id,user_id,role_group_id)
      select ${workspace},${admin},id from public.role_groups
      where workspace_id=${workspace} and name='Global Admin'`;
    await db`insert into public.role_groups (id,workspace_id,name)
      values (${group},${workspace},'Custom')`;
    await db`insert into public.role_group_app_roles (id,role_group_id,app,role)
      values (${right},${group},'data_sources','viewer')`;

    const operationIds = [];
    for (const scope of [workspace, null, workspaceId, randomUUID()]) {
      const operationId = randomUUID();
      const { body } = await RestClient.applyUntilSettled("admin", {
        contract: 1,
        workspaceId: scope,
        operationId,
        changes: [
          {
            table: "role_group_app_roles",
            key: right,
            kind: "update",
            from: { role: "admin" },
            data: { role: operationIds.length % 2 ? "viewer" : "editor" },
          },
          {
            table: "workspaces",
            key: workspace,
            kind: "update",
            from: { name: "Older" },
            data: { name: `Renamed ${operationIds.length}` },
          },
        ],
      });
      assert.equal(body.status, "accepted");
      operationIds.push(operationId);
    }
    const kept = await db`select id, table_id, workspace_id
      from public.sync_replaced_versions where operation_id in ${db(operationIds)}`;
    assert.equal(kept.length, operationIds.length * 2);
    assert.ok(kept.every((version) => version.workspace_id === workspace));

    const pulled = await RestClient.pull(
      "admin",
      envelope("sync_replaced_versions"),
    );
    const received = new Set(
      pulled.changes.sync_replaced_versions.map(({ key }) => key),
    );
    assert.ok(
      kept.every(({ id }) => received.has(id)),
      "an account pull still returns them",
    );

    await db`delete from public.workspaces where id=${workspace}`;
    const remaining = await db`select id from public.sync_replaced_versions
      where operation_id in ${db(operationIds)}`;
    assert.equal(remaining.length, 0);
  } finally {
    await db`delete from public.workspaces where id=${workspace}`;
  }
});

test("apply: upsert retries after an ordinary same-key insert and keeps the inserted value", async () => {
  const record = await seedApplyCase();
  const key = randomUUID();
  const data = {
    id: key,
    workspace_id: workspaceId,
    concept_id: record.concept,
    status_id: record.status,
    external_id: key,
    name: "Offline change",
  };
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "update",
        from: { name: "Earlier value" },
        data: { name: "Batch change" },
      },
      {
        table: "individuals",
        key,
        kind: "upsert",
        from: { name: "Earlier value" },
        data,
      },
    ],
  };
  const first = await applyDuringWrite({
    writeAs: "editor",
    write: (
      sql,
    ) => sql`insert into public.individuals ${sql({ ...data, name: "Ordinary insert" })}
      returning pg_backend_pid() as writer`,
    applyAs: "owner",
    operation,
  });
  const readName = async (id) => {
    const [row] = await asCaller(
      "owner",
      (sql) => sql`select name from public.individuals where id=${id}`,
    );
    return row?.name;
  };
  await assertStoredNothing(first, operation, [
    "Ordinary insert",
    "Offline change",
    "Batch change",
  ]);
  assert.equal(
    await readName(key),
    "Ordinary insert",
    "the unobserved insert survives the first attempt",
  );
  assert.equal(
    await readName(record.id),
    "Apply record",
    "the earlier write rolls back",
  );

  const { body } = await RestClient.applyUntilSettled("owner", operation);
  assert.equal(body.status, "accepted");
  assert.equal(await readName(key), data.name);
  assert.equal(await readName(record.id), "Batch change");
  assert.deepEqual(
    (await RestClient.apply("owner", operation)).body,
    body,
    "the accepted batch replays",
  );
  const versions = await asCaller(
    "owner",
    (sql) => sql`select field_name, value
    from public.sync_replaced_versions where operation_id=${operation.operationId} and row_id=${key}`,
  );
  assert.deepEqual(
    [...versions],
    [{ field_name: "name", value: "Ordinary insert" }],
  );
});

/** A case with one comment by the editor, as the deleting admin reads it. */
async function _seedCommentedCase() {
  const record = await seedApplyCase();
  const comment = randomUUID();
  await asCaller(
    "editor",
    (sql) =>
      sql`insert into public.comments ${sql({
        id: comment,
        workspace_id: workspaceId,
        individual_id: record.id,
        body: { type: "doc" },
        body_text: "Original comment",
      })}`,
  );
  const [observed] = await asCaller(
    "admin",
    (sql) => sql`select
    (select to_jsonb(i) from public.individuals i where id=${record.id}) as from,
    (select encode(sha256(convert_to(jsonb_agg(to_jsonb(c) order by to_jsonb(c)::text collate "C")::text,'UTF8')),'hex')
      from (select id, updated_at from public.comments where individual_id=${record.id}) c) as digest`,
  );
  const remove = (onlyIfUnchanged) => ({
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "delete",
        onlyIfUnchanged,
        from: observed.from,
        children: [
          {
            table: "comments",
            column: "individual_id",
            columns: ["id", "updated_at"],
            digest: observed.digest,
          },
        ],
      },
    ],
  });
  return { record, comment, remove };
}

async function _countCases({ record }) {
  const [{ cases }] =
    await db`select count(*)::int as cases from public.individuals where id=${record.id}`;
  return cases;
}

const NEWER_TEXT = "Newer words";
const commentWrites = {
  edited:
    ({ comment }) =>
    (sql) =>
      sql`update public.comments set body_text=${NEWER_TEXT}
    where id=${comment} returning pg_backend_pid() as writer`,
  added:
    ({ record }) =>
    (sql) =>
      sql`insert into public.comments ${sql({
        id: randomUUID(),
        workspace_id: workspaceId,
        individual_id: record.id,
        body: { type: "doc" },
        body_text: NEWER_TEXT,
      })} returning pg_backend_pid() as writer`,
  "given a reaction":
    ({ comment }) =>
    (sql) =>
      sql`insert into public.comment_reactions
    (comment_id,workspace_id,kind) values (${comment},${workspaceId},'like')
    returning pg_backend_pid() as writer`,
};
for (const [event, outcome] of [
  ["edited", "changed"],
  ["added", "changed"],
  // The request names the comments it saw. It says nothing about reactions.
  ["given a reaction", "accepted"],
]) {
  test(`apply: strict case delete rolls back when a comment is ${event} and retries as ${outcome}`, async () => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(true);
    const first = await applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      applyAs: "admin",
      operation,
    });
    await assertStoredNothing(first, operation, [
      NEWER_TEXT,
      "Original comment",
      "Apply record",
    ]);
    assert.equal(
      await _countCases(seeded),
      1,
      "the case stays after the first attempt",
    );
    const { body } = await RestClient.applyUntilSettled("admin", operation);
    assert.equal(body.reason ?? body.status, outcome);
    assert.equal(await _countCases(seeded), outcome === "accepted" ? 0 : 1);
  });

  test(`apply over REST: strict case delete is ${outcome} when a comment is ${event} meanwhile`, async (t) => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(true);
    // PostgREST can repeat the transaction itself. Check only the outcome.
    const { attempts, body } = await applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      operation,
      send: () => RestClient.applyUntilSettled("admin", operation),
    });
    assert.equal(body.reason ?? body.status, outcome);
    assert.equal(await _countCases(seeded), outcome === "accepted" ? 0 : 1);
    t.diagnostic(`${attempts} request(s)`);
  });
}

for (const event of ["edited", "added"]) {
  test(`apply: ordinary case delete keeps the text of a comment being ${event}`, async () => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(false);
    const first = await applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      applyAs: "admin",
      operation,
    });
    await assertStoredNothing(first, operation, [
      NEWER_TEXT,
      "Original comment",
      "Apply record",
    ]);
    const { body } = await RestClient.applyUntilSettled("admin", operation);
    assert.equal(body.status, "accepted");
    const [kept] =
      await db`select jsonb_agg(comment->>'body_text') as texts
      from public.sync_replaced_versions, jsonb_array_elements(value) comment
      where operation_id=${operation.operationId} and field_name like 'children:comments:%'`;
    assert.ok(
      kept.texts.includes(NEWER_TEXT),
      "the newer text is kept with the deleted case",
    );
  });
}
