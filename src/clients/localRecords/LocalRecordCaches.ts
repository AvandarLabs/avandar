import { noop } from "@avandar/utils";
import { CHAT_RECORD_KINDS } from "@/clients/localRecords/browserStorageNameHelpers";
import {
  BROWSER_PROJECT,
  createBrowserStorageLocalStore,
} from "@/clients/localRecords/createBrowserStorageLocalStore/createBrowserStorageLocalStore";
import { createLocalRecordCache } from "@/clients/localRecords/createLocalRecordCache";
import type { ChatRecordKind } from "@/clients/localRecords/browserStorageNameHelpers";
import type {
  LocalRecordCache,
  LocalRecordCacheStatus,
} from "@/clients/localRecords/createLocalRecordCache";

/**
 * Whose chats and drafts to read or change. Both IDs are empty while nobody
 * is signed in or no workspace is open. The project is the one that this
 * browser serves, unless another is given.
 */
export type LocalRecordOwner = {
  workspaceId: string;
  userId: string;
  project?: string;
};

/** One chat or draft record of a person in a workspace. */
export type LocalRecordAddress = {
  owner: Readonly<LocalRecordOwner>;
  kind: ChatRecordKind;
  rowId: string;
};

type OpenCache = {
  cache: LocalRecordCache;
  /** How many screens show these records. */
  openerCount: number;
};

const CACHES = new Map<string, OpenCache>();
const STATUS_LISTENERS = new Set<() => void>();

function _makeCacheKeyFromOwner(owner: Readonly<LocalRecordOwner>): string {
  const { project = BROWSER_PROJECT, workspaceId, userId } = owner;
  return JSON.stringify([project, workspaceId, userId]);
}

function _makeKeyFromAddress(address: Readonly<LocalRecordAddress>): string {
  return `${address.kind}/${address.rowId}`;
}

/** Forgets the records of an owner whom no screen shows. */
function _forgetIfUnused(cacheKey: string): void {
  const openCache = CACHES.get(cacheKey);
  if (openCache?.openerCount === 0 && openCache.cache.isIdle()) {
    CACHES.delete(cacheKey);
  }
}

function _getOpenCache(owner: Readonly<LocalRecordOwner>): OpenCache {
  const cacheKey = _makeCacheKeyFromOwner(owner);
  const existing = CACHES.get(cacheKey);
  if (existing) {
    return existing;
  }
  const { project = BROWSER_PROJECT, workspaceId, userId } = owner;
  const openCache: OpenCache = {
    openerCount: 0,
    cache: createLocalRecordCache({
      // Open for this person for as long as the cache exists, so a change
      // that finishes after somebody else signed in still belongs to them.
      store: createBrowserStorageLocalStore(userId),
      scope: { project, person: userId, workspace: workspaceId },
      prefixes: CHAT_RECORD_KINDS.map((kind) => {
        return `${kind}/`;
      }),
      onStatusChange: () => {
        STATUS_LISTENERS.forEach((listener) => {
          listener();
        });
      },
      onIdle: () => {
        _forgetIfUnused(cacheKey);
      },
    }),
  };
  CACHES.set(cacheKey, openCache);
  return openCache;
}

/**
 * Returns an owner's cache without keeping one that nobody opened. A cache
 * that answers at once is kept, because it returns the same object for the
 * same record and holds no records of its own.
 */
function _getCacheToRead(owner: Readonly<LocalRecordOwner>): LocalRecordCache {
  const { cache } = _getOpenCache(owner);
  if (!cache.isImmediate) {
    _forgetIfUnused(_makeCacheKeyFromOwner(owner));
  }
  return cache;
}

/**
 * The chats and unsent drafts on this device, with one cache per person and
 * workspace. Used by the stores of threads, sessions, trays, dashboard cards
 * and case drafts.
 *
 * Open an owner before showing any of their records. A change is saved for
 * the owner it names, whoever is signed in by the time it is stored.
 */
export const LocalRecordCaches = {
  /**
   * Starts loading an owner's records and keeps them until the returned
   * function is called. A load that finishes after that is dropped.
   */
  open: (owner: Readonly<LocalRecordOwner>): (() => void) => {
    const openCache = _getOpenCache(owner);
    openCache.openerCount += 1;
    openCache.cache.load().catch(noop);
    let isOpen = true;
    return () => {
      if (isOpen) {
        isOpen = false;
        openCache.openerCount -= 1;
        _forgetIfUnused(_makeCacheKeyFromOwner(owner));
      }
    };
  },

  /** Loads an open owner's records. Rejects when they cannot be read. */
  load: (owner: Readonly<LocalRecordOwner>): Promise<void> => {
    return _getOpenCache(owner).cache.load();
  },

  /** Tells whether an owner's records can be read. */
  getStatus: (owner: Readonly<LocalRecordOwner>): LocalRecordCacheStatus => {
    return _getCacheToRead(owner).getStatus();
  },

  /** Calls the listener when a status can have changed. */
  subscribeToStatus: (listener: () => void): (() => void) => {
    STATUS_LISTENERS.add(listener);
    return () => {
      STATUS_LISTENERS.delete(listener);
    };
  },

  /** Returns a record's value, or undefined when there is none. */
  read: (address: Readonly<LocalRecordAddress>): unknown => {
    return _getCacheToRead(address.owner).read(_makeKeyFromAddress(address));
  },

  /** Adds or replaces a record. Resolves to whether it was stored. */
  write: (
    address: Readonly<LocalRecordAddress>,
    value: Readonly<object>,
  ): Promise<boolean> => {
    return _getOpenCache(address.owner).cache.write(
      _makeKeyFromAddress(address),
      value,
    );
  },

  /** Changes a record, also when its owner's records are not loaded. */
  update: (
    address: Readonly<LocalRecordAddress>,
    change: (current: unknown) => object | undefined,
  ): Promise<boolean> => {
    return _getOpenCache(address.owner).cache.update(
      _makeKeyFromAddress(address),
      change,
    );
  },

  /** Deletes a record, or only if `shouldRemove` accepts its value. */
  remove: (
    address: Readonly<LocalRecordAddress>,
    shouldRemove?: (current: unknown) => boolean,
  ): Promise<boolean> => {
    return _getOpenCache(address.owner).cache.remove(
      _makeKeyFromAddress(address),
      shouldRemove,
    );
  },
};
