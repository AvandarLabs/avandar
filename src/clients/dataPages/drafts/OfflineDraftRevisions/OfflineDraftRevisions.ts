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
  // Marker requests are synthetic CacheStorage keys and never go to the network.
  return `https://avandar.invalid/${encodeURIComponent(key)}`;
}

function _markerRevision(marker: Request): number {
  const revision = Number(new URL(marker.url).searchParams.get("revision"));
  return Number.isSafeInteger(revision) && revision > 0 ? revision : 0;
}

async function _recordCacheRevision(
  key: string,
  revision: number,
): Promise<void> {
  const cache = await caches.open(REVISION_CACHE);
  const address = _cacheAddress(key);
  // Different revisions have different keys. A delayed writer can only
  // remove markers below a revision that is already available to readers.
  await cache.put(`${address}?revision=${revision}`, new Response());
  const markers = await cache.keys(address, { ignoreSearch: true });
  const newest = Math.max(revision, ...markers.map(_markerRevision));
  await Promise.all(
    markers
      .filter((marker) => _markerRevision(marker) < newest)
      .map((marker) => cache.delete(marker)),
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
    try {
      if (typeof indexedDB !== "undefined") {
        // The IndexedDB transaction compares and writes under one store lock.
        await update<number>(key, (stored) => {
          return Math.max(stored ?? 0, revision);
        });
        return;
      }
    } catch (error) {
      if (typeof caches === "undefined") {
        Logger.warn("The saved data page revision could not be recorded", {
          error,
        });
        return;
      }
    }
    try {
      await _recordCacheRevision(key, revision);
    } catch (error) {
      Logger.warn("The saved data page revision could not be recorded", {
        error,
      });
    }
  },

  /** Returns zero when the browser has no confirmed save for this draft. */
  get: async (options: Readonly<PageAccount>): Promise<number> => {
    const key = _key(options);
    const [indexed, cached] = await Promise.all([
      _readIndexedRevision(key).catch(() => 0),
      _readCacheRevision(key).catch(() => 0),
    ]);
    return Math.max(indexed, cached, savedRevisions.get(key) ?? 0);
  },
};
