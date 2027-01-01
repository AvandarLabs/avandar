import { get, update } from "idb-keyval";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";

type PageAccount = { accountId: string; dataPageId: DataPage.Id };

const REVISION_CACHE = "avandar-draft-revisions";
const savedRevisions = new Map<string, number>();

function _key({ accountId, dataPageId }: Readonly<PageAccount>): string {
  return `avandar:data-page-saved-revision:${accountId}:${dataPageId}`;
}

function _cacheAddress(key: string): string {
  // Marker requests are synthetic CacheStorage keys and never go to the
  // network.
  return `https://avandar.invalid/${encodeURIComponent(key)}`;
}

function _markerRevision(marker: Request): number {
  const revision = Number(new URL(marker.url).searchParams.get("revision"));
  return Number.isSafeInteger(revision) && revision > 0 ? revision : 0;
}

async function _recordIndexedRevision({
  key,
  revision,
}: Readonly<{ key: string; revision: number }>): Promise<void> {
  // The IndexedDB transaction compares and writes under one store lock.
  await update<number>(key, (stored) => {
    return Math.max(stored ?? 0, revision);
  });
}

async function _recordCacheRevision({
  key,
  revision,
}: Readonly<{ key: string; revision: number }>): Promise<void> {
  const cache = await caches.open(REVISION_CACHE);
  const address = _cacheAddress(key);
  // Different revisions have different keys. A delayed writer can only
  // remove markers below a revision that is already available to readers.
  await cache.put(`${address}?revision=${revision}`, new Response());
  const markers = await cache.keys(address, { ignoreSearch: true });
  const newest = Math.max(revision, ...markers.map(_markerRevision));
  await Promise.all(
    markers
      .filter((marker) => {
        return _markerRevision(marker) < newest;
      })
      .map((marker) => {
        return cache.delete(marker);
      }),
  );
}

async function _readCacheRevision(key: string): Promise<number> {
  if (typeof caches === "undefined" || !(await caches.has(REVISION_CACHE))) {
    return 0;
  }
  const cache = await caches.open(REVISION_CACHE);
  const markers = await cache.keys(_cacheAddress(key), { ignoreSearch: true });
  return Math.max(0, ...markers.map(_markerRevision));
}

async function _readIndexedRevision(key: string): Promise<number> {
  if (typeof indexedDB === "undefined") {
    return 0;
  }
  return (await get<number>(key)) ?? 0;
}

/**
 * Remembers confirmed web saves so editor reads and the page list can skip
 * older offline responses even if their refresh did not finish.
 */
export const OfflineDraftRevisions = {
  /** Advances the account's minimum readable revision across tabs. */
  record: async (
    options: Readonly<PageAccount & { revision: number }>,
  ): Promise<void> => {
    if (typeof indexedDB === "undefined" && typeof caches === "undefined") {
      return;
    }
    const key = _key(options);
    const { revision } = options;
    savedRevisions.set(key, Math.max(revision, savedRevisions.get(key) ?? 0));
    const writes: Array<Promise<void>> = [];
    if (typeof indexedDB !== "undefined") {
      writes.push(_recordIndexedRevision({ key, revision }));
    }
    if (typeof caches !== "undefined") {
      // A later session can have a working draft cache and an unreadable IDB.
      writes.push(_recordCacheRevision({ key, revision }));
    }
    const results = await Promise.allSettled(writes);
    if (
      results.every((result) => {
        return result.status === "rejected";
      })
    ) {
      Logger.warn("The saved data page revision could not be recorded", {
        errors: results.map((result) => {
          return result.reason;
        }),
      });
    }
  },

  /** Returns zero when the browser has no confirmed save for this draft. */
  get: async (options: Readonly<PageAccount>): Promise<number> => {
    const key = _key(options);
    const [indexed, cached] = await Promise.all([
      _readIndexedRevision(key).catch(() => {
        return 0;
      }),
      _readCacheRevision(key).catch(() => {
        return 0;
      }),
    ]);
    return Math.max(indexed, cached, savedRevisions.get(key) ?? 0);
  },
};
