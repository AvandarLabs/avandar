import { get, update } from "idb-keyval";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";

type PageAccount = { accountId: string; dataPageId: DataPage.Id };

const savedRevisions = new Map<string, number>();

function _key({ accountId, dataPageId }: Readonly<PageAccount>): string {
  return `avandar:data-page-saved-revision:${accountId}:${dataPageId}`;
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
    if (typeof indexedDB === "undefined") {
      return;
    }
    try {
      // The IndexedDB transaction compares and writes under one store lock.
      await update<number>(key, (stored) => {
        return Math.max(stored ?? 0, revision);
      });
    } catch (error) {
      // Keep this tab's revision available if it cannot persist the marker.
      Logger.warn("The saved data page revision could not be recorded", {
        error,
      });
    }
  },

  /** Returns zero when the browser has no confirmed save for this draft. */
  get: async (options: Readonly<PageAccount>): Promise<number> => {
    const key = _key(options);
    try {
      const stored =
        typeof indexedDB === "undefined" ? undefined : await get<number>(key);
      return Math.max(stored ?? 0, savedRevisions.get(key) ?? 0);
    } catch {
      return savedRevisions.get(key) ?? 0;
    }
  },
};
