import { createModelCrudClient } from "@avandar/clients";
import {
  applyFiltersToRows,
  isNullish,
  noop,
  promiseMapSequential,
} from "@avandar/utils";
import { LocalStoreError } from "@sync/src/LocalStoreError.ts";
import type {
  ClientReturningOnlyPromises,
  CrudModelSpec,
  ModelCrudClient,
  ModelCrudParserRegistry,
} from "@avandar/clients";
import type { FiltersByColumn } from "@avandar/utils";
import type { EmptyObject } from "type-fest";

/**
 * Whose records a store holds: one person of one project. `person` is
 * undefined while nobody is signed in. Lists are then empty and writes are
 * refused.
 */
export type LocalOwner = {
  project: string;
  person: string | undefined;
};

/**
 * Where one record lives. A record that names a workspace belongs to that
 * workspace and disappears with it. Without a workspace, a read, list or
 * removal covers all of the owner's records, in every workspace.
 */
export type LocalScope = LocalOwner & { workspace?: string };

/** One stored record: its key and the value written under it. */
export type LocalRecord = { key: string; value: unknown };

/**
 * Keeps the bytes that a store of records refuses, for example a dataset's
 * file. The record holds the opaque ID returned by `put` instead.
 *
 * A crash, or a `remove` that fails after a change was saved, can leave bytes
 * that no record names. Only the file store can find those.
 */
export type LocalFileStore = {
  /** Saves the bytes and returns the ID to keep in the record. */
  put: (scope: Readonly<LocalScope>, bytes: Blob) => Promise<string>;
  /** Returns the bytes of an ID, or undefined when they are gone. */
  get: (
    scope: Readonly<LocalScope>,
    fileId: string,
  ) => Promise<Blob | undefined>;
  /** Deletes the bytes of an ID. Deleting absent bytes is not an error. */
  remove: (scope: Readonly<LocalScope>, fileId: string) => Promise<void>;
};

/**
 * Storage for records that never leave this computer. Each store is opened
 * for one owner and applies that scope itself: it refuses to write a scope
 * that names somebody else, and it never returns their records.
 *
 * An absent record reads as undefined. A rejected promise means that the
 * storage failed or refused the call, so callers can tell the two apart.
 */
export type LocalStore = {
  /** Who the store is open for. A live store changes it at sign-in. */
  readonly owner: Readonly<LocalOwner>;
  /** Present when the store refuses bytes and keeps file IDs instead. */
  readonly files?: LocalFileStore;
  /** Returns the value under a key, or undefined when there is none. */
  read: (scope: Readonly<LocalScope>, key: string) => Promise<unknown>;
  /**
   * Present when the store can answer without waiting, as a browser's local
   * storage can. Returns the current value, and the same object until the
   * record changes. Throws when the storage cannot be read.
   */
  readNow?: (scope: Readonly<LocalScope>, key: string) => unknown;
  /** Adds or replaces the value under a key. */
  write: (
    scope: Readonly<LocalScope>,
    key: string,
    value: unknown,
  ) => Promise<void>;
  /**
   * Replaces the value under a key with what `change` returns for the current
   * one, as one step: no other tab or window can change the record in
   * between. `change` gets undefined for an absent record. When it returns
   * undefined or throws, nothing is written. A store may call it again after a
   * conflict, so it must only compute.
   */
  update: (
    scope: Readonly<LocalScope>,
    key: string,
    change: (current: unknown) => unknown,
  ) => Promise<void>;
  /** Returns the records whose key starts with `prefix`, ordered by key. */
  list: (scope: Readonly<LocalScope>, prefix: string) => Promise<LocalRecord[]>;
  /** Deletes one record. Deleting an absent record is not an error. */
  remove: (scope: Readonly<LocalScope>, key: string) => Promise<void>;
  /** Deletes the records whose key starts with `prefix`. */
  removeAll: (scope: Readonly<LocalScope>, prefix: string) => Promise<void>;
};

type LocalColumn<M extends CrudModelSpec> = Extract<keyof M["DBRead"], string>;

type LocalClientLogger = Parameters<
  ModelCrudClient<CrudModelSpec>["crudFunctions"]["getById"]
>[0]["logger"];

/**
 * A model's own records in the signed-in person's scope, as database rows.
 * Passed to the `queries` and `mutations` of a `LocalSpec`, which apply the
 * model's parsers themselves.
 */
export type LocalRecords<M extends CrudModelSpec> = {
  /** Returns who a new record belongs to. Throws when nobody is signed in. */
  getPerson: () => string;
  /** Returns one row, or undefined when the person has no such record. */
  read: (id: M["modelPrimaryKeyType"]) => Promise<M["DBRead"] | undefined>;
  /** Returns the person's rows, in one workspace or in all of them. */
  list: (
    options?: Readonly<{ workspace?: string }>,
  ) => Promise<Array<M["DBRead"]>>;
  /** Adds one row, or replaces all columns of the row with its key. */
  write: (row: M["DBInsert"]) => Promise<void>;
  /**
   * Changes the given columns of one row and returns it. Returns undefined,
   * and changes nothing, when the person has no such record. Refuses to move
   * a row to another workspace. Bytes that the change keeps are undefined in
   * the returned row if they cannot be read.
   */
  update: (
    options: Readonly<{ id: M["modelPrimaryKeyType"]; data: M["DBUpdate"] }>,
  ) => Promise<M["DBRead"] | undefined>;
  /** Deletes one row. */
  remove: (id: M["modelPrimaryKeyType"]) => Promise<void>;
  /** Deletes all of the person's rows, in every workspace. */
  clear: () => Promise<void>;
};

type LocalExtensionConfig<M extends CrudModelSpec> = {
  logger: LocalClientLogger;
  records: LocalRecords<M>;
};

/** Describes one model to `createLocalCrudClient`. */
export type LocalSpec<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = {
  modelName: M["modelName"];
  parsers: ModelCrudParserRegistry<M>;
  /** The column that identifies a row. */
  key: LocalColumn<M>;
  /** The column that names the person a row belongs to. */
  personColumn: LocalColumn<M>;
  /** The column that names the workspace a row belongs to, if any. */
  workspaceColumn?: LocalColumn<M>;
  /** The columns that hold bytes. A store may keep file IDs in their place. */
  byteFields?: ReadonlyArray<LocalColumn<M>>;
  /** The client's own queries. */
  queries?: (config: LocalExtensionConfig<M>) => ExtendedQueriesClient;
  /** The client's own mutations. */
  mutations?: (config: LocalExtensionConfig<M>) => ExtendedMutationsClient;
};

/** A CRUD client whose records stay on this computer. */
export type LocalCrud<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = ModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient>;

type LocalRow = Record<string, unknown>;

type LocalContext = {
  modelName: string;
  key: string;
  personColumn: string;
  workspaceColumn: string | undefined;
  byteFields: readonly string[];
  store: LocalStore;
  queue: LocalQueue;
};

/** Runs the changes of one client in the order in which they were requested. */
type LocalQueue = {
  /** Runs a change after the earlier changes to the same record. */
  runForKey: <T>(key: string, task: () => Promise<T>) => Promise<T>;
  /** Runs a change after all earlier ones and before all later ones. */
  runAlone: <T>(task: () => Promise<T>) => Promise<T>;
};

function _createQueue(): LocalQueue {
  const tails = new Map<string, Promise<void>>();
  let lastRunAlone: Promise<void> = Promise.resolve();
  return {
    runForKey: (key, task) => {
      const result = (tails.get(key) ?? lastRunAlone).then(task);
      const tail: Promise<void> = result.then(noop, noop).then(() => {
        if (tails.get(key) === tail) {
          tails.delete(key);
        }
      });
      tails.set(key, tail);
      return result;
    },
    runAlone: (task) => {
      const result = Promise.all([lastRunAlone, ...tails.values()]).then(task);
      tails.clear();
      lastRunAlone = result.then(noop, noop);
      return result;
    },
  };
}

function _getPrefix(context: Readonly<LocalContext>): string {
  return `${context.modelName}/`;
}

function _makeKeyFromId(context: Readonly<LocalContext>, id: unknown): string {
  return `${_getPrefix(context)}${String(id)}`;
}

function _getScopeFromRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ owner: LocalOwner; row: LocalRow }>,
): LocalScope {
  const { owner, row } = options;
  const person = row[context.personColumn];
  const workspace = context.workspaceColumn
    ? row[context.workspaceColumn]
    : undefined;
  return {
    project: owner.project,
    person: typeof person === "string" ? person : undefined,
    ...(typeof workspace === "string" ? { workspace } : {}),
  };
}

/**
 * Replaces the file IDs in a stored row with their bytes. `readFile` returns
 * the bytes of one ID.
 */
async function _loadBytes(
  context: Readonly<LocalContext>,
  options: Readonly<{
    row: LocalRow;
    readFile: (fileId: string) => Promise<Blob | undefined>;
  }>,
): Promise<LocalRow> {
  const loaded = { ...options.row };
  if (!context.store.files) {
    return loaded;
  }
  await promiseMapSequential(context.byteFields, async (field) => {
    const fileId = loaded[field];
    if (typeof fileId === "string") {
      loaded[field] = await options.readFile(fileId);
    }
  });
  return loaded;
}

function _loadRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ owner: LocalOwner; row: LocalRow }>,
): Promise<LocalRow> {
  const scope = _getScopeFromRow(context, options);
  return _loadBytes(context, {
    row: options.row,
    readFile: async (fileId) => {
      return context.store.files?.get(scope, fileId);
    },
  });
}

function _getFileIdsFromRow(
  context: Readonly<LocalContext>,
  row: Readonly<LocalRow> | undefined,
): string[] {
  return context.store.files && row
    ? context.byteFields
        .map((field) => {
          return row[field];
        })
        .filter((fileId): fileId is string => {
          return typeof fileId === "string";
        })
    : [];
}

async function _removeFiles(
  context: Readonly<LocalContext>,
  options: Readonly<{ scope: LocalScope; fileIds: readonly string[] }>,
): Promise<void> {
  await promiseMapSequential(options.fileIds, async (fileId) => {
    await context.store.files?.remove(options.scope, fileId);
  });
}

/**
 * Deletes files that no record names. A failure leaves bytes behind but takes
 * nothing from a record, so it does not change the outcome of the caller.
 */
async function _removeUnusedFiles(
  context: Readonly<LocalContext>,
  options: Readonly<{ scope: LocalScope; fileIds: readonly string[] }>,
): Promise<void> {
  const { scope, fileIds } = options;
  await promiseMapSequential(fileIds, (fileId) => {
    return _removeFiles(context, { scope, fileIds: [fileId] }).catch(noop);
  });
}

/**
 * Saves the bytes in `row` as files and puts their IDs in the row. Leaves no
 * file behind when one of them cannot be saved.
 */
async function _storeBytes(
  context: Readonly<LocalContext>,
  options: Readonly<{ scope: LocalScope; row: LocalRow }>,
): Promise<{ row: LocalRow; blobs: Map<string, Blob> }> {
  const { scope } = options;
  const { files } = context.store;
  const row = { ...options.row };
  const blobs = new Map<string, Blob>();
  if (!files) {
    return { row, blobs };
  }
  try {
    await promiseMapSequential(context.byteFields, async (field) => {
      const bytes = row[field];
      if (!isNullish(bytes)) {
        const fileId = await files.put(scope, bytes as Blob);
        row[field] = fileId;
        blobs.set(fileId, bytes as Blob);
      }
    });
  } catch (error) {
    await _removeUnusedFiles(context, { scope, fileIds: [...blobs.keys()] });
    throw error;
  }
  return { row, blobs };
}

async function _readStoredRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ owner: LocalOwner; key: string }>,
): Promise<LocalRow | undefined> {
  // The parsers of the calling client validate the row, so a malformed one
  // is rejected there.
  return (await context.store.read(options.owner, options.key)) as
    | LocalRow
    | undefined;
}

type ChangeRowOptions = {
  scope: LocalScope;
  key: string;
  changes: LocalRow;
  /**
   * Returns the row to store, given the current one and `changes` with file
   * IDs in place of bytes. Returns undefined to leave the record alone.
   */
  resolve: (
    current: LocalRow | undefined,
    changes: LocalRow,
  ) => LocalRow | undefined;
};

/**
 * Changes one record and returns it as it is afterwards, or undefined when
 * there is none.
 *
 * Bytes become files before the record is written, and files that it no longer
 * names are deleted after, so a failure at any point leaves a record whose
 * files exist. Rejects only if the change was not saved.
 */
async function _changeStoredRow(
  context: Readonly<LocalContext>,
  options: Readonly<ChangeRowOptions>,
): Promise<LocalRow | undefined> {
  const { scope, key, changes, resolve } = options;
  const { files } = context.store;
  const stored = await _storeBytes(context, { scope, row: changes });
  const newFileIds = [...stored.blobs.keys()];
  const result: { before?: LocalRow; after?: LocalRow } = {};
  try {
    await context.store.update(scope, key, (value) => {
      const current = value as LocalRow | undefined;
      const row = resolve(current, stored.row);
      result.before = current;
      result.after = row ?? current;
      return row;
    });
  } catch (error) {
    await _removeUnusedFiles(context, { scope, fileIds: newFileIds });
    throw error;
  }
  const { before, after } = result;
  const usedFileIds = _getFileIdsFromRow(context, after);
  await _removeUnusedFiles(context, {
    scope,
    fileIds: [...newFileIds, ..._getFileIdsFromRow(context, before)].filter(
      (fileId) => {
        return !usedFileIds.includes(fileId);
      },
    ),
  });
  return after
    ? _loadBytes(context, {
        row: after,
        readFile: async (fileId) => {
          return (
            stored.blobs.get(fileId) ??
            files?.get(scope, fileId).catch(() => {
              return undefined;
            })
          );
        },
      })
    : undefined;
}

async function _readRow(
  context: Readonly<LocalContext>,
  id: unknown,
): Promise<LocalRow | undefined> {
  const { owner } = context.store;
  const row = await _readStoredRow(context, {
    owner,
    key: _makeKeyFromId(context, id),
  });
  return row ? _loadRow(context, { owner, row }) : undefined;
}

async function _listRows(
  context: Readonly<LocalContext>,
  workspace: string | undefined,
): Promise<LocalRow[]> {
  const { owner } = context.store;
  const records = await context.store.list(
    { ...owner, ...(workspace === undefined ? {} : { workspace }) },
    _getPrefix(context),
  );
  return promiseMapSequential(records, ({ value }) => {
    return _loadRow(context, { owner, row: value as LocalRow });
  });
}

type InsertRowOptions = {
  row: LocalRow;
  upsert?: boolean;
  onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
};

async function _insertRow(
  context: Readonly<LocalContext>,
  options: Readonly<InsertRowOptions>,
): Promise<LocalRow> {
  const { row, upsert = false, onConflict } = options;
  const { owner } = context.store;
  if (
    onConflict?.columnNames.some((column) => {
      return column !== context.key;
    })
  ) {
    throw new LocalStoreError({
      code: "unsupported_operation",
      message: `${context.modelName} records only conflict on ${context.key}.`,
    });
  }
  const key = _makeKeyFromId(context, row[context.key]);
  return context.queue.runForKey(key, async () => {
    const saved = await _changeStoredRow(context, {
      scope: _getScopeFromRow(context, { owner, row }),
      key,
      changes: row,
      resolve: (current, changes) => {
        if (current && !upsert) {
          throw new LocalStoreError({
            code: "already_exists",
            message: `This ${context.modelName} record already exists.`,
          });
        }
        return current && onConflict?.ignoreDuplicates ? undefined : changes;
      },
    });
    return saved ?? row;
  });
}

function _updateRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ id: unknown; changes: LocalRow }>,
): Promise<LocalRow | undefined> {
  const { id, changes } = options;
  const { owner } = context.store;
  const key = _makeKeyFromId(context, id);
  return context.queue.runForKey(key, async () => {
    // Tells which workspace holds the record. The change itself applies to
    // the row that the store holds when it is written.
    const found = await _readStoredRow(context, { owner, key });
    if (!found) {
      return undefined;
    }
    const scope = _getScopeFromRow(context, {
      owner,
      row: { ...found, ...changes },
    });
    const { workspace } = _getScopeFromRow(context, { owner, row: found });
    if (scope.workspace !== workspace) {
      // A store can keep each workspace in its own file, and no single step
      // moves a record from one file to another.
      throw new LocalStoreError({
        code: "unsupported_operation",
        message: `An update cannot move a ${context.modelName} record to another workspace.`,
      });
    }
    return _changeStoredRow(context, {
      scope,
      key,
      changes,
      resolve: (current, storedChanges) => {
        return current ? { ...current, ...storedChanges } : undefined;
      },
    });
  });
}

/**
 * Deletes one record and its files. The files go first, so that a record
 * whose deletion failed still names what is left to delete.
 */
async function _removeStoredRow(
  context: Readonly<LocalContext>,
  options: Readonly<{
    owner: LocalOwner;
    key: string;
    row: LocalRow | undefined;
  }>,
): Promise<void> {
  const { owner, key, row } = options;
  if (row) {
    await _removeFiles(context, {
      scope: _getScopeFromRow(context, { owner, row }),
      fileIds: _getFileIdsFromRow(context, row),
    });
  }
  await context.store.remove(owner, key);
}

function _removeRow(
  context: Readonly<LocalContext>,
  id: unknown,
): Promise<void> {
  const { owner, files } = context.store;
  const key = _makeKeyFromId(context, id);
  return context.queue.runForKey(key, async () => {
    const row = files
      ? await _readStoredRow(context, { owner, key })
      : undefined;
    await _removeStoredRow(context, { owner, key, row });
  });
}

/**
 * Deletes all records of the model and their files. When one record fails,
 * the others are still deleted, and clearing again finishes the work.
 */
function _clearRows(context: Readonly<LocalContext>): Promise<void> {
  const { owner, files } = context.store;
  return context.queue.runAlone(async () => {
    const records =
      files && context.byteFields.length > 0
        ? await context.store.list(owner, _getPrefix(context))
        : [];
    const failures: unknown[] = [];
    await promiseMapSequential(records, async ({ key, value }) => {
      try {
        await _removeStoredRow(context, { owner, key, row: value as LocalRow });
      } catch (error) {
        failures.push(error);
      }
    });
    if (failures.length > 0) {
      throw failures[0];
    }
    await context.store.removeAll(owner, _getPrefix(context));
  });
}

function _createLocalRecords<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): LocalRecords<M> {
  return {
    getPerson: () => {
      const { person } = context.store.owner;
      if (person === undefined) {
        throw new LocalStoreError({
          code: "no_person",
          message: `Nobody is signed in to own this ${context.modelName} record.`,
        });
      }
      return person;
    },
    read: (id) => {
      return _readRow(context, id) as Promise<M["DBRead"] | undefined>;
    },
    list: ({ workspace } = {}) => {
      return _listRows(context, workspace) as Promise<Array<M["DBRead"]>>;
    },
    write: async (row) => {
      await _insertRow(context, { row, upsert: true });
    },
    update: ({ id, data }) => {
      return _updateRow(context, { id, changes: data }) as Promise<
        M["DBRead"] | undefined
      >;
    },
    remove: (id) => {
      return _removeRow(context, id);
    },
    clear: () => {
      return _clearRows(context);
    },
  };
}

type LocalCrudFunctions<M extends CrudModelSpec> =
  ModelCrudClient<M>["crudFunctions"];

type LocalOrder = ReadonlyArray<{
  column: string;
  direction: "asc" | "desc";
}>;

async function _listMatchingRows<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
  where: FiltersByColumn<M["DBRead"]> | undefined,
): Promise<Array<M["DBRead"]>> {
  const workspace = context.workspaceColumn
    ? (where as FiltersByColumn<LocalRow> | undefined)?.[
        context.workspaceColumn
      ]?.eq
    : undefined;
  const rows = (await _listRows(
    context,
    typeof workspace === "string" ? workspace : undefined,
  )) as Array<M["DBRead"]>;
  return where ? applyFiltersToRows(rows, where) : rows;
}

function _compareRows(options: {
  left: Readonly<LocalRow>;
  right: Readonly<LocalRow>;
  orderBy: LocalOrder;
}): number {
  const { left, right, orderBy } = options;
  const difference = orderBy
    .map(({ column, direction }) => {
      const [first, second] = [left[column], right[column]] as [string, string];
      const order = first < second ? -1 : first > second ? 1 : 0;
      return direction === "desc" ? -order : order;
    })
    .find((order) => {
      return order !== 0;
    });
  return difference ?? 0;
}

function _createReadFunctions<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): Pick<LocalCrudFunctions<M>, "getById" | "getCount" | "getPage"> {
  return {
    getById: async ({ id }) => {
      return isNullish(id)
        ? undefined
        : (_readRow(context, id) as Promise<M["DBRead"] | undefined>);
    },
    getCount: async ({ where }) => {
      return (await _listMatchingRows<M>(context, where)).length;
    },
    getPage: async ({ where, orderBy = [], pageSize, pageNum }) => {
      const rows = await _listMatchingRows<M>(context, where);
      const start = pageNum * pageSize;
      return rows
        .sort((left, right) => {
          return _compareRows({ left, right, orderBy });
        })
        .slice(start, start + pageSize);
    },
  };
}

function _createWriteFunctions<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): Omit<LocalCrudFunctions<M>, "getById" | "getCount" | "getPage"> {
  return {
    insert: ({ data, upsert, onConflict }) => {
      return _insertRow(context, {
        row: data,
        upsert,
        onConflict,
      }) as Promise<M["DBRead"]>;
    },
    bulkInsert: ({ data, upsert, onConflict }) => {
      return promiseMapSequential(data, (row) => {
        return _insertRow(context, {
          row,
          upsert,
          onConflict,
        }) as Promise<M["DBRead"]>;
      });
    },
    update: async ({ id, data }) => {
      const row = await _updateRow(context, { id, changes: data });
      if (!row) {
        throw new Error(`Could not find the ${context.modelName} to update.`);
      }
      return row as M["DBRead"];
    },
    delete: ({ id }) => {
      return _removeRow(context, id);
    },
    bulkDelete: async ({ ids }) => {
      await promiseMapSequential(ids, (id) => {
        return _removeRow(context, id);
      });
    },
  };
}

/**
 * Creates a CRUD client for a model whose records stay on this computer, for
 * example a privacy log. It has the methods of every other model client, and
 * it has no sync host, so nothing it writes can enter the sync queue.
 *
 * The store decides whose records are visible. Changes to one record run in
 * the order in which they were requested, and each is one step for every
 * other tab or window.
 */
export function createLocalCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  spec: Readonly<LocalSpec<M, ExtendedQueriesClient, ExtendedMutationsClient>>,
  store: LocalStore,
): LocalCrud<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const { modelName, parsers, queries, mutations } = spec;
  const context: LocalContext = {
    modelName,
    key: spec.key,
    personColumn: spec.personColumn,
    workspaceColumn: spec.workspaceColumn,
    byteFields: spec.byteFields ?? [],
    store,
    queue: _createQueue(),
  };
  const records = _createLocalRecords<M>(context);
  return createModelCrudClient<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >({
    modelName,
    parsers,
    crudFunctions: {
      ..._createReadFunctions<M>(context),
      ..._createWriteFunctions<M>(context),
    },
    additionalQueries: queries
      ? ({ clientLogger }) => {
          return queries({ logger: clientLogger, records });
        }
      : undefined,
    additionalMutations: mutations
      ? ({ clientLogger }) => {
          return mutations({ logger: clientLogger, records });
        }
      : undefined,
  });
}
