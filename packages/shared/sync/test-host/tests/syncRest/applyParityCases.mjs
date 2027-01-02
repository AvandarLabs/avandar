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
  roles,
  workspaceId,
} from "./fixture.mjs";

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

/**
 * The answers to a save whose second record is gone, without and with the
 * proof of its deletion.
 */
function _makeExpectedRefusals(operationId) {
  const refused = {
    ...examples.applyRefusedResponse,
    operationId,
    change: 1,
    missing: [{ change: 1, reason: "unavailable" }],
  };
  const deleted = {
    ...refused,
    reason: "deleted",
    missing: [{ change: 1, reason: "deleted" }],
  };
  return { refused, deleted };
}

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
  const { refused, deleted } = _makeExpectedRefusals(operation.operationId);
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
