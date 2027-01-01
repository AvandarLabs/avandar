import { constant } from "@avandar/utils";
import { createCacheLoader } from "@/clients/localRecords/createCacheLoader";
import { createSerialQueue } from "@/clients/localRecords/createSerialQueue";
import {
  readRecord,
  removeUnloaded,
  saveChange,
  updateUnloaded,
  writeRecord,
} from "@/clients/localRecords/localRecordCacheChangeHelpers";
import type {
  CacheContext,
  CreateCacheOptions,
} from "@/clients/localRecords/localRecordCacheChangeHelpers";

/**
 * Whether the records can be read. While it is `loading` or `failed`, an
 * absent record is not known to be absent, so do not show it as empty.
 */
export type LocalRecordCacheStatus = "loading" | "ready" | "failed";

/**
 * One person's records of one workspace, for code that reads while it
 * renders. Reads answer at once, and changes reach the store in the order in
 * which they were made.
 *
 * The promise of a change tells whether it was stored. It never rejects: a
 * failure is logged, and the cache keeps the unsaved value.
 */
export type LocalRecordCache = {
  /** Whether the store answers at once, so that nothing has to be loaded. */
  isImmediate: boolean;
  getStatus: () => LocalRecordCacheStatus;
  /**
   * Makes the records readable. Rejects when the store cannot be read, and
   * can then be called again.
   */
  load: () => Promise<void>;
  /** Returns the value under a key, the same object until it changes. */
  read: (key: string) => unknown;
  /** Adds or replaces the value under a key. */
  write: (key: string, value: object) => Promise<boolean>;
  /**
   * Replaces a value with what `change` returns for the current one. Returns
   * undefined from `change` to leave the record alone. It works before the
   * records are loaded, and then changes the stored value.
   */
  update: (
    key: string,
    change: (current: unknown) => object | undefined,
  ) => Promise<boolean>;
  /** Deletes a record, or only if `shouldRemove` accepts its value. */
  remove: (
    key: string,
    shouldRemove?: (current: unknown) => boolean,
  ) => Promise<boolean>;
  /** Tells whether every change has been stored or has failed. */
  isIdle: () => boolean;
};

function _remove(
  options: Readonly<{
    context: CacheContext;
    status: LocalRecordCacheStatus;
    key: string;
    shouldRemove: ((current: unknown) => boolean) | undefined;
  }>,
): Promise<boolean> {
  const { context, status, key, shouldRemove } = options;
  const { store, scope } = context;
  if (status !== "ready") {
    return removeUnloaded(context, {
      key,
      shouldRemove: shouldRemove ?? constant(true),
    });
  }
  if (shouldRemove && !shouldRemove(readRecord({ context, key }))) {
    return Promise.resolve(true);
  }
  return saveChange(context, {
    key,
    value: undefined,
    save: () => {
      return store.remove(scope, key);
    },
  });
}

/**
 * Creates the cache that chats and drafts read while they render. The store
 * can take time to answer, so call `load` and wait for it before showing any
 * of its records.
 *
 * A store with `readNow` is read every time instead, so a change made in
 * another tab is visible. Only unsaved values are then kept here.
 */
export function createLocalRecordCache(
  options: Readonly<CreateCacheOptions>,
): LocalRecordCache {
  const { store } = options;
  const context: CacheContext = {
    ...options,
    stored: new Map(),
    unsaved: new Map(),
    queue: createSerialQueue({
      isImmediate: store.readNow !== undefined,
      onIdle: options.onIdle,
    }),
  };
  const { getStatus, load } = createCacheLoader(context);
  return {
    isImmediate: store.readNow !== undefined,
    getStatus,
    load,
    read: (key) => {
      return readRecord({ context, key });
    },
    write: (key, value) => {
      return writeRecord(context, { key, value });
    },
    update: async (key, change) => {
      if (getStatus() !== "ready") {
        return updateUnloaded(context, { key, change });
      }
      const value = change(readRecord({ context, key }));
      return value === undefined ? true : writeRecord(context, { key, value });
    },
    remove: async (key, shouldRemove) => {
      return _remove({ context, status: getStatus(), key, shouldRemove });
    },
    isIdle: context.queue.isIdle,
  };
}
