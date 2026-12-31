import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeObjectFromEntries, matchLiteral, pickProps } from "@avandar/utils";
import { openStandardHostChannel } from "@sync/src/__tests__/openStandardHostChannel/openStandardHostChannel.ts";
import {
  TEST_WORKSPACE_ID,
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { bindCrud } from "@sync/src/bindCrud/bindCrud.ts";
import { expect } from "vitest";
import { z } from "zod";
import type { HostChild } from "@sync/src/__tests__/openStandardHostChannel/openStandardHostChannel.ts";
import type { StandardModel } from "@sync/src/__tests__/standardCases.fixtures.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type {
  Catalog,
  CatalogTable,
} from "@sync/src/register/register.types.ts";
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
const WireBytes = z.array(z.number().int().min(0).max(255));
const RecordedOperations = z.array(
  z.looseObject({
    operationId: z.string(),
    state: z.string(),
    requestBytes: WireBytes,
    refusalReason: z.string().nullable(),
  }),
);
const DispatchReply = z.looseObject({
  error: z.string().nullable(),
  requests: z.array(z.looseObject({ route: z.string(), bytes: WireBytes })),
});
type DispatchResult = z.output<typeof DispatchReply>;
function _buildStandardHost(): void {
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

type Command = (input: unknown) => Promise<unknown>;
type Controls = ReturnType<typeof _controls>;
type CaseContext = {
  controls: Controls;
  table: CatalogTable;
  row: SyncRow;
  id: string;
  field: string;
  api: ReturnType<Controls["client"]>;
};
function _spawn(): HostChild {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     Deno child-process types omit EventEmitter methods */
  return spawn(
    join(
      targetDirectory,
      "debug",
      process.platform === "win32" ? "sync-test-host.exe" : "sync-test-host",
    ),
    ["--standard-cases-stdio"],
    { stdio: ["pipe", "pipe", "pipe"] },
  ) as unknown as HostChild;
}

async function _openStandardHost(
  catalog: Catalog,
): Promise<
  Controls & { adapter: ClientCaseAdapter; close: () => Promise<void> }
> {
  const channel = openStandardHostChannel(_spawn);
  const { close } = channel;
  try {
    await channel.command({
      dbPath: channel.dbPath,
      catalog: JSON.stringify(catalog),
      workspaceId: TEST_WORKSPACE_ID,
      personId: TEST_AUTHOR_ID,
    });
    const controls = _controls({ catalog, command: channel.command });
    // A store answers no read before its first complete download.
    const starting = await controls.snapshot();
    if (starting.error !== null) {
      throw new Error(`Starting snapshot failed: ${starting.error}`);
    }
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
  const server = _makeScriptedServer(catalog);
  const host = {
    request: (request: unknown) => {
      return command({ kind: "request", request });
    },
    observe: () => {
      return () => {};
    },
  };
  const client = (table: string) => {
    return bindCrud<StandardModel>(
      { modelName: table, tableName: table, dbTablePrimaryKey: "id" },
      host,
    );
  };
  return {
    command,
    client,
    operations: async () => {
      return RecordedOperations.parse(await command({ kind: "operations" }));
    },
    send: async (reply: unknown) => {
      return DispatchReply.parse(await command({ kind: "send", replies: [reply] }));
    },
    accept: () => {
      return _accept(command);
    },
    snapshot: (rows: Record<string, SyncRow[]> = {}) => {
      return _snapshot({ server, command, rows });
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
type PullScope = "account" | "workspace";
type ScriptedServer = ReturnType<typeof _makeScriptedServer>;

/**
 * Remembers which rows each store holds, so that it can answer a pull with
 * the differences from the rows a test wants the person to see.
 */
function _makeScriptedServer(catalog: Catalog) {
  const serverId = crypto.randomUUID();
  const heldKeys = new Map<string, readonly string[]>();
  const knownScopes = new Set<PullScope>();
  let version = 0;
  const tablesByScope = {
    account: catalog.tables.filter((table) => {
      return "account" in table.scope;
    }),
    workspace: catalog.tables.filter((table) => {
      return !("account" in table.scope);
    }),
  } satisfies Record<PullScope, CatalogTable[]>;
  const identity = { serverId, changes: {}, gone: {}, more: {}, complete: false };
  return {
    scopes: (["account", "workspace"] as const).filter((scope) => {
      return tablesByScope[scope].length > 0;
    }),
    replies: (
      scope: PullScope,
      rows: Readonly<Record<string, readonly SyncRow[]>>,
    ) => {
      const names = tablesByScope[scope].map(({ name }) => {
        return name;
      });
      const changes = makeObjectFromEntries(
        names.map((name) => {
          const entries = (rows[name] ?? []).map((row) => {
            version += 1;
            return { key: String(row.id), version: String(version), row };
          });
          return [name, entries];
        }),
      );
      const gone = makeObjectFromEntries(
        names.map((name) => {
          const current = changes[name]!.map(({ key }) => {
            return key;
          });
          const missing = (heldKeys.get(name) ?? []).filter((key) => {
            return !current.includes(key);
          });
          heldKeys.set(name, current);
          return [name, missing];
        }),
      );
      const page = { serverId, changes, gone, more: {}, complete: true };
      // The first reply to a new store only tells it which server answers.
      const replies = knownScopes.has(scope) ? [page] : [identity, page];
      knownScopes.add(scope);
      return replies;
    },
  };
}

/** Installs a complete snapshot of `rows` in the store of every scope. */
async function _snapshot(options: {
  server: ScriptedServer;
  command: Command;
  rows: Record<string, SyncRow[]>;
}): Promise<DispatchResult> {
  const { server, command, rows } = options;
  const results: DispatchResult[] = [];
  for (const scope of server.scopes) {
    results.push(
      DispatchReply.parse(
        await command({
          kind: "pull",
          scope,
          replies: server.replies(scope, rows),
        }),
      ),
    );
  }
  return {
    error:
      results.find(({ error }) => {
        return error !== null;
      })?.error ?? null,
    requests: results.flatMap(({ requests }) => {
      return requests;
    }),
  };
}
async function _accept(command: Command): Promise<DispatchResult> {
  const nextOperation = RecordedOperations.parse(
    await command({ kind: "operations" }),
  ).find((op) => {
    return op.state === "waiting" || op.state === "sending";
  });
  return DispatchReply.parse(
    await command({
      kind: "send",
      replies: [
        { operationId: nextOperation?.operationId, status: "accepted" },
      ],
    }),
  );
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
  await api.update({ id, data: { [field]: "West" } });
  const other = await controls.seed(table);
  const edit = (await controls.operations())[1]!;
  const refusal = await controls.send({
    operationId: edit.operationId,
    status: "refused",
    reason: "forbidden",
  });
  expect(refusal.error).toBeNull();
  expect(await api.getById({ id })).toMatchObject({ [field]: "North" });
  expect(
    (await controls.operations()).map(pickProps(["state", "refusalReason"])),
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
  await _runNamedCase({ context, name });
}

async function _runNamedCase({
  context,
  name,
}: {
  context: CaseContext;
  name: Exclude<ClientCaseName, "create">;
}): Promise<void> {
  const { api } = context;
  await api.update({ id: context.id, data: { [context.field]: "South" } });
  const unavailable = () => {
    throw new Error(`No runnable capability for ${name}`);
  };
  const handlers = {
    edit: () => {
      return _runEdit(context);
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
    delete: unavailable,
    conflict: unavailable,
    lostAccess: unavailable,
  } satisfies Record<typeof name, () => Promise<void>>;
  if (!Object.hasOwn(handlers, name)) {
    unavailable();
  }
  await matchLiteral(name, handlers);
}

/**
 * Builds the real test executable and opens its scripted client contract
 * host.
 */
export const StandardCasesHost = {
  /** Builds the stdio executable once for the standard client suite. */
  build: _buildStandardHost,
  /**
   * Returns a case adapter, scripted controls and a close function for an
   * isolated store.
   */
  open: _openStandardHost,
};
