import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

type Catalog = { datasets: Dataset.T[]; columns: DatasetColumn.T[] };

let nextReadId = 0;

function _getAccountCatalogPrefix(accountId: string) {
  return [
    ...DatasetColumnClient.QueryKeys.getAll(),
    "offline-page-columns",
    accountId,
  ] as const;
}

/**
 * Runs a catalog operation only while its authenticated account stays
 * current.
 */
export async function withOfflineColumnAccount<T>(
  run: (accountId: string) => Promise<T>,
  publish?: (accountId: string, result: T) => void,
): Promise<T> {
  let changed = false;
  let observed: string | undefined;
  let initialized = false;
  const subscription = AuthClient.onAuthStateChange((_event, session) => {
    const nextAccountId = session?.user.id;
    if (initialized && nextAccountId !== observed) {
      changed = true;
    }
    observed = nextAccountId;
    initialized = true;
  });
  try {
    const accountId = (await AuthClient.getCurrentSession())?.user.id;
    if (!accountId && !changed && (!initialized || observed === undefined)) {
      throw new Error("No authenticated account");
    }
    if (!accountId || changed || (initialized && observed !== accountId)) {
      throw new Error("The account changed while reading local columns");
    }
    observed = accountId;
    initialized = true;
    const result = await run(accountId);
    const currentId = (await AuthClient.getCurrentSession())?.user.id;
    if (changed || currentId !== accountId) {
      throw new Error("The account changed while reading local columns");
    }
    publish?.(accountId, result);
    return result;
  } finally {
    subscription.unsubscribe();
  }
}

/** Stores workspace columns for offline page fields and query projections. */
export async function cacheOfflineColumns(
  workspaceId: Workspace.Id,
  read: () => Promise<Catalog>,
): Promise<Catalog> {
  let readKey: readonly unknown[] | undefined;
  try {
    return await withOfflineColumnAccount(
      (accountId) => {
        readKey = [
          ..._getAccountCatalogPrefix(accountId),
          workspaceId,
          "pending-read",
          nextReadId++,
        ];
        // Each read starts with an uninvalidated entry, even if the snapshot
        // is absent or a previous invalidation already marked it stale.
        // The entry stays inactive and is removed when the read settles.
        AvaQueryClient.getQueryCache().build(AvaQueryClient, {
          queryKey: readKey,
        });
        return read();
      },
      (accountId, catalog) => {
        if (
          readKey &&
          AvaQueryClient.getQueryState(readKey)?.isInvalidated === false
        ) {
          AvaQueryClient.setQueryData(
            [..._getAccountCatalogPrefix(accountId), workspaceId],
            catalog,
          );
        }
      },
    );
  } finally {
    if (readKey) {
      AvaQueryClient.removeQueries({ queryKey: readKey, exact: true });
    }
  }
}

/** Reads an account's workspace columns without a network request. */
export async function getOfflineWorkspaceColumns(
  workspaceId: Workspace.Id,
): Promise<Catalog> {
  return withOfflineColumnAccount(async (accountId) => {
    const state = AvaQueryClient.getQueryState<Catalog>([
      ..._getAccountCatalogPrefix(accountId),
      workspaceId,
    ]);
    if (!state?.data || state.isInvalidated) {
      throw new Error("Columns are not available on this computer");
    }
    return state.data;
  });
}

/**
 * Finds account-bound columns for query datasets whose workspace catalog is
 * cached.
 */
export async function getOfflineDatasetColumns(
  datasetIds: readonly Dataset.Id[],
): Promise<DatasetColumn.T[] | undefined> {
  try {
    return await withOfflineColumnAccount(async (accountId) => {
      const catalogs = AvaQueryClient.getQueriesData<Catalog>({
        queryKey: _getAccountCatalogPrefix(accountId),
      }).flatMap(([key, value]) => {
        return value &&
          AvaQueryClient.getQueryState(key)?.isInvalidated === false
          ? [value]
          : [];
      });
      const catalog = catalogs.find((entry) => {
        return datasetIds.every((id) => {
          return entry.datasets.some((dataset) => {
            return dataset.id === id;
          });
        });
      });
      return catalog?.columns.filter((column) => {
        return datasetIds.includes(column.datasetId);
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "No authenticated account"
    ) {
      return undefined;
    }
    throw error;
  }
}
