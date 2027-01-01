import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { seedApplyCase, storedBy } from "./applyFixture.mjs";
import {
  RestClient,
  asCaller,
  db,
  examples,
  fixtureId,
  ids,
  roles,
  tokens,
  userId,
  workspaceId,
} from "./fixture.mjs";

/** Sends one change under a new operation ID and returns the answer. */
async function _applyChange(role, change) {
  const { status, body } = await RestClient.apply(role, {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [change],
  });
  assert.equal(status, 200);
  return body;
}

/** Runs a test as a member who may edit case types but not assign cases. */
async function _asCaseTypeEditor(run) {
  const member = ids.get(userId(roles.singleShare));
  const group = randomUUID();
  await db`insert into public.role_groups (id,workspace_id,name)
    values (${group},${workspaceId},'Case type editors')`;
  await db`insert into public.role_group_app_roles (role_group_id,app,role)
    values (${group},'case_types','editor'), (${group},'case_records','viewer')`;
  await db`update public.workspace_memberships set role_group_id=${group}
    where workspace_id=${workspaceId} and user_id=${member}`;
  try {
    await run("singleShare");
  } finally {
    await db`update public.workspace_memberships set role_group_id=null
      where workspace_id=${workspaceId} and user_id=${member}`;
    await db`delete from public.role_groups where id=${group}`;
  }
}

/**
 * Sends a change that a database rule refuses, and checks that the answer
 * names the rule in the same words as the ordinary write.
 */
async function _assertSameRule({ role, change, reason, hint, write }) {
  const error = await asCaller(role, write).then(
    () => assert.fail(`the ordinary write breaks ${hint}`),
    (refusal) => refusal,
  );
  assert.equal(error.hint, hint);
  const answer = await _applyChange(role, change);
  assert.equal(answer.status, "refused");
  assert.equal(answer.reason, reason);
  assert.equal(answer.message, error.message);
  assert.equal(answer.hint, hint);
}

test("apply: the database test checks the digest examples of the contract", () => {
  const contract = JSON.parse(
    readFileSync(
      new URL("../../../sql/contract.json", import.meta.url),
      "utf8",
    ),
  );
  const databaseTest = readFileSync(
    "supabase/tests/database/sync/conflicts.test.sql",
    "utf8",
  );
  const [, checked] = databaseTest.split("$examples$");
  assert.deepEqual(JSON.parse(checked), contract.children.examples);
});

test("apply: a repeated save returns unavailable after deletion proof is erased", async () => {
  const removed = await seedApplyCase();
  const { id: kept } = await seedApplyCase();
  const edits = [kept, removed.id].map((key) => ({
    table: "individuals",
    key,
    kind: "update",
    data: { name: "Offline rename" },
  }));
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: edits,
  };
  const refused = {
    ...examples.applyRefusedResponse,
    operationId: operation.operationId,
    change: 1,
    missing: [{ change: 1, reason: "unavailable" }],
  };
  const deleted = {
    ...refused,
    reason: "deleted",
    missing: [{ change: 1, reason: "deleted" }],
  };
  const deletion = await RestClient.apply("owner", {
    ...operation,
    operationId: randomUUID(),
    changes: [{ table: "individuals", key: removed.id, kind: "delete" }],
  });
  assert.equal(deletion.body.status, "accepted");
  for (const attempt of ["first answer", "repeat"]) {
    const reply = await RestClient.apply("owner", operation);
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.body, deleted, attempt);
  }
  await db`delete from private.sync_deletion_evidence where row_id=${removed.id}`;
  const reply = await RestClient.apply("owner", operation);
  assert.deepEqual(reply.body, refused, "a repeat without the proof");
  const [row] = await db`select name from public.individuals where id=${kept}`;
  assert.equal(row.name, "Apply record", "no part of the save was written");
  assert.deepEqual(await storedBy(operation), {
    receipts: 1,
    writers: 0,
    replacements: 0,
  });
});

test("apply: five concurrent REST copies commit one comment and one receipt", async (t) => {
  const record = await seedApplyCase();
  const key = randomUUID();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "comments",
        key,
        kind: "insert",
        data: {
          individual_id: record.id,
          body: { type: "doc", content: [{ type: "paragraph" }] },
          body_text: "once",
        },
      },
    ],
  };
  const copies = await Promise.all(
    Array.from({ length: 5 }, () =>
      RestClient.applyUntilSettled("owner", operation),
    ),
  );
  assert.equal(copies[0].body.status, "accepted");
  assert.equal(copies[0].body.rows.comments.length, 1);
  copies.forEach(({ body }) =>
    assert.deepEqual(body, copies[0].body, "every copy gets the same answer"),
  );
  t.diagnostic(`attempts per copy: ${copies.map(({ attempts }) => attempts)}`);
  const [counts] = await db`select
    (select count(*)::int from public.comments where id=${key}) as comments,
    (select count(*)::int from public.activity_events where comment_id=${key} and kind='comment_created') as events,
    (select count(*)::int from private.sync_receipts where operation_id=${operation.operationId}) as receipts`;
  assert.deepEqual(counts, { comments: 1, events: 1, receipts: 1 });
  const reused = await RestClient.apply("owner", {
    ...operation,
    changes: [
      {
        ...operation.changes[0],
        data: { ...operation.changes[0].data, body_text: "different" },
      },
    ],
  });
  assert.equal(reused.body.reason, "id_reused");
  const observedEdit = {
    ...examples.publicApplyUpdateRequest,
    workspaceId,
    operationId: randomUUID(),
    changes: examples.publicApplyUpdateRequest.changes.map((change) => ({
      ...change,
      key,
    })),
  };
  assert.equal(
    (await RestClient.apply("owner", observedEdit)).body.status,
    "accepted",
    "shared from fixture applies through public REST",
  );
  await asCaller(
    "owner",
    (sql) =>
      sql`update public.comments set body_text='current' where id=${key}`,
  );
  const replay = await RestClient.apply("owner", operation);
  assert.equal(
    replay.body.rows.comments[0].body_text,
    "current",
    "lost reply replays current permitted rows",
  );
  assert.equal(
    (
      await RestClient.request("/rest/v1/rpc/sync_apply", {
        p_request: operation,
      })
    ).status,
    401,
  );
});

test("apply: writes match ordinary caller outcomes for every role", async () => {
  for (const role of Object.keys(roles)) {
    const record = await seedApplyCase();
    let direct;
    try {
      direct = await asCaller(
        role,
        (sql) =>
          sql`update public.individuals set name='role edit' where id=${record.id} returning id`,
      );
    } catch (error) {
      assert.equal(error.code, "42501");
      direct = [];
    }
    const response = await RestClient.apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: record.id,
          kind: "update",
          from: { name: "Apply record" },
          data: { name: "role edit" },
        },
      ],
    });
    assert.equal(response.status, 200);
    assert.equal(
      response.body.status,
      direct.length ? "accepted" : "refused",
      `${role} update parity`,
    );
    const key = randomUUID();
    const data = {
      id: key,
      workspace_id: workspaceId,
      individual_id: record.id,
      body: { type: "doc" },
      body_text: "role insert",
    };
    let inserted = false;
    try {
      await asCaller(
        role,
        (sql) => sql`insert into public.comments ${sql(data)}`,
      );
      inserted = true;
    } catch (error) {
      assert.ok(["42501", "23514"].includes(error.code));
    }
    const insert = await RestClient.apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "comments",
          key: randomUUID(),
          kind: "insert",
          data: { ...data, id: undefined },
        },
      ],
    });
    assert.equal(
      insert.body.status,
      inserted ? "accepted" : "refused",
      `${role} insert parity`,
    );
    const upsertData = {
      id: record.id,
      workspace_id: workspaceId,
      concept_id: record.concept,
      status_id: record.status,
      name: "role upsert",
      external_id: record.id,
    };
    let upserted = false;
    try {
      await asCaller(
        role,
        (sql) =>
          sql`insert into public.individuals ${sql(upsertData)} on conflict(id) do update set name=excluded.name`,
      );
      upserted = true;
    } catch (error) {
      assert.equal(error.code, "42501");
    }
    const upsert = await RestClient.apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: record.id,
          kind: "upsert",
          data: upsertData,
        },
      ],
    });
    assert.equal(
      upsert.body.status,
      upserted ? "accepted" : "refused",
      `${role} upsert parity`,
    );
    const deletion = await seedApplyCase();
    const removed = await asCaller(
      role,
      (sql) =>
        sql`delete from public.individuals where id=${record.id} returning id`,
    );
    const remove = await RestClient.apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: deletion.id,
          kind: "delete",
          from: { name: "Apply record" },
        },
      ],
    });
    assert.equal(
      remove.body.status,
      removed.length ? "accepted" : "refused",
      `${role} delete parity`,
    );
  }
});

test("apply: a refused assignment names the same rule as an ordinary write", async () => {
  const { id } = await seedApplyCase();
  const makeAssignment = (assignee) => ({
    change: {
      table: "individuals",
      key: id,
      kind: "update",
      from: { assigned_to: null },
      data: { assigned_to: assignee },
    },
    write: (sql) =>
      sql`update public.individuals set assigned_to=${assignee} where id=${id}`,
  });
  await _asCaseTypeEditor((role) =>
    _assertSameRule({
      role,
      reason: "forbidden",
      hint: "case_records_editor_required",
      ...makeAssignment(ids.get(userId(roles.owner))),
    }),
  );
  await _assertSameRule({
    role: "owner",
    reason: "constraint_violation",
    hint: "assignee_not_in_workspace",
    ...makeAssignment(ids.get(userId(roles.stranger))),
  });
  const [row] =
    await db`select assigned_to from public.individuals where id=${id}`;
  assert.equal(row.assigned_to, null);
});

test("apply: a share over the plan's limit names the same rule as an ordinary write", async () => {
  const page = randomUUID();
  const owner = ids.get(userId(roles.owner));
  // The fixture's published page already uses the only place of the free plan.
  await db`insert into public.dashboards
    (id,workspace_id,owner_id,owner_profile_id,name,config,visibility,snapshot_revision,is_restricted)
    values (${page},${workspaceId},${owner},${fixtureId("c2300001-0000-4000-8000-000000000001")},
      'Private page','{}','workspace',${randomUUID()},true)`;
  const share = {
    id: randomUUID(),
    workspace_id: workspaceId,
    resource_type: "dashboard",
    resource_id: page,
    principal_type: "user",
    principal_id: ids.get(userId(roles.viewer)),
    role: "viewer",
  };
  try {
    await _assertSameRule({
      role: "owner",
      reason: "forbidden",
      hint: "shareable_dashboard_limit",
      change: {
        table: "resource_shares",
        key: share.id,
        kind: "insert",
        data: share,
      },
      write: (sql) => sql`insert into public.resource_shares ${sql(share)}`,
    });
  } finally {
    await db`delete from public.dashboards where id=${page}`;
  }
});

test("apply: a page save by a person who may only read it is unavailable", async () => {
  const page = fixtureId("c2910001-0000-4000-8000-000000000001");
  const answer = await _applyChange("viewer", {
    table: "dashboards",
    key: page,
    kind: "update",
    from: { name: "Published page" },
    data: { name: "Renamed by a reader" },
  });
  assert.equal(answer.status, "refused");
  assert.equal(answer.reason, "unavailable");
  const [row] = await db`select name from public.dashboards where id=${page}`;
  assert.equal(row.name, "Published page");
});

test("apply: a saved record equals the one that REST reads, except large numbers", async () => {
  const dataset = randomUUID();
  await db`insert into public.datasets (id,workspace_id,owner_id,owner_profile_id,name,source_type)
    values (${dataset},${workspaceId},${ids.get(userId(roles.owner))},
      ${fixtureId("c2300001-0000-4000-8000-000000000001")},'Uploaded list','csv_file')`;
  const [{ id }] = await db`insert into public.datasets__csv_file
    (dataset_id,workspace_id,size_in_bytes,delimiter)
    values (${dataset},${workspaceId},2048,',') returning id`;
  const { status, rows } = await _applyChange("owner", {
    table: "datasets__csv_file",
    key: id,
    kind: "update",
    from: { is_in_cloud_storage: false },
    data: { is_in_cloud_storage: true },
  });
  assert.equal(status, "accepted");
  const { body } = await RestClient.request(
    `/rest/v1/datasets__csv_file?id=eq.${id}`,
    undefined,
    tokens.owner,
  );
  const [{ size_in_bytes: savedSize, ...saved }] = rows.datasets__csv_file;
  const [{ size_in_bytes: readSize, ...read }] = body;
  assert.equal(savedSize, "2048", "the server sends the number as text");
  assert.equal(Number(savedSize), readSize);
  assert.equal(saved.is_in_cloud_storage, true);
  assert.deepEqual(saved, read);
});

test("apply: deleting a record again succeeds", async () => {
  const { id } = await seedApplyCase();
  const deletion = {
    table: "individuals",
    key: id,
    kind: "delete",
    from: { name: "Apply record" },
  };
  for (const attempt of ["first", "second"]) {
    const answer = await _applyChange("owner", deletion);
    assert.equal(answer.status, "accepted", `${attempt} delete`);
  }
});
