import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import postgres from "postgres";
import { seedApplyCase } from "./applyFixture.mjs";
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

test("apply: a real row lock timeout leaves no receipt or partial update", async () => {
  const record = await seedApplyCase();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "update",
        from: { name: "Apply record" },
        data: { name: "locked" },
      },
    ],
  };
  const blocker = postgres(settings.DB_URL, { max: 1 });
  try {
    await blocker.begin(async (locked) => {
      await locked`select id from public.individuals where id=${record.id} for update`;
      await assert.rejects(
        asCaller(
          "owner",
          async (sql) => {
            await sql`set local lock_timeout='50ms'`;
            await sql`select public.sync_apply(${sql.json(operation)})`;
          },
          { isolation: REPEATABLE_READ },
        ),
        (error) => error.code === "55P03",
      );
    });
    const [count] =
      await db`select count(*)::int as receipts from private.sync_receipts where operation_id=${operation.operationId}`;
    assert.equal(count.receipts, 0);
    const reply = await RestClient.apply("owner", operation);
    assert.equal(
      reply.body.status,
      "accepted",
      "unchanged retry succeeds after the lock releases",
    );
  } finally {
    await blocker.end();
  }
});

test("apply: a real deadlock rolls back the victim receipt and every write", async () => {
  const first = await seedApplyCase();
  const second = await seedApplyCase();
  const [a, b] = [first.id, second.id].sort();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [a, b].map((key) => ({
      table: "individuals",
      key,
      kind: "update",
      from: { name: "Apply record" },
      data: { name: "deadlock edit" },
    })),
  };
  const name = `sync-apply-deadlock-${randomUUID()}`;
  const victim = postgres(settings.DB_URL, { max: 1 });
  const blocker = postgres(settings.DB_URL, { max: 1 });
  const observer = postgres(settings.DB_URL, { max: 1 });
  try {
    await blocker.begin(async (locked) => {
      await locked`select id from public.individuals where id=${b} for update`;
      const pending = victim
        .begin(REPEATABLE_READ, async (sql) => {
          await sql`set local statement_timeout='5s'`;
          await sql`select set_config('application_name',${name},true)`;
          await sql`set local role authenticated`;
          await sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: ids.get(userId(roles.owner)), role: "authenticated" })},true)`;
          await sql`select public.sync_apply(${sql.json(operation)})`;
        })
        .then(
          () => ({ code: "accepted" }),
          (error) => ({ code: error.code }),
        );
      let waiting = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const [state] =
          await observer`select exists(select 1 from pg_stat_activity where application_name=${name} and wait_event_type='Lock') as waiting`;
        if (state.waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (!waiting) {
        assert.fail(
          `apply did not reach the row lock: ${(await pending).code}`,
        );
      }
      await locked`select id from public.individuals where id=${a} for update`;
      assert.deepEqual(await pending, { code: "40P01" });
    });
    const [result] = await db`select
      (select count(*)::int from private.sync_receipts where operation_id=${operation.operationId}) as receipts,
      (select count(*)::int from public.individuals where id in (${a},${b}) and name='deadlock edit') as edits`;
    assert.deepEqual(result, { receipts: 0, edits: 0 });
    assert.equal(
      (await RestClient.apply("owner", operation)).body.status,
      "accepted",
    );
  } finally {
    await victim.end();
    await blocker.end();
    await observer.end();
  }
});
