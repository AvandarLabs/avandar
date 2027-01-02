import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import postgres from "postgres";
import { assembleKit } from "../../../sql/assemble.mjs";
import { REPEATABLE_READ, db, examples, settings } from "./fixture.mjs";

/**
 * A stale delete keeps the note and its lines. Without a proof hook nobody
 * reads them once the note is gone.
 */
async function _assertStaleDeleteAccepted({ sql, apply, remove }) {
  const [stale, line] = [randomUUID(), randomUUID()];
  await sql`insert into public.notes values (${stale},'Newer')`;
  await sql`insert into public.note_lines values (${line},${stale})`;
  const conflicting = {
    ...remove,
    operationId: randomUUID(),
    changes: [
      { table: "notes", kind: "delete", key: stale, from: { title: "Seen" } },
    ],
  };
  assert.equal((await apply(conflicting)).status, "accepted");
  assert.equal(
    (await sql`select id from public.sync_replaced_versions`).length,
    0,
  );
}

/** The stale delete kept the note and its lines as versions. */
async function _assertKeptNoteAndLines(clean) {
  const kept = await clean`select field_name from public.sync_replaced_versions
    order by field_name collate "C"`;
  assert.deepEqual(
    kept.map(({ field_name }) => field_name),
    ["$row", "children:note_lines:0"],
  );
}

/**
 * A clean local database exposes only the host's Supabase identity contract.
 */
test("assembled kit installs without app tables or deletion hooks and replays as caller", async () => {
  const name = `sync_test_${randomUUID().replaceAll("-", "")}`;
  const endpoint = new URL(settings.DB_URL);
  endpoint.pathname = `/${name}`;
  await db`create database ${db(name)} template template0`;
  const clean = postgres(endpoint.href, { max: 1, onnotice: () => {} });
  try {
    await clean.unsafe(`
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
      $$;
      grant usage on schema public, auth to authenticated;
      create table public.notes(id uuid primary key, title text not null);
      grant select,insert,update,delete on public.notes to authenticated;
      create table public.note_lines(id uuid primary key,
        note_id uuid not null references public.notes(id) on delete cascade);
      grant select,insert on public.note_lines to authenticated;
    `);
    // Supabase projects can grant table DML to every API role by default.
    await clean.unsafe(`alter default privileges in schema public
      grant all on tables to anon,authenticated,service_role`);
    await clean.unsafe(assembleKit(process.cwd()));
    const [permissions] = await clean`select
      has_table_privilege('anon','public.sync_replaced_versions','SELECT') as anonymous,
      has_column_privilege('authenticated','public.sync_replaced_versions','value','UPDATE') as rewrite,
      has_column_privilege('authenticated','public.sync_replaced_versions','reviewed_at','UPDATE') as review`;
    assert.deepEqual(permissions, {
      anonymous: false,
      rewrite: false,
      review: true,
    });
    const caller = randomUUID();
    const key = randomUUID();
    const operationId = randomUUID();
    const operation = {
      contract: 1,
      workspaceId: null,
      operationId,
      changes: [
        { table: "notes", key, kind: "insert", data: { title: "First" } },
      ],
    };
    await clean`insert into auth.users values (${caller})`;
    await clean.begin(REPEATABLE_READ, async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: caller })},true)`;
      const apply = async (body) => {
        const [result] =
          await sql`select public.sync_apply(${sql.json(body)}) as reply`;
        return result.reply;
      };
      const first = await apply(operation);
      assert.deepEqual(first, {
        status: "accepted",
        operationId,
        rows: { notes: [{ id: key, title: "First" }] },
      });
      await sql`update public.notes set title='Current' where id=${key}`;
      assert.equal((await apply(operation)).rows.notes[0].title, "Current");
      const [identity] = await sql`select server_id from private.sync_state`;
      const [pull] = await sql`select public.sync_pull(${sql.json({
        contract: 1,
        workspaceId: null,
        serverId: identity.server_id,
        groups: {
          notes: { scope: "account", columns: ["id", "title"], digests: {} },
        },
        keys: { notes: {} },
      })}) as reply`;
      assert.equal(pull.reply.changes.notes[0].row.title, "Current");
      const remove = {
        ...operation,
        operationId: randomUUID(),
        changes: [
          { table: "notes", kind: "delete", key, from: { title: "Current" } },
        ],
      };
      assert.equal((await apply(remove)).status, "accepted");
      await _assertStaleDeleteAccepted({ sql, apply, remove });
      // Without a deletion hook, the first answer and its repeat both say only
      // that the record is not available.
      const missing = { ...remove, operationId: randomUUID() };
      for (const reply of [await apply(missing), await apply(missing)]) {
        assert.deepEqual(reply, {
          ...examples.applyRefusedResponse,
          operationId: missing.operationId,
        });
      }
      for (const invoke of [
        (tx) =>
          tx`select private.sync_receipts__claim(${operationId},repeat('0',64))`,
        (tx) =>
          tx`select private.sync_receipts__settle(${operationId},repeat('0',64),'accepted')`,
      ]) {
        await assert.rejects(
          sql.savepoint(invoke),
          (error) => error.code === "42501",
        );
      }
    });
    const [receipt] =
      await clean`select count(*)::int as settled from private.sync_receipts
      where user_id=${caller} and operation_id=${operationId} and status='accepted'`;
    assert.equal(receipt.settled, 1);
    await _assertKeptNoteAndLines(clean);
  } finally {
    await clean.end();
    await db`drop database ${db(name)}`;
  }
});
