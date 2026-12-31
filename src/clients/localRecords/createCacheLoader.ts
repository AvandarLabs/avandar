import { promiseMapSequential } from "@avandar/utils";
import { Logger } from "@/utils/Logger";
import type {
  LocalRecordCache,
  LocalRecordCacheStatus,
} from "@/clients/localRecords/createLocalRecordCache";
import type { CacheContext } from "@/clients/localRecords/localRecordCacheChangeHelpers";
import type { LocalRecord } from "@avandar/sync";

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

/**
 * Waits for the changes made while the records load, which are stored after
 * them. Until then a read returns the value before a change, and the next
 * change would undo it.
 */
async function _waitUntilIdle(context: CacheContext): Promise<void> {
  const { store, queue } = context;
  if (!store.readNow && !queue.isIdle()) {
    await queue.waitForTasks();
    return _waitUntilIdle(context);
  }
}

/** The loading half of a cache. */
export type CacheLoader = Pick<LocalRecordCache, "getStatus" | "load">;

/** Creates the part of a cache that loads its records and tells their state. */
export function createCacheLoader(
  context: Readonly<CacheContext>,
): CacheLoader {
  const { store, onStatusChange } = context;
  let status: LocalRecordCacheStatus = "loading";
  let loading: Promise<void> | undefined;
  const setStatus = (nextStatus: LocalRecordCacheStatus): void => {
    status = nextStatus;
    onStatusChange();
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
      await _waitUntilIdle(context);
      setStatus("ready");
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
