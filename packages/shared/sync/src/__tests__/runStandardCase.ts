import { matchLiteral, omit, pickProps, prop } from "@avandar/utils";
import { TEST_AUTHOR_ID } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { expect } from "vitest";
import type { StandardHostControls } from "@sync/src/__tests__/StandardCasesHost.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { CatalogTable } from "@sync/src/register/register.types.ts";
import type { ClientCaseName } from "@sync/src/standardCases.ts";

type CaseContext = {
  controls: StandardHostControls;
  table: CatalogTable;
  row: SyncRow;
  id: string;
  field: string;
  api: ReturnType<StandardHostControls["client"]>;
};

async function _runCreate({
  api,
  row,
  id,
  controls,
  table,
  field,
}: CaseContext): Promise<void> {
  expect(await api.getById({ id })).toEqual(row);
  expect(row.author_id).toBe(TEST_AUTHOR_ID);
  const sent = await controls.accept();
  expect(
    JSON.parse(Buffer.from(sent.requests[0]!.bytes).toString()).changes[0],
  ).toMatchObject({
    table: table.name,
    kind: "insert",
    data: { [field]: "North" },
  });
}
async function _runEdit({
  api,
  id,
  controls,
  table,
  field,
}: CaseContext): Promise<void> {
  expect(await api.getById({ id })).toMatchObject({ [field]: "South" });
  await controls.accept();
  const sent = await controls.accept();
  expect(
    JSON.parse(Buffer.from(sent.requests[0]!.bytes).toString()).changes[0],
  ).toMatchObject({
    table: table.name,
    kind: "update",
    data: { [field]: "South" },
    from: { [field]: "North" },
  });
}
async function _runDelete({
  api,
  id,
  controls,
  table,
}: CaseContext): Promise<void> {
  await controls.accept();
  await controls.accept();
  const from = (await api.getById({ id }))!;
  await api.delete({ from });
  const refused = (await controls.operations()).at(-1)!.operationId;
  expect(await api.getById({ id })).toBeUndefined();
  await controls.command({ kind: "restart" });
  expect(await api.getById({ id })).toBeUndefined();

  const refusal = await controls.send({
    operationId: refused,
    status: "refused",
    reason: "forbidden",
  });
  expect(refusal.error).toBeNull();
  expect(
    JSON.parse(Buffer.from(refusal.requests[0]!.bytes).toString()).changes,
  ).toEqual([
    expect.objectContaining({
      table: table.name,
      key: id,
      kind: "delete",
      // No pull has brought the row, so the server's creation time is unknown.
      from: omit(from, "created_at"),
    }),
  ]);
  expect(await api.getById({ id })).toEqual(from);

  await api.delete({ from });
  await controls.accept();
  expect((await controls.operations()).map(prop("state"))).toEqual([
    "accepted",
    "accepted",
    "refused",
    "accepted",
  ]);
  expect(await api.getById({ id })).toBeUndefined();
  expect((await controls.snapshot()).error).toBeNull();
  expect(await api.getById({ id })).toBeUndefined();
}
/** Restores the value that the later save replaced. */
async function _restoreKeptValue({
  api,
  row,
  id,
  controls,
  table,
  field,
  later,
}: CaseContext & { later: SyncRow }): Promise<void> {
  // The server kept what the later save replaced, and the pull brings it.
  const kept = {
    id: crypto.randomUUID(),
    workspace_id: row.workspace_id,
    table_id: table.name,
    row_id: id,
    field_name: field,
    value: "West",
    deletion_id: null,
    reviewed_at: null,
  };
  const rows = { [table.name]: [later], sync_replaced_versions: [kept] };
  expect((await controls.snapshot(rows)).error).toBeNull();
  const shown = await controls.conflicts.getRecord(kept.id);
  expect(shown).toEqual(later);
  await controls.conflicts.restore({ versionId: kept.id, from: shown! });
  expect(await api.getById({ id })).toEqual({ ...later, [field]: "West" });
  const restored = await controls.accept();
  expect(
    JSON.parse(Buffer.from(restored.requests[0]!.bytes).toString()).changes,
  ).toEqual([
    {
      table: table.name,
      key: id,
      kind: "update",
      data: { [field]: "West" },
      from: { [field]: "East" },
    },
  ]);
}
async function _runConflict({
  api,
  row,
  id,
  controls,
  table,
  field,
}: CaseContext): Promise<void> {
  await controls.accept();
  await controls.accept();
  const seen = (await api.getById({ id }))!;
  await api.update({ from: seen, data: { [field]: "West" } });
  const lost = await controls.send({ unknown: true });
  expect(
    JSON.parse(Buffer.from(lost.requests[0]!.bytes).toString()).changes,
  ).toEqual([
    {
      table: table.name,
      key: id,
      kind: "update",
      data: { [field]: "West" },
      from: { [field]: "South" },
    },
  ]);
  await controls.command({ kind: "restart" });
  const retry = await controls.accept();
  expect(retry.requests[0]!.bytes).toEqual(lost.requests[0]!.bytes);

  const later = { ...row, [field]: "East" };
  expect((await controls.snapshot({ [table.name]: [later] })).error).toBeNull();
  expect(await api.getById({ id })).toEqual(later);

  await _restoreKeptValue({ api, row, id, controls, table, field, later });
}
async function _runRestart({
  api,
  row,
  id,
  controls,
  field,
}: CaseContext): Promise<void> {
  const before = await controls.operations();
  await controls.command({ kind: "restart" });
  expect(await api.getById({ id })).toMatchObject({
    [field]: "South",
    author_id: row.author_id,
    created_at: row.created_at,
  });
  expect(await controls.operations()).toEqual(before);
}
async function _runRepeat({
  api,
  id,
  controls,
  field,
}: CaseContext): Promise<void> {
  const lost = await controls.send({ unknown: true });
  expect(lost.error).toContain("scripted reply lost");
  await controls.command({ kind: "restart" });
  const retry = await controls.accept();
  expect(retry.requests[0]!.bytes).toEqual(lost.requests[0]!.bytes);
  await controls.accept();
  expect(await api.getCount({})).toBe(1);
  expect(await api.getById({ id })).toMatchObject({ [field]: "South" });
}
async function _runRefuse({
  api,
  id,
  controls,
  table,
  field,
}: CaseContext): Promise<void> {
  await controls.accept();
  const seen = (await api.getById({ id }))!;
  await api.update({ from: seen, data: { [field]: "West" } });
  const other = await controls.seed(table);
  const edit = (await controls.operations())[1]!;
  const refusal = await controls.send({
    operationId: edit.operationId,
    status: "refused",
    reason: "forbidden",
  });
  expect(refusal.error).toBeNull();
  expect(await api.getById({ id })).toMatchObject({ [field]: "West" });
  expect(
    (await controls.operations()).map(pickProps(["state", "refusalReason"])),
  ).toEqual([
    { state: "accepted", refusalReason: null },
    { state: "refused", refusalReason: "forbidden" },
    { state: "waiting", refusalReason: null },
    { state: "waiting", refusalReason: null },
  ]);
  const later = await controls.accept();
  expect(
    JSON.parse(Buffer.from(later.requests[0]!.bytes).toString()).changes[0],
  ).toMatchObject({ key: id, kind: "update", data: { [field]: "West" } });
  await controls.accept();
  expect(await api.getById({ id: String(other.id) })).toEqual(other);
  expect((await controls.operations()).map(prop("state"))).toEqual([
    "accepted",
    "refused",
    "accepted",
    "accepted",
  ]);
}
async function _runNamedCase({
  context,
  name,
}: {
  context: CaseContext;
  name: Exclude<ClientCaseName, "create">;
}): Promise<void> {
  const { api, row, field } = context;
  await api.update({ from: row, data: { [field]: "South" } });
  const unavailable = () => {
    throw new Error(`No runnable capability for ${name}`);
  };
  const handlers = {
    edit: () => {
      return _runEdit(context);
    },
    delete: () => {
      return _runDelete(context);
    },
    restart: () => {
      return _runRestart(context);
    },
    repeat: () => {
      return _runRepeat(context);
    },
    refuse: () => {
      return _runRefuse(context);
    },
    conflict: () => {
      return _runConflict(context);
    },
    lostAccess: unavailable,
  } satisfies Record<typeof name, () => Promise<void>>;
  if (!Object.hasOwn(handlers, name)) {
    unavailable();
  }
  await matchLiteral(name, handlers);
}

/** Seeds one row and runs the named client contract case against it. */
export async function runStandardCase({
  controls,
  table,
  name,
}: Readonly<{
  controls: StandardHostControls;
  table: CatalogTable;
  name: ClientCaseName;
}>): Promise<void> {
  const api = controls.client(table.name);
  const row = await controls.seed(table);
  const context = {
    controls,
    table,
    api,
    row,
    id: String(row.id),
    field: table.name === "chart_labels" ? "text" : "title",
  };
  if (name === "create") {
    await _runCreate(context);
    return;
  }
  await _runNamedCase({ context, name });
}
