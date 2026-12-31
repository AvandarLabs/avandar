import {
  isNullish,
  isString,
  noop,
  promiseMapSequential,
} from "@avandar/utils";
import type { LocalQueue } from "@sync/src/createLocalQueue.ts";
import type {
  LocalOwner,
  LocalScope,
  LocalStore,
} from "@sync/src/LocalStore.types.ts";

/** A stored row, before the model's parsers see it. */
export type LocalRow = Record<string, unknown>;

/** What the row helpers of one client work with. */
export type LocalContext = {
  modelName: string;
  key: string;
  personColumn: string;
  workspaceColumn: string | undefined;
  byteFields: readonly string[];
  store: LocalStore;
  queue: LocalQueue;
};

/** Returns the start of every key of the model. */
export function getPrefix(context: Readonly<LocalContext>): string {
  return `${context.modelName}/`;
}

/** Returns the key of the record with this ID. */
export function makeKeyFromId(
  options: Readonly<{ context: Readonly<LocalContext>; id: unknown }>,
): string {
  const { context, id } = options;
  return `${getPrefix(context)}${String(id)}`;
}

/** Returns the scope a row belongs to. */
export function getScopeFromRow(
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
export async function loadBytes(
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

/** Returns a stored row with its bytes in place of file IDs. */
export function loadRow(
  context: Readonly<LocalContext>,
  options: Readonly<{ owner: LocalOwner; row: LocalRow }>,
): Promise<LocalRow> {
  const scope = getScopeFromRow(context, options);
  return loadBytes(context, {
    row: options.row,
    readFile: async (fileId) => {
      return context.store.files?.get(scope, fileId);
    },
  });
}

/** Returns the file IDs that a stored row names. */
export function getFileIdsFromRow(
  options: Readonly<{
    context: Readonly<LocalContext>;
    row: Readonly<LocalRow> | undefined;
  }>,
): string[] {
  const { context, row } = options;
  return context.store.files && row
    ? context.byteFields
        .map((field) => {
          return row[field];
        })
        .filter(isString)
    : [];
}

/** Deletes files, and rejects on the first that cannot be deleted. */
export async function removeFiles(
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
export async function removeUnusedFiles(
  context: Readonly<LocalContext>,
  options: Readonly<{ scope: LocalScope; fileIds: readonly string[] }>,
): Promise<void> {
  const { scope, fileIds } = options;
  await promiseMapSequential(fileIds, (fileId) => {
    return removeFiles(context, { scope, fileIds: [fileId] }).catch(noop);
  });
}

/**
 * Saves the bytes in `row` as files and puts their IDs in the row. Leaves no
 * file behind when one of them cannot be saved.
 */
export async function storeBytes(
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
    await removeUnusedFiles(context, { scope, fileIds: [...blobs.keys()] });
    throw error;
  }
  return { row, blobs };
}
