import { constant, noop, promiseMapSequential } from "@avandar/utils";
import { Logger } from "@/utils/Logger";
import type { LocalRecord, LocalScope, LocalStore } from "@avandar/sync";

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

type CreateCacheOptions = {
  /** The store, open for the person whose records these are. */
  store: LocalStore;
  /** The person and workspace. A late change still names them. */
  scope: LocalScope;
  /** The start of the key of every record to load. */
  prefixes: readonly string[];
  onStatusChange: () => void;
  /** Called when the last pending change or load has finished. */
  onIdle: () => void;
};

/** Stands for the value of a record that the store cannot read now. */
const UNREADABLE = Symbol("unreadable");

/** A change that the store does not have yet. */
type UnsavedValue = {
  /** The changed value. Undefined means deleted. */
  value: unknown;
  /** What the store held when the change was made. */
  storedBefore: unknown;
};

type CacheContext = Readonly<CreateCacheOptions> & {
  /** What the store held when it was last read or written. */
  stored: Map<string, unknown>;
  unsaved: Map<string, UnsavedValue>;
  queue: SerialQueue;
};

type SerialQueue = {
  run: <T>(task: () => Promise<T>) => Promise<T>;
  isIdle: () => boolean;
  /** Resolves when the tasks requested so far have finished. */
  waitForTasks: () => Promise<void>;
};

/**
 * Runs one task at a time. An idle queue starts a task immediately. With
 * `isImmediate` every task does, for storage that finishes before the call
 * returns: closing the page right after a change then never loses it.
 */
function _createSerialQueue(
  options: Readonly<{ isImmediate: boolean; onIdle: () => void }>,
): SerialQueue {
  const { isImmediate, onIdle } = options;
  let pendingCount = 0;
  let tail: Promise<void> = Promise.resolve();
  return {
    run: (task) => {
      const result =
        isImmediate || pendingCount === 0 ? task() : tail.then(task);
      pendingCount += 1;
      tail = Promise.all([tail, result.then(noop, noop)]).then(() => {
        pendingCount -= 1;
        if (pendingCount === 0) {
          onIdle();
        }
      });
      return result;
    },
    isIdle: () => {
      return pendingCount === 0;
    },
    waitForTasks: () => {
      return tail;
    },
  };
}

/** Returns what the store holds, as far as this cache can tell. */
function _readStored(context: CacheContext, key: string): unknown {
  const { store, scope, stored } = context;
  if (!store.readNow) {
    return stored.get(key);
  }
  try {
    return store.readNow(scope, key);
  } catch {
    return UNREADABLE;
  }
}

/**
 * Tells whether a store that is read every time got another value after a
 * change was made. Either the change was stored or another tab made a later
 * one, so the store has the newest value.
 */
function _hasStoreMovedOn(
  context: CacheContext,
  options: Readonly<{ change: UnsavedValue; storedValue: unknown }>,
): boolean {
  const { change, storedValue } = options;
  return (
    context.store.readNow !== undefined &&
    storedValue !== UNREADABLE &&
    change.storedBefore !== UNREADABLE &&
    storedValue !== change.storedBefore
  );
}

function _read(context: CacheContext, key: string): unknown {
  const { unsaved } = context;
  const storedValue = _readStored(context, key);
  const change = unsaved.get(key);
  if (change && !_hasStoreMovedOn(context, { change, storedValue })) {
    return change.value;
  }
  unsaved.delete(key);
  // The status already tells that a storage cannot be read.
  return storedValue === UNREADABLE ? undefined : storedValue;
}

/** Remembers what the store now holds, unless it is read every time. */
function _setStored(
  context: CacheContext,
  options: Readonly<{ key: string; value: unknown }>,
): void {
  const { store, stored } = context;
  const { key, value } = options;
  if (store.readNow) {
    return;
  }
  if (value === undefined) {
    stored.delete(key);
  } else {
    stored.set(key, value);
  }
}

/** Keeps a change readable while `save` stores it, and after it failed. */
async function _saveChange(
  context: CacheContext,
  options: Readonly<{
    key: string;
    value: unknown;
    save: () => Promise<void>;
  }>,
): Promise<boolean> {
  const { unsaved, queue } = context;
  const { key, value, save } = options;
  const change: UnsavedValue = {
    value,
    storedBefore: _readStored(context, key),
  };
  unsaved.set(key, change);
  try {
    await queue.run(save);
  } catch (error) {
    Logger.error(error, {
      devMsg: "Saving a chat or draft on this device failed",
    });
    return false;
  }
  _setStored(context, { key, value });
  if (unsaved.get(key) === change) {
    unsaved.delete(key);
  }
  return true;
}

function _write(
  context: CacheContext,
  options: Readonly<{ key: string; value: object }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key } = options;
  // The value as the store will return it. A reader can then not depend on
  // something that is gone after a restart.
  const value = JSON.parse(JSON.stringify(options.value)) as unknown;
  return _saveChange(context, {
    key,
    value,
    save: () => {
      return store.write(scope, key, value);
    },
  });
}

/**
 * Changes the stored value of a record that has not been loaded. `change`
 * gets the value that an earlier change could not store, if there is one.
 */
async function _changeUnloaded(
  context: CacheContext,
  options: Readonly<{
    key: string;
    change: (unsavedChange: UnsavedValue | undefined) => Promise<void>;
  }>,
): Promise<boolean> {
  const { unsaved, queue } = context;
  const { key, change } = options;
  const earlier = unsaved.get(key);
  const isEarlierUnsaved = () => {
    return earlier !== undefined && unsaved.get(key) === earlier;
  };
  try {
    await queue.run(() => {
      return change(isEarlierUnsaved() ? earlier : undefined);
    });
  } catch (error) {
    Logger.error(error, {
      devMsg: "Changing a chat or draft on this device failed",
    });
    return false;
  }
  if (isEarlierUnsaved()) {
    unsaved.delete(key);
  }
  return true;
}

function _updateUnloaded(
  context: CacheContext,
  options: Readonly<{
    key: string;
    change: (current: unknown) => object | undefined;
  }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key, change } = options;
  return _changeUnloaded(context, {
    key,
    change: (unsavedChange) => {
      return store.update(scope, key, (current) => {
        const value = change(unsavedChange ? unsavedChange.value : current);
        if (value !== undefined) {
          _setStored(context, { key, value });
        }
        return value;
      });
    },
  });
}

function _removeUnloaded(
  context: CacheContext,
  options: Readonly<{
    key: string;
    shouldRemove: (current: unknown) => boolean;
  }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key, shouldRemove } = options;
  return _changeUnloaded(context, {
    key,
    change: async (unsavedChange) => {
      const current = unsavedChange
        ? unsavedChange.value
        : await store.read(scope, key);
      if (shouldRemove(current)) {
        await store.remove(scope, key);
        _setStored(context, { key, value: undefined });
      }
    },
  });
}

async function _loadRecords(context: CacheContext): Promise<void> {
  const { store, scope, prefixes, stored, queue } = context;
  await queue.run(async () => {
    const lists: LocalRecord[][] = await promiseMapSequential(
      prefixes,
      (prefix) => {
        return store.list(scope, prefix);
      },
    );
    stored.clear();
    lists.flat().forEach(({ key, value }) => {
      stored.set(key, value);
    });
  });
}

/** Reads any one record, to find out whether the storage can be read now. */
function _probeReadNow(context: CacheContext): void {
  const { store, scope, prefixes } = context;
  prefixes.slice(0, 1).forEach((prefix) => {
    store.readNow?.(scope, `${prefix}status`);
  });
}

function _getReadNowStatus(context: CacheContext): LocalRecordCacheStatus {
  try {
    _probeReadNow(context);
    return "ready";
  } catch {
    return "failed";
  }
}

type CacheLoader = Pick<LocalRecordCache, "getStatus" | "load">;

function _createLoader(context: CacheContext): CacheLoader {
  const { store, queue, onStatusChange } = context;
  let status: LocalRecordCacheStatus = "loading";
  let loading: Promise<void> | undefined;
  const setStatus = (nextStatus: LocalRecordCacheStatus): void => {
    status = nextStatus;
    onStatusChange();
  };
  // A change made while the records load is stored after them. Until then a
  // read returns the value before it, and the next change would undo it.
  const becomeReady = async (): Promise<void> => {
    if (!store.readNow && !queue.isIdle()) {
      await queue.waitForTasks();
      return becomeReady();
    }
    setStatus("ready");
  };
  const loadOnce = async (): Promise<void> => {
    if (status === "failed") {
      setStatus("loading");
    }
    try {
      if (store.readNow) {
        _probeReadNow(context);
      } else {
        await _loadRecords(context);
      }
      await becomeReady();
    } catch (error) {
      Logger.error(error, {
        devMsg: "Reading the chats and drafts on this device failed",
      });
      setStatus("failed");
      throw error;
    }
  };
  return {
    getStatus: () => {
      return store.readNow ? _getReadNowStatus(context) : status;
    },
    load: async () => {
      // A store with `readNow` can stop answering after it was ready, so ask
      // it again. The screens then learn whether it answers now.
      if (status === "ready" && !store.readNow) {
        return;
      }
      loading ??= loadOnce().finally(() => {
        loading = undefined;
      });
      await loading;
    },
  };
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
  const { store, scope } = options;
  const context: CacheContext = {
    ...options,
    stored: new Map(),
    unsaved: new Map(),
    queue: _createSerialQueue({
      isImmediate: store.readNow !== undefined,
      onIdle: options.onIdle,
    }),
  };
  const { getStatus, load } = _createLoader(context);
  return {
    isImmediate: store.readNow !== undefined,
    getStatus,
    load,
    read: (key) => {
      return _read(context, key);
    },
    write: (key, value) => {
      return _write(context, { key, value });
    },
    update: async (key, change) => {
      if (getStatus() !== "ready") {
        return _updateUnloaded(context, { key, change });
      }
      const value = change(_read(context, key));
      return value === undefined ? true : _write(context, { key, value });
    },
    remove: async (key, shouldRemove) => {
      if (getStatus() !== "ready") {
        return _removeUnloaded(context, {
          key,
          shouldRemove: shouldRemove ?? constant(true),
        });
      }
      if (shouldRemove && !shouldRemove(_read(context, key))) {
        return true;
      }
      return _saveChange(context, {
        key,
        value: undefined,
        save: () => {
          return store.remove(scope, key);
        },
      });
    },
    isIdle: context.queue.isIdle,
  };
}
