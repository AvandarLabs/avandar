import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prop } from "@avandar/utils";
import { makeScriptedServer } from "@sync/src/__tests__/makeScriptedServer.ts";
import { openStandardHostChannel } from "@sync/src/__tests__/openStandardHostChannel/openStandardHostChannel.ts";
import { runStandardCase } from "@sync/src/__tests__/runStandardCase.ts";
import {
  TEST_WORKSPACE_ID,
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { bindCrud } from "@sync/src/bindCrud/bindCrud.ts";
import { createConflictActions } from "@sync/src/conflicts/createConflictActions.ts";
import { z } from "zod";
import type { ScriptedServer } from "@sync/src/__tests__/makeScriptedServer.ts";
import type { HostChild } from "@sync/src/__tests__/openStandardHostChannel/openStandardHostChannel.ts";
import type { StandardModel } from "@sync/src/__tests__/standardCases.fixtures.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type {
  ConflictActions,
  ConflictActionsConfig,
} from "@sync/src/conflicts/conflicts.types.ts";
import type {
  Catalog,
  CatalogTable,
} from "@sync/src/register/register.types.ts";
import type { ClientCaseAdapter } from "@sync/src/standardCases.ts";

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
const RefusedDrafts = z.array(
  z.object({
    change: z.number(),
    kind: z.enum(["insert", "update"]),
    table: z.string(),
    key: z.string(),
    data: z.record(z.string(), z.unknown()),
    deletedRecord: z.record(z.string(), z.unknown()).nullable(),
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
/** The scripted commands a case drives its host with. */
export type StandardHostControls = ReturnType<typeof _controls>;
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

async function _openStandardHost(catalog: Catalog): Promise<
  StandardHostControls & {
    adapter: ClientCaseAdapter;
    close: () => Promise<void>;
  }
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
        return runStandardCase({ ...test, controls });
      },
    };
    return { ...controls, adapter, close };
  } catch (error) {
    await close();
    throw error;
  }
}
function _seedData(table: CatalogTable): SyncRow {
  const child = table.name === "chart_labels";
  return {
    workspace_id: TEST_WORKSPACE_ID,
    [child ? "text" : "title"]: "North",
    ...(child ? { folder_id: TEST_INDIVIDUAL_ID } : {}),
  };
}
/** Restores and copies records of the standard tables. */
function _makeConflictActions({
  catalog,
  getRows,
  overrides,
}: Readonly<{
  catalog: Catalog;
  getRows: ConflictActionsConfig["getRows"];
  overrides: Partial<ConflictActionsConfig>;
}>): ConflictActions {
  return createConflictActions({
    getTables: async () => {
      return catalog.tables;
    },
    copyableTables: ["chart_labels"],
    getRows,
    getPublicationColumns: () => {
      return ["slug"];
    },
    getAccessColumns: () => {
      return ["author_id"];
    },
    ...overrides,
  });
}

/** What a test can read and send of the edits that wait in the store. */
type QueueControls = Readonly<{
  /** What the person can still do with the records of a refused edit. */
  refusedDrafts: (
    operationId: string,
  ) => Promise<z.infer<typeof RefusedDrafts>>;
  operations: () => Promise<z.infer<typeof RecordedOperations>>;
  send: (reply: unknown) => Promise<z.infer<typeof DispatchReply>>;
  accept: () => ReturnType<typeof _accept>;
}>;

/** Reads and sends the edits that wait in the store. */
function _queueControls(command: Command): QueueControls {
  return {
    refusedDrafts: async (operationId: string) => {
      return RefusedDrafts.parse(
        await command({ kind: "drafts", operationId }),
      );
    },
    operations: async () => {
      return RecordedOperations.parse(await command({ kind: "operations" }));
    },
    send: async (reply: unknown) => {
      return DispatchReply.parse(
        await command({ kind: "send", scope: "workspace", replies: [reply] }),
      );
    },
    accept: () => {
      return _accept(command);
    },
  };
}

function _controls(options: { catalog: Catalog; command: Command }) {
  const { catalog, command } = options;
  const server = makeScriptedServer(catalog);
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
  const makeConflicts = (
    overrides: Partial<ConflictActionsConfig> = {},
  ): ConflictActions => {
    return _makeConflictActions({ catalog, getRows: client, overrides });
  };
  return {
    command,
    client,
    /** Restores and copies through this host. */
    conflicts: makeConflicts(),
    makeConflicts,
    ..._queueControls(command),
    snapshot: (rows: Record<string, SyncRow[]> = {}) => {
      return _snapshot({ server, command, rows });
    },
    seed: (table: CatalogTable) => {
      return client(table.name).insert({ data: _seedData(table) });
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
    requests: results.flatMap(prop("requests")),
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
      scope: "workspace",
      replies: [
        { operationId: nextOperation?.operationId, status: "accepted" },
      ],
    }),
  );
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
