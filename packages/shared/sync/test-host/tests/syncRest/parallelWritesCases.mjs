import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import postgres from "postgres";
import { applyDirectly, seedApplyCase, storedBy } from "./applyFixture.mjs";
import { applyDuringWrite, assertStoredNothing } from "./concurrentApply.mjs";
import {
  RestClient,
  REPEATABLE_READ,
  asCaller,
  db,
  ids,
  roles,
  settings,
  userId,
  workspaceId,
} from "./fixture.mjs";

test("apply: two different edits of one record both survive", async () => {
  const { id } = await seedApplyCase();
  const assignee = ids.get(userId(roles.editor));
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        from: { name: "Apply record" },
        data: { name: "Renamed" },
      },
    ],
  };
  const first = await applyDuringWrite({
    writeAs: "editor",
    write: (sql) => sql`update public.individuals set assigned_to=${assignee}
      where id=${id} returning pg_backend_pid() as writer`,
    applyAs: "owner",
    operation,
  });
  await assertStoredNothing(first, operation, [
    "Renamed",
    "Apply record",
    assignee,
  ]);
  assert.equal(
    (await RestClient.applyUntilSettled("owner", operation)).body.status,
    "accepted",
  );
  const [row] =
    await db`select name, assigned_to from public.individuals where id=${id}`;
  assert.deepEqual({ ...row }, { name: "Renamed", assigned_to: assignee });
  assert.deepEqual(await storedBy(operation), {
    receipts: 1,
    writers: 1,
    replacements: 0,
  });
});

test("apply: two people who save one record at once both succeed within five attempts", async (t) => {
  const { id } = await seedApplyCase();
  const assignee = ids.get(userId(roles.editor));
  const makeEdit = (from, data) => ({
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [{ table: "individuals", key: id, kind: "update", from, data }],
  });
  const answers = await Promise.all([
    RestClient.applyUntilSettled(
      "owner",
      makeEdit({ name: "Apply record" }, { name: "Renamed" }),
    ),
    RestClient.applyUntilSettled(
      "editor",
      makeEdit({ assigned_to: null }, { assigned_to: assignee }),
    ),
  ]);
  answers.forEach(({ body }) => assert.equal(body.status, "accepted"));
  t.diagnostic(
    `attempts per person: ${answers.map(({ attempts }) => attempts)}`,
  );
  const [row] =
    await db`select name, assigned_to from public.individuals where id=${id}`;
  assert.deepEqual({ ...row }, { name: "Renamed", assigned_to: assignee });
});

test("apply: unrelated edits succeed during and after expired-version cleanup", async () => {
  const [held, waiting, late] = await Promise.all([
    seedApplyCase(),
    seedApplyCase(),
    seedApplyCase(),
  ]);
  const seedExpired = async () => {
    const id = randomUUID();
    await db.begin(async (sql) => {
      await sql`alter table public.sync_replaced_versions disable trigger tr__sync_replaced_versions__review`;
      await sql`insert into public.sync_replaced_versions
        (id,workspace_id,table_id,row_id,field_name,value,replacing_user_id,operation_id,reviewed_at)
        values (${id},${workspaceId},'individuals',${held.id},'name','"Expired"',
          ${ids.get(userId(roles.owner))},${randomUUID()},now()-interval '31 days')`;
      await sql`alter table public.sync_replaced_versions enable trigger tr__sync_replaced_versions__review`;
    });
    return id;
  };
  const rename = ({ id }) => ({
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        data: { name: "Unrelated edit" },
      },
    ],
  });
  const first = postgres(settings.DB_URL, { max: 1 });
  const second = postgres(settings.DB_URL, { max: 1 });
  try {
    // The first edit is still removing the expired version.
    const expired = await seedExpired();
    await asCaller(
      "owner",
      async (sql) => {
        const [{ reply }] =
          await sql`select public.sync_apply(${sql.json(rename(held))}) as reply`;
        assert.equal(reply.status, "accepted");
        const { reply: other } = await applyDirectly(
          "editor",
          rename(waiting),
          { connection: second },
        );
        assert.equal(
          other?.status,
          "accepted",
          "the second edit skips the version being removed",
        );
      },
      { connection: first, isolation: REPEATABLE_READ },
    );
    const remaining =
      await db`select id from public.sync_replaced_versions where id=${expired}`;
    assert.equal(remaining.length, 0);

    // The second edit started before the version was removed.
    await seedExpired();
    await asCaller(
      "editor",
      async (sql) => {
        await sql`select count(*) from public.individuals where id=${late.id}`;
        const { reply } = await applyDirectly("owner", rename(held), {
          connection: first,
        });
        assert.equal(reply?.status, "accepted");
        const [{ reply: other }] =
          await sql`select public.sync_apply(${sql.json(rename(late))}) as reply`;
        assert.equal(
          other.status,
          "accepted",
          "a version removed meanwhile does not stop the edit",
        );
      },
      { connection: second, isolation: REPEATABLE_READ },
    );
  } finally {
    await first.end();
    await second.end();
  }
});

test("apply: a direct read committed caller is refused before anything is stored", async () => {
  const { id } = await seedApplyCase();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        data: { name: "Weaker isolation" },
      },
    ],
  };
  const { error } = await applyDirectly("owner", operation, {
    isolation: "isolation level read committed",
  });
  assert.equal(error?.code, "25000");
  assert.deepEqual(await storedBy(operation), {
    receipts: 0,
    writers: 0,
    replacements: 0,
  });
  const strictest = await applyDirectly("owner", operation, {
    isolation: "isolation level serializable",
  });
  assert.equal(
    strictest.reply?.status,
    "accepted",
    "stronger isolation is allowed",
  );
});

for (const onlyIfUnchanged of [true, false]) {
  test(`apply: a record added and edited after the save started keeps its text (strict: ${onlyIfUnchanged})`, async () => {
    const [key, later] = [randomUUID(), randomUUID()].sort();
    const record = await seedApplyCase(later);
    const inserted = {
      id: key,
      workspace_id: workspaceId,
      concept_id: record.concept,
      status_id: record.status,
      external_id: key,
      name: "Late insert",
      created_at: "2026-01-02T03:04:05Z",
      updated_at: "2026-01-02T03:04:05Z",
      assigned_to: null,
      missing_from_source_at: null,
    };
    const operation = {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key,
          kind: "update",
          onlyIfUnchanged,
          from: inserted,
          data: { name: "Offline change" },
        },
      ],
    };
    const caller = postgres(settings.DB_URL, { max: 1 });
    try {
      await asCaller(
        "owner",
        async (sql) => {
          // The first statement fixes the moment this whole save works from.
          await sql`select count(*) from public.individuals where id=${key}`;
          await asCaller(
            "editor",
            (other) => other`insert into public.individuals ${other(inserted)}`,
          );
          await asCaller(
            "editor",
            (other) =>
              other`update public.individuals set name='Concurrent edit' where id=${key}`,
          );
          const [{ reply }] =
            await sql`select public.sync_apply(${sql.json(operation)}) as reply`;
          assert.deepEqual(reply, {
            operationId: operation.operationId,
            status: "refused",
            reason: "unavailable",
            change: 0,
            missing: [{ change: 0, reason: "unavailable" }],
          });
        },
        { connection: caller, isolation: REPEATABLE_READ },
      );
    } finally {
      await caller.end();
    }
    const [row] = await db`select name from public.individuals where id=${key}`;
    assert.equal(row.name, "Concurrent edit");
    assert.deepEqual(await storedBy(operation), {
      receipts: 1,
      writers: 0,
      replacements: 0,
    });
  });
}
