import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { applyDuringWrite, assertStoredNothing } from "./concurrentApply.mjs";
import {
  RestClient,
  asCaller,
  db,
  fixtureId,
  ids,
  roles,
  userId,
  workspaceId,
} from "./fixture.mjs";

/** A dataset of the viewer with one column, which the owner may also delete. */
async function _seedDataset() {
  const dataset = randomUUID();
  const column = randomUUID();
  const owner = ids.get(userId(roles.viewer));
  await db`insert into public.datasets
    (id,workspace_id,owner_id,owner_profile_id,name,source_type)
    values (${dataset},${workspaceId},${owner},
      ${fixtureId("c2300002-0000-4000-8000-000000000002")},'Race list','csv_file')`;
  await db`insert into public.dataset_columns
    (id,workspace_id,dataset_id,name,original_name,data_type,original_data_type,detected_data_type,column_idx)
    values (${column},${workspaceId},${dataset},'First name','First name','varchar','varchar','VARCHAR',0)`;
  await db`insert into public.resource_shares
    (workspace_id,resource_type,resource_id,principal_type,principal_id,role)
    values (${workspaceId},'dataset',${dataset},'user',${ids.get(userId(roles.owner))},'admin')`;
  return { dataset, column, owner };
}

function _makeOperation(change) {
  return {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [change],
  };
}

/** A rename and a delete of the column, and a delete of its dataset. */
function _makeColumnRaceOperations({ dataset, column }) {
  const change = { table: "dataset_columns", key: column };
  const from = { name: "First name" };
  return {
    rename: _makeOperation({
      ...change,
      kind: "update",
      from,
      data: { name: "Newer name" },
    }),
    removeColumn: _makeOperation({ ...change, kind: "delete", from }),
    removeDataset: _makeOperation({
      table: "datasets",
      key: dataset,
      kind: "delete",
      from: { name: "Race list" },
    }),
  };
}

/** Deletes the column while the delete of its dataset holds its write. */
function _deleteDatasetWhileColumnGoes({
  owner,
  removeColumn,
  removeDataset,
}) {
  return applyDuringWrite({
    writeAs: "admin",
    // The proof of the dataset refers to its owner. Holding that account stops
    // the save after it proved the dataset and before it reaches the column.
    write: async (sql) => {
      await sql`reset role`;
      return sql`select pg_backend_pid() as writer
        from auth.users where id=${owner} for update`;
    },
    meanwhile: async () => {
      const { body } = await RestClient.applyUntilSettled(
        "owner",
        removeColumn,
      );
      assert.equal(body.reason ?? body.status, "accepted");
    },
    applyAs: "admin",
    operation: removeDataset,
  });
}

/** One proof names who deleted the column, and one who deleted the dataset. */
async function _assertProofs({ dataset, column }) {
  const proofs = await db`select table_id, facts->>'deleted_by' as deleted_by
    from private.sync_deletion_evidence where row_id in (${dataset},${column})
    order by position`;
  assert.deepEqual(
    [...proofs],
    [
      {
        table_id: "dataset_columns",
        deleted_by: ids.get(userId(roles.owner)),
      },
      { table_id: "datasets", deleted_by: ids.get(userId(roles.admin)) },
    ],
  );
}

/** The kept column has the name that it had when it was deleted. */
async function _assertKeptColumnReadBy({ reader, column }) {
  const versions = await asCaller(
    reader,
    (sql) => sql`select field_name, value->>'name' as name, previous_user_id
      from public.sync_replaced_versions where row_id=${column}`,
  );
  assert.deepEqual(
    [...versions],
    [
      {
        field_name: "$row",
        name: "Newer name",
        previous_user_id: ids.get(userId(roles.editor)),
      },
    ],
    `the ${reader} reads the kept column`,
  );
}

test("apply: a dataset delete that meets the delete of its column retries and leaves one proof of the column", async () => {
  const { dataset, column, owner } = await _seedDataset();
  const { rename, removeColumn, removeDataset } = _makeColumnRaceOperations({
    dataset,
    column,
  });
  const { body: renamed } = await RestClient.applyUntilSettled(
    "editor",
    rename,
  );
  assert.equal(renamed.status, "accepted");

  const first = await _deleteDatasetWhileColumnGoes({
    owner,
    removeColumn,
    removeDataset,
  });
  await assertStoredNothing(first, removeDataset, [
    "First name",
    "Newer name",
    "Race list",
  ]);

  const { body } = await RestClient.applyUntilSettled("admin", removeDataset);
  assert.equal(body.status, "accepted");
  await _assertProofs({ dataset, column });
  for (const reader of ["owner", "editor"]) {
    await _assertKeptColumnReadBy({ reader, column });
  }
});
