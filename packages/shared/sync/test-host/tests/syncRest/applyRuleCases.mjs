// Signed-in comparisons of the rules that a save and an ordinary write obey.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { seedApplyCase } from "./applyFixture.mjs";
import {
  RestClient,
  asCaller,
  db,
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
