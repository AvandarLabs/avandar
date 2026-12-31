import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  REPEATABLE_READ,
  asCaller,
  db,
  ids,
  roles,
  userId,
  workspaceId,
} from "./fixture.mjs";

/** One attempt in the caller's own transaction, without a transport retry. */
async function applyDirectly(role, operation, options) {
  try {
    const [{ reply }] = await asCaller(
      role,
      async (sql) => {
        // Fail instead of waiting forever for a lock this test holds itself.
        await sql`set local lock_timeout='5s'`;
        return sql`select public.sync_apply(${sql.json(operation)}) as reply`;
      },
      { isolation: REPEATABLE_READ, ...options },
    );
    return { reply };
  } catch (error) {
    return { error };
  }
}

/** Everything one operation may store, apart from the records themselves. */
async function storedBy({ operationId }) {
  const [stored] = await db`select
    (select count(*)::int from private.sync_receipts where operation_id=${operationId}) as receipts,
    (select count(*)::int from private.sync_last_writers where operation_id=${operationId}) as writers,
    (select count(*)::int from public.sync_replaced_versions where operation_id=${operationId}) as replacements`;
  return stored;
}

/** Creates a case with its concept and status for an apply test. */
async function seedApplyCase(id = randomUUID()) {
  const concept = randomUUID();
  const status = randomUUID();
  await db.begin(async (sql) => {
    await sql`insert into public.concepts (id,owner_id,workspace_id,name,allow_manual_creation,default_status_id)
      values (${concept},${ids.get(userId(roles.owner))},${workspaceId},'Apply case',true,${status})`;
    await sql`insert into public.concept_statuses (id,workspace_id,concept_id,name,color,position)
      values (${status},${workspaceId},${concept},'Open','#40c057',0)`;
    await sql`insert into public.individuals (id,workspace_id,concept_id,name,external_id,status_id)
      values (${id},${workspaceId},${concept},'Apply record',${id},${status})`;
  });
  return { id, concept, status };
}

export { applyDirectly, seedApplyCase, storedBy };
