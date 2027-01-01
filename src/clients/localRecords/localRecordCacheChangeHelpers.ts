import { Logger } from "@/utils/Logger";
import type { SerialQueue } from "@/clients/localRecords/createSerialQueue";
import type { LocalScope, LocalStore } from "@avandar/sync";

/** What a cache is created with. */
export type CreateCacheOptions = {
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

/** What the functions of one cache work with. */
export type CacheContext = CreateCacheOptions & {
  /** What the store held when it was last read or written. */
  stored: Map<string, unknown>;
  unsaved: Map<string, UnsavedValue>;
  queue: SerialQueue;
};

/** Returns what the store holds, as far as this cache can tell. */
function _readStored(
  options: Readonly<{ context: CacheContext; key: string }>,
): unknown {
  const { context, key } = options;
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
  options: Readonly<{
    context: CacheContext;
    change: UnsavedValue;
    storedValue: unknown;
  }>,
): boolean {
  const { context, change, storedValue } = options;
  return (
    context.store.readNow !== undefined &&
    storedValue !== UNREADABLE &&
    change.storedBefore !== UNREADABLE &&
    storedValue !== change.storedBefore
  );
}

/** Returns the value under a key, with a change that is not stored yet. */
export function readRecord(
  options: Readonly<{ context: CacheContext; key: string }>,
): unknown {
  const { context, key } = options;
  const { unsaved } = context;
  const storedValue = _readStored({ context, key });
  const change = unsaved.get(key);
  if (change && !_hasStoreMovedOn({ context, change, storedValue })) {
    return change.value;
  }
  unsaved.delete(key);
  // The status already tells that a storage cannot be read.
  return storedValue === UNREADABLE ? undefined : storedValue;
}

/** Remembers what the store now holds, unless it is read every time. */
function _setStored(
  options: Readonly<{ context: CacheContext; key: string; value: unknown }>,
): void {
  const { context } = options;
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
export async function saveChange(
  context: Readonly<CacheContext>,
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
    storedBefore: _readStored({ context, key }),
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
  _setStored({ context, key, value });
  if (unsaved.get(key) === change) {
    unsaved.delete(key);
  }
  return true;
}

/** Stores a value and keeps it readable meanwhile. */
export function writeRecord(
  context: Readonly<CacheContext>,
  options: Readonly<{ key: string; value: object }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key } = options;
  // The value as the store will return it. A reader can then not depend on
  // something that is gone after a restart.
  const value = JSON.parse(JSON.stringify(options.value)) as unknown;
  return saveChange(context, {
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
  options: Readonly<{
    context: CacheContext;
    key: string;
    change: (unsavedChange: UnsavedValue | undefined) => Promise<void>;
  }>,
): Promise<boolean> {
  const { context, key, change } = options;
  const { unsaved, queue } = context;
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

/** Changes a record that has not been loaded. */
export function updateUnloaded(
  context: Readonly<CacheContext>,
  options: Readonly<{
    key: string;
    change: (current: unknown) => object | undefined;
  }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key, change } = options;
  return _changeUnloaded({
    context,
    key,
    change: (unsavedChange) => {
      return store.update(scope, key, (current) => {
        const value = change(unsavedChange ? unsavedChange.value : current);
        if (value !== undefined) {
          _setStored({ context, key, value });
        }
        return value;
      });
    },
  });
}

/** Deletes a record that has not been loaded. */
export function removeUnloaded(
  context: Readonly<CacheContext>,
  options: Readonly<{
    key: string;
    shouldRemove: (current: unknown) => boolean;
  }>,
): Promise<boolean> {
  const { store, scope } = context;
  const { key, shouldRemove } = options;
  return _changeUnloaded({
    context,
    key,
    change: async (unsavedChange) => {
      const current = unsavedChange
        ? unsavedChange.value
        : await store.read(scope, key);
      if (shouldRemove(current)) {
        await store.remove(scope, key);
        _setStored({ context, key, value: undefined });
      }
    },
  });
}
