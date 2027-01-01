import { constant, promiseMapSequential } from "@avandar/utils";
import {
  getFileIdsFromRow,
  getPrefix,
  getScopeFromRow,
  loadBytes,
  loadRow,
  makeKeyFromId,
  removeFiles,
  removeUnusedFiles,
  storeBytes,
} from "@sync/src/localRowFileHelpers.ts";
import { LocalStoreError } from "@sync/src/LocalStoreError.ts";
import type { LocalContext, LocalRow } from "@sync/src/localRowFileHelpers.ts";
import type { LocalOwner, LocalScope } from "@sync/src/LocalStore.types.ts";

async function _readStoredRow(
  options: Readonly<{
    context: Readonly<LocalContext>;
    owner: LocalOwner;
    key: string;
  }>,
): Promise<LocalRow | undefined> {
  const { context } = options;
  // The parsers of the calling client validate the row, so a malformed one
  // is rejected there.
  return (await context.store.read(options.owner, options.key)) as
    | LocalRow
    | undefined;
}

type ChangeRowOptions = {
  context: Readonly<LocalContext>;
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
  options: Readonly<ChangeRowOptions>,
): Promise<LocalRow | undefined> {
  const { context, scope, key, changes, resolve } = options;
  const { files } = context.store;
  const stored = await storeBytes(context, { scope, row: changes });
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
    await removeUnusedFiles(context, { scope, fileIds: newFileIds });
    throw error;
  }
  const { before, after } = result;
  const usedFileIds = getFileIdsFromRow({ context, row: after });
  await removeUnusedFiles(context, {
    scope,
    fileIds: [
      ...newFileIds,
      ...getFileIdsFromRow({ context, row: before }),
    ].filter((fileId) => {
      return !usedFileIds.includes(fileId);
    }),
  });
  return after
    ? loadBytes(context, {
        row: after,
        readFile: async (fileId) => {
          return (
            stored.blobs.get(fileId) ??
            files?.get(scope, fileId).catch(constant(undefined))
          );
        },
      })
    : undefined;
}

/** Returns one row with its bytes, or undefined when there is none. */
export async function readRow(
  options: Readonly<{ context: Readonly<LocalContext>; id: unknown }>,
): Promise<LocalRow | undefined> {
  const { context, id } = options;
  const { owner } = context.store;
  const row = await _readStoredRow({
    context,
    owner,
    key: makeKeyFromId({ context, id }),
  });
  return row ? loadRow(context, { owner, row }) : undefined;
}

/** Returns the person's rows, in one workspace or in all of them. */
export async function listRows(
  options: Readonly<{
    context: Readonly<LocalContext>;
    workspace: string | undefined;
  }>,
): Promise<LocalRow[]> {
  const { context, workspace } = options;
  const { owner } = context.store;
  const records = await context.store.list(
    { ...owner, ...(workspace === undefined ? {} : { workspace }) },
    getPrefix(context),
  );
  return promiseMapSequential(records, ({ value }) => {
    return loadRow(context, { owner, row: value as LocalRow });
  });
}

/** Adds one row, or replaces it when `upsert` is set. */
export async function insertRow(
  context: Readonly<LocalContext>,
  options: Readonly<{
    row: LocalRow;
    upsert?: boolean;
    onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
  }>,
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
  const key = makeKeyFromId({ context, id: row[context.key] });
  return context.queue.runForKey(key, async () => {
    const saved = await _changeStoredRow({
      context,
      scope: getScopeFromRow(context, { owner, row }),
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

/** Changes columns of one row and returns it, or undefined if absent. */
export function updateRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ id: unknown; changes: LocalRow }>,
): Promise<LocalRow | undefined> {
  const { id, changes } = options;
  const { owner } = context.store;
  const key = makeKeyFromId({ context, id });
  return context.queue.runForKey(key, async () => {
    // Tells which workspace holds the record. The change itself applies to
    // the row that the store holds when it is written.
    const found = await _readStoredRow({ context, owner, key });
    if (!found) {
      return undefined;
    }
    const scope = getScopeFromRow(context, {
      owner,
      row: { ...found, ...changes },
    });
    const { workspace } = getScopeFromRow(context, { owner, row: found });
    if (scope.workspace !== workspace) {
      // A store can keep each workspace in its own file, and no single step
      // moves a record from one file to another.
      throw new LocalStoreError({
        code: "unsupported_operation",
        message: `An update cannot move a ${context.modelName} record to another workspace.`,
      });
    }
    return _changeStoredRow({
      context,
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
  options: Readonly<{
    context: Readonly<LocalContext>;
    owner: LocalOwner;
    key: string;
    row: LocalRow | undefined;
  }>,
): Promise<void> {
  const { context, owner, key, row } = options;
  if (row) {
    await removeFiles(context, {
      scope: getScopeFromRow(context, { owner, row }),
      fileIds: getFileIdsFromRow({ context, row: row }),
    });
  }
  await context.store.remove(owner, key);
}

/** Deletes one record and its files. */
export function removeRow(
  options: Readonly<{ context: Readonly<LocalContext>; id: unknown }>,
): Promise<void> {
  const { context, id } = options;
  const { owner, files } = context.store;
  const key = makeKeyFromId({ context, id });
  return context.queue.runForKey(key, async () => {
    const row = files
      ? await _readStoredRow({ context, owner, key })
      : undefined;
    await _removeStoredRow({ context, owner, key, row });
  });
}

/**
 * Deletes all records of the model and their files. When one record fails,
 * the others are still deleted, and clearing again finishes the work.
 */
export function clearRows(context: Readonly<LocalContext>): Promise<void> {
  const { owner, files } = context.store;
  return context.queue.runAlone(async () => {
    const records =
      files && context.byteFields.length > 0
        ? await context.store.list(owner, getPrefix(context))
        : [];
    const failures: unknown[] = [];
    await promiseMapSequential(records, async ({ key, value }) => {
      try {
        await _removeStoredRow({ context, owner, key, row: value as LocalRow });
      } catch (error) {
        failures.push(error);
      }
    });
    if (failures.length > 0) {
      throw failures[0];
    }
    await context.store.removeAll(owner, getPrefix(context));
  });
}
