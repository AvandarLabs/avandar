/**
 * The two kinds of local store, so that one list of cases can run on both:
 * the web app's Dexie store and an in-memory store with the SQLite rules. A
 * test file imports `fake-indexeddb/auto` first, before anything loads Dexie.
 */
import { makeObjectFromEntries, promiseMapSequential } from "@avandar/utils";
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles";
import { createDexieLocalStore } from "@/clients/localRecords/createDexieLocalStore";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { LocalFileStore, LocalStore } from "@avandar/sync";

const PROJECT = "project-1";

/** The workspaces that tests use as those on this computer. */
const WORKSPACES = [
  "workspace-1",
  "workspace-2",
  "22222222-2222-4222-8222-222222222222",
];

/** The columns whose bytes the SQLite rules replace with a file ID. */
const BYTE_FIELDS = ["parquetData", "sourceBytes"];

type LocalModelName =
  | "ClarificationAuditEntry"
  | "ConsentAuditEntry"
  | "LocalDataset";

type LocalRow = Record<string, unknown>;

/** One kind of local store, with direct access to what it has stored. */
export type LocalStoreHarness = {
  name: string;
  /**
   * Whether the store knows which workspaces are on this computer, and so
   * refuses a call that names any other. The browser database does not know.
   */
  refusesUnknownWorkspaces: boolean;
  /** Opens the store for one person, or for nobody. */
  open: (person: string | undefined) => LocalStore;
  /** Stores rows as they are, each for the person and workspace it names. */
  seed: (
    modelName: LocalModelName,
    rows: ReadonlyArray<Readonly<object>>,
  ) => Promise<void>;
  /** Returns every stored row of a model, whoever it belongs to. */
  getRows: (modelName: LocalModelName) => Promise<LocalRow[]>;
  /** Empties the store. */
  reset: () => Promise<void>;
};

function _createDexieHarness(): LocalStoreHarness {
  return {
    name: "Dexie",
    refusesUnknownWorkspaces: false,
    open: (person) => {
      return createDexieLocalStore({
        db: AvaDexie.DB,
        owner: { project: PROJECT, person },
      });
    },
    seed: async (modelName, rows) => {
      await AvaDexie.DB.table(modelName).bulkPut(rows);
    },
    getRows: (modelName) => {
      return AvaDexie.DB.table<LocalRow>(modelName).toArray();
    },
    reset: async () => {
      await AvaDexie.DB.open();
      await promiseMapSequential(
        ["ClarificationAuditEntry", "ConsentAuditEntry", "LocalDataset"],
        (modelName) => {
          return AvaDexie.DB.table(modelName).clear();
        },
      );
    },
  };
}

/** Returns a row with `mapField` applied to each column that holds bytes. */
async function _mapByteFields(
  options: Readonly<{
    row: Readonly<LocalRow>;
    mapField: (value: unknown) => Promise<unknown>;
  }>,
): Promise<LocalRow> {
  const entries = await promiseMapSequential(
    Object.entries(options.row),
    async ([field, value]): Promise<[string, unknown]> => {
      return BYTE_FIELDS.includes(field) && value
        ? [field, await options.mapField(value)]
        : [field, value];
    },
  );
  return makeObjectFromEntries(entries);
}

/** Writes rows as the app would, with bytes kept as files. */
async function _seedSqliteRows(
  options: Readonly<{
    open: (person: string | undefined) => LocalStore;
    files: LocalFileStore;
    modelName: LocalModelName;
    rows: ReadonlyArray<Readonly<object>>;
  }>,
): Promise<void> {
  const { open, files, modelName } = options;
  await promiseMapSequential(options.rows, async (row) => {
    const { userId, workspaceId, id, datasetId } = row as Record<
      string,
      string
    >;
    const scope = {
      project: PROJECT,
      person: userId,
      workspace: workspaceId,
    };
    await open(userId).write(
      scope,
      `${modelName}/${id ?? datasetId}`,
      await _mapByteFields({
        row: row as LocalRow,
        mapField: (bytes) => {
          return files.put(scope, bytes as Blob);
        },
      }),
    );
  });
}

function _createSqliteRulesHarness(): LocalStoreHarness {
  let profiles = InMemoryLocalProfiles.create({ workspaces: WORKSPACES });
  let { files } = InMemoryLocalProfiles.createFileStore();
  const open = (person: string | undefined) => {
    return profiles.openStore({ project: PROJECT, person }, { files });
  };
  return {
    name: "in memory with the SQLite rules",
    refusesUnknownWorkspaces: true,
    open,
    seed: async (modelName, rows) => {
      await _seedSqliteRows({ open, files, modelName, rows });
    },
    getRows: (modelName) => {
      const records = profiles.allRecords().filter(({ key }) => {
        return key.startsWith(`${modelName}/`);
      });
      return promiseMapSequential(records, ({ value }) => {
        return _mapByteFields({
          row: value as LocalRow,
          mapField: (fileId) => {
            return files.get({ project: PROJECT, person: "" }, String(fileId));
          },
        });
      });
    },
    reset: async () => {
      profiles = InMemoryLocalProfiles.create({ workspaces: WORKSPACES });
      ({ files } = InMemoryLocalProfiles.createFileStore());
    },
  };
}

/** Both kinds of local store, for `describe.each`. */
export const LOCAL_STORE_HARNESSES: readonly LocalStoreHarness[] = [
  _createDexieHarness(),
  _createSqliteRulesHarness(),
];
