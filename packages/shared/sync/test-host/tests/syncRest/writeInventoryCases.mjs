import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import {
  REPEATABLE_READ,
  db,
  ids,
  makeWireRowsFromServerRows,
  roles,
  scopes,
  userId,
  workspaceId,
} from "./fixture.mjs";
import { writeFixtures } from "./writeFixtures.mjs";

/** Plain DML oracle using only identifiers from the fixture definitions. */
async function _directChange(sql, { table, kind, data, key }) {
  if (kind === "delete") {
    return sql`delete from public.${sql(table)} where id=${key}`;
  }
  const fields = Object.keys(data);
  const values = fields.map((field) => {
    const value = data[field];
    return typeof value === "object" || field === "value"
      ? sql.json(value)
      : value;
  });
  const parameters = fields.map((_, i) => `$${i + 1}`);
  const names = fields.map((field) => `"${field}"`);
  if (kind === "update") {
    const sets = names.map((name, i) => `${name}=${parameters[i]}`);
    return sql.unsafe(
      `update public."${table}" set ${sets} where id=$${values.length + 1}`,
      [...values, key],
    );
  }
  const assignments = fields
    .filter((name) => name !== "id")
    .map((name) => `"${name}"=excluded."${name}"`);
  const upsert =
    kind === "upsert" ? `on conflict(id) do update set ${assignments}` : "";
  return sql.unsafe(
    `insert into public."${table}" (${names}) values (${parameters}) ${upsert}`,
    values,
  );
}

/**
 * The reason `sync_apply` gives for each way ordinary DML refuses a write in
 * the inventory. A code without an entry here fails the comparison.
 */
const REFUSAL_REASONS = {
  // Ordinary UPDATE and DELETE skip a row that the caller cannot see, and one
  // they can see but not change. Neither path says which.
  "no rows": "unavailable",
  // A row policy, a missing column grant or a trigger's role check. An upsert
  // onto a hidden row raises this too, where an UPDATE would skip the row.
  42501: "forbidden",
  // A trigger's business rule.
  P0001: "constraint_violation",
};

/** Roll both paths back to precisely the same row, roles and trigger state. */
async function _compareWrite(transaction, role, changes) {
  const [{ table, kind, key }] = changes;
  const context = `${role} ${kind} ${table}`;
  const done = new Error("rollback comparison");
  const run = async (direct) => {
    let accepted = false;
    let reason;
    let rows = [];
    await transaction`savepoint comparison`;
    try {
      await transaction.savepoint(async (sql) => {
        await sql`set constraints all deferred`;
        await sql`set local role authenticated`;
        await sql`select set_config('request.jwt.claims',
          ${JSON.stringify({ sub: ids.get(userId(roles[role])), role: "authenticated" })}, true)`;
        if (direct) {
          for (const change of changes) {
            accepted = (await _directChange(sql, change)).count === 1;
            if (!accepted) {
              break;
            }
          }
          await sql`set constraints all immediate`;
        } else {
          const operation = {
            contract: 1,
            workspaceId:
              scopes.get(table).scope === "account" ? null : workspaceId,
            operationId: randomUUID(),
            changes,
          };
          const [{ reply }] =
            await sql`select public.sync_apply(${sql.json(operation)}) as reply`;
          assert.ok(["accepted", "refused"].includes(reply.status), context);
          accepted = reply.status === "accepted";
          reason = reply.reason;
          rows = reply.rows?.[table] ?? [];
        }
        const read =
          await sql`select to_jsonb(t) as row from public.${sql(table)} t where id=${key}`;
        const visible = makeWireRowsFromServerRows(
          table,
          read.map(({ row }) => row),
        );
        if (accepted && !direct) {
          assert.ok(
            isDeepStrictEqual(rows, visible),
            `${context}: reply equals current read`,
          );
        }
        rows = visible;
        // Review timestamps come from clock_timestamp() independently
        // on both paths.
        if (table === "sync_replaced_versions" && rows[0]?.reviewed_at) {
          rows[0].reviewed_at = true;
        }
        throw done;
      });
    } catch (error) {
      if (error !== done) {
        if (direct && ["42501", "23514", "P0001"].includes(error.code)) {
          return { accepted: false, code: error.code };
        }
        throw new Error(
          `${context} ${direct ? "direct" : "apply"}: ${error.code ?? "invalid result"} ${error.constraint_name ?? ""}`,
        );
      }
    } finally {
      // Release nested savepoints as well as rolling back each comparison.
      await transaction`release savepoint comparison`;
    }
    return accepted ? { accepted, rows } : { accepted, reason };
  };
  const ordinary = await run(true);
  const applied = await run(false);
  assert.equal(
    applied.accepted,
    ordinary.accepted,
    `${context}: decision matches ordinary DML`,
  );
  if (!ordinary.accepted) {
    const refusal = ordinary.code ?? "no rows";
    assert.ok(
      Object.hasOwn(REFUSAL_REASONS, refusal),
      `${context}: ordinary ${refusal} has an expected reason`,
    );
    assert.equal(
      applied.reason,
      REFUSAL_REASONS[refusal],
      `${context}: reason matches ordinary ${refusal}`,
    );
  }
  const fields = Object.keys(ordinary.rows?.[0] ?? {}).filter(
    (field) =>
      !isDeepStrictEqual(applied.rows?.[0]?.[field], ordinary.rows[0][field]),
  );
  assert.ok(
    isDeepStrictEqual(applied.rows, ordinary.rows),
    `${context}: current rows differ in ${fields}`,
  );
  return ordinary;
}

test("apply inventory matches ordinary writes for every eligible table and role", async (t) => {
  const done = new Error("rollback write inventory");
  await assert.rejects(
    db.begin(REPEATABLE_READ, async (sql) => {
      const fixtures = await writeFixtures(sql);
      const inventory = await sql`
      select relname as relation, has_any_column_privilege('authenticated',oid,'INSERT') as can_insert,
        has_any_column_privilege('authenticated',oid,'UPDATE') as can_update,
        has_table_privilege('authenticated',oid,'DELETE') as can_delete
      from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')
        and has_any_column_privilege('authenticated',oid,'SELECT')
        and (has_any_column_privilege('authenticated',oid,'INSERT,UPDATE')
          or has_table_privilege('authenticated',oid,'DELETE'))`;
      // The pull inventory marks these as excluded from offline copies. People
      // may save publish settings, but only online. Browser tracking, provider
      // credentials and telemetry are not edits.
      const excluded = [
        "data_pages__publish_settings",
        "dexie_dbs",
        "tokens__google",
        "usage_analytics_events",
      ];
      assert.deepEqual(
        inventory.map(({ relation }) => relation).sort(),
        [...fixtures.keys(), ...excluded].sort(),
      );
      let comparisons = 0;
      let successes = 0;
      for (const [table, { row, edit, companion, extraRows }] of fixtures) {
        const grants = inventory.find(({ relation }) => relation === table);
        const insert = { table, key: row.id, kind: "insert", data: row };
        const create = companion ? [insert, companion] : [insert];
        const compare = async (changes, refusal) => {
          let accepted = 0;
          const denials = new Set();
          for (const role of Object.keys(roles)) {
            const result = await _compareWrite(sql, role, changes);
            if (result.accepted) {
              accepted++;
            } else {
              denials.add(result.code ?? "no rows");
            }
            comparisons++;
          }
          successes += accepted;
          const context = `${table} ${changes[0].kind}`;
          if (refusal) {
            assert.equal(accepted, 0, context);
            assert.ok(denials.has(refusal), `${context} reaches ${refusal}`);
          } else {
            assert.ok(
              accepted > 0,
              `${context} needs an allowed example (${[...denials]})`,
            );
          }
        };
        if (grants.can_insert) {
          await compare(create);
        }
        await sql`set constraints all deferred`;
        for (const change of create) await _directChange(sql, change);
        if (table === "workspaces") {
          await sql`insert into public.workspace_memberships (workspace_id,user_id) values (${row.id},${row.owner_id})`;
        }
        for (const data of extraRows ?? [])
          await _directChange(sql, { ...insert, data });
        if (grants.can_update) {
          assert.ok(edit, `${table} needs an update fixture`);
          const from = Object.fromEntries(
            Object.keys(edit).map((field) => [field, row[field] ?? null]),
          );
          await compare([
            { table, kind: "update", key: row.id, from, data: edit },
          ]);
        }
        if (grants.can_insert && grants.can_update) {
          // Full-row upserts also update immutable parent columns on these
          // two tables. Ordinary INSERT and the permitted column UPDATE both
          // have positive examples above.
          const restricted = ["comments", "plugin_data_slot_bindings"].includes(
            table,
          );
          await compare(
            [
              {
                ...insert,
                kind: "upsert",
                from: row,
                data: { ...row, ...edit },
              },
            ],
            restricted ? "42501" : undefined,
          );
        }
        if (table === "concept_attributes") {
          // The ordinary label trigger refuses the last label being unset.
          await compare(
            [
              {
                table,
                key: row.id,
                kind: "update",
                from: { is_label: true },
                data: { is_label: false },
              },
            ],
            "P0001",
          );
        }
        if (table === "dashboards") {
          await compare(
            [{ table, key: row.id, kind: "delete", from: row }],
            "no rows",
          );
          await sql`update public.dashboards
          set snapshot_transition_kind='delete',snapshot_transition_revision=gen_random_uuid(),
            snapshot_transition_prior_revision=snapshot_revision,snapshot_transition_prior_visibility=visibility
          where id=${row.id}`;
        }
        if (grants.can_delete) {
          // Ordinary DELETE reaches no workspace for these identities,
          // including the member who owns the newly created workspace.
          await compare(
            [{ table, key: row.id, kind: "delete", from: row }],
            table === "workspaces" ? "no rows" : undefined,
          );
        }
      }
      // A case type editor can rename a record, but the status trigger
      // additionally requires the Case Records role.
      const group = fixtures.get("role_groups").row.id;
      await sql`update public.role_group_app_roles set role='editor' where role_group_id=${group}`;
      await sql`update public.workspace_memberships set role_group_id=${group}
      where workspace_id=${workspaceId} and user_id=${ids.get(userId(roles.editor))}`;
      const individual = fixtures.get("individuals").row;
      const update = {
        table: "individuals",
        key: individual.id,
        kind: "update",
      };
      assert.ok(
        (
          await _compareWrite(sql, "editor", [
            {
              ...update,
              from: { name: individual.name },
              data: { name: "Allowed" },
            },
          ])
        ).accepted,
      );
      const statusEdit = await _compareWrite(sql, "editor", [
        {
          ...update,
          from: { status_id: individual.status_id },
          data: { status_id: fixtures.get("concept_statuses").row.id },
        },
      ]);
      assert.deepEqual(statusEdit, { accepted: false, code: "42501" });
      t.diagnostic(
        `${fixtures.size} tables × ${Object.keys(roles).length} roles, ${comparisons} writes, ${successes} accepted`,
      );
      throw done;
    }),
    (error) => {
      if (error !== done) {
        throw error;
      }
      return true;
    },
  );
});
