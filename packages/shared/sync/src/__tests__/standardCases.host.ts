import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import {
  TEST_WORKSPACE_ID,
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { bindCrud } from "@sync/src/bindCrud/bindCrud.ts";
import { expect } from "vitest";
import type { StandardModel } from "@sync/src/__tests__/standardCases.fixtures.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { Catalog, CatalogTable } from "@sync/src/register.types.ts";
import type {
  ClientCaseAdapter,
  ClientCaseName,
} from "@sync/src/standardCases.ts";

const hostDirectory = fileURLToPath(
  new URL("../../test-host/", import.meta.url),
);
const targetDirectory = fileURLToPath(
  new URL("../../../../../.temp/standard-cases-target/", import.meta.url),
);
type RecordedOperation = {
  operationId: string;
  state: string;
  requestBytes: number[];
  refusalReason: string | null;
};
type DispatchResult = {
  error: string | null;
  requests: Array<{ route: string; bytes: number[] }>;
};

/** Builds the real stdio test host once for the standard client suite. */
export function buildStandardHost(): void {
  const result = spawnSync(
    "cargo",
    [
      "build",
      "--locked",
      "--manifest-path",
      join(hostDirectory, "Cargo.toml"),
      "--bin",
      "sync-test-host",
      "--target-dir",
      targetDirectory,
    ],
    { encoding: "utf8", timeout: 300_000 },
  );
  if (result.status !== 0) {
    throw new Error(
      `Standard host build failed: ${result.error?.message ?? result.stderr}`,
    );
  }
}

type Command = <T>(input: unknown) => Promise<T>;
type Controls = ReturnType<typeof _controls>;
type CaseContext = {
  controls: Controls;
  table: CatalogTable;
  row: SyncRow;
  id: string;
  field: string;
  api: ReturnType<Controls["client"]>;
};
type Waiter = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};
function _wireChild(child: ReturnType<typeof _spawn>) {
  const pending: Waiter[] = [];
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    const reply = JSON.parse(line) as {
      ok: boolean;
      value?: unknown;
      error?: string;
    };
    const waiter = pending.shift();
    if (reply.ok) {
      waiter?.resolve(reply.value);
    } else {
      waiter?.reject(new Error(reply.error));
    }
  });
  child.on("error", (error) => {
    pending.splice(0).forEach(({ reject }) => {
      reject(error);
    });
  });
  const exited = new Promise<void>((resolve) => {
    child.once("close", () => {
      pending.splice(0).forEach(({ reject }) => {
        reject(new Error("Standard host exited before replying"));
      });
      resolve();
    });
  });
  function command<T>(input: unknown): Promise<T> {
    return new Promise<unknown>((resolve, reject) => {
      pending.push({ resolve, reject });
      child.stdin.write(`${JSON.stringify(input)}\n`);
    }) as Promise<T>;
  }
  return {
    command,
    close: async () => {
      child.stdin.end();
      await exited;
      lines.close();
    },
  };
}
function _spawn() {
  return spawn(
    join(
      targetDirectory,
      "debug",
      process.platform === "win32" ? "sync-test-host.exe" : "sync-test-host",
    ),
    ["--standard-cases-stdio"],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
}

/** Opens a Rust host with line-delimited requests and scripted replies. */
export async function openStandardHost(
  catalog: Catalog,
): Promise<
  Controls & { adapter: ClientCaseAdapter; close: () => Promise<void> }
> {
  const directory = mkdtempSync(join(tmpdir(), "sync-standard-case-"));
  const channel = _wireChild(_spawn());
  async function close(): Promise<void> {
    await channel.close();
    rmSync(directory, { recursive: true, force: true });
  }
  try {
    await channel.command({
      dbPath: join(directory, "store.sqlite"),
      catalog: JSON.stringify(catalog),
      workspaceId: TEST_WORKSPACE_ID,
      personId: TEST_AUTHOR_ID,
    });
    const controls = _controls({ catalog, command: channel.command });
    const adapter: ClientCaseAdapter = {
      runCase: (test) => {
        return _runCase({ ...test, controls });
      },
    };
    return { ...controls, adapter, close };
  } catch (error) {
    await close();
    throw error;
  }
}
function _controls(options: { catalog: Catalog; command: Command }) {
  const { catalog, command } = options;
  const host = {
    request: (request: unknown) => {
      return command({ kind: "request", request });
    },
    observe: () => {
      return () => {};
    },
  };
  function client(table: string) {
    return bindCrud<StandardModel>(
      { modelName: table, tableName: table, dbTablePrimaryKey: "id" },
      host,
    );
  }
  return {
    command,
    client,
    operations: () => {
      return command<RecordedOperation[]>({ kind: "operations" });
    },
    dispatch: (input: { kind: "send" | "pull"; reply: unknown }) => {
      return command<DispatchResult>(input);
    },
    accept: () => {
      return _accept(command);
    },
    snapshot: (rows: Record<string, SyncRow[]> = {}) => {
      return _snapshot({ catalog, command, rows });
    },
    seed: (table: CatalogTable) => {
      const child = table.name === "chart_labels";
      return client(table.name).insert({
        data: {
          workspace_id: TEST_WORKSPACE_ID,
          [child ? "text" : "title"]: "North",
          ...(child ? { folder_id: TEST_INDIVIDUAL_ID } : {}),
        },
      });
    },
  };
}
function _snapshot(options: {
  catalog: Catalog;
  command: Command;
  rows: Record<string, SyncRow[]>;
}): Promise<DispatchResult> {
  const { catalog, command, rows } = options;
  return command({
    kind: "pull",
    reply: {
      complete: true,
      rows: Object.fromEntries(
        catalog.tables.map(({ name }) => {
          return [name, rows[name] ?? []];
        }),
      ),
    },
  });
}
async function _accept(command: Command): Promise<DispatchResult> {
  const nextOperation = (
    await command<RecordedOperation[]>({ kind: "operations" })
  ).find((op) => {
    return op.state === "waiting" || op.state === "sending";
  });
  return command({
    kind: "send",
    reply: { operationId: nextOperation?.operationId, status: "accepted" },
  });
}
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
  });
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
  const lost = await controls.dispatch({
    kind: "send",
    reply: { unknown: true },
  });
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
  await api.update({ id, data: { [field]: "West" } });
  const other = await controls.seed(table);
  const edit = (await controls.operations())[1]!;
  const refusal = await controls.dispatch({
    kind: "send",
    reply: {
      operationId: edit.operationId,
      status: "refused",
      reason: "forbidden",
    },
  });
  expect(refusal.error).toBeNull();
  expect(await api.getById({ id })).toMatchObject({ [field]: "North" });
  expect(
    (await controls.operations()).map(({ state, refusalReason }) => {
      return { state, refusalReason };
    }),
  ).toEqual([
    { state: "accepted", refusalReason: null },
    { state: "refused", refusalReason: "forbidden" },
    { state: "blocked", refusalReason: `blocked_by:${edit.operationId}` },
    { state: "waiting", refusalReason: null },
  ]);
  await controls.accept();
  expect(await api.getById({ id: String(other.id) })).toEqual(other);
  expect((await controls.operations())[3]!.state).toBe("accepted");
}
async function _runCase({
  controls,
  table,
  name,
}: {
  controls: Controls;
  table: CatalogTable;
  name: ClientCaseName;
}): Promise<void> {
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
  await api.update({ id: context.id, data: { [context.field]: "South" } });
  switch (name) {
    case "edit":
      await _runEdit(context);
      return;
    case "restart":
      await _runRestart(context);
      return;
    case "repeat":
      await _runRepeat(context);
      return;
    case "refuse":
      await _runRefuse(context);
      return;
    default:
      throw new Error(`No runnable capability for ${name}`);
  }
}
