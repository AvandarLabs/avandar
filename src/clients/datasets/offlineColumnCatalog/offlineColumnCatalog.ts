import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

type Catalog = { datasets: Dataset.T[]; columns: DatasetColumn.T[] };
const PREFIX = "offline-page-columns";

/** Runs a catalog operation only while its authenticated account stays current. */
export async function withOfflineColumnAccount<T>(run: (accountId: string) => Promise<T>, publish?: (accountId: string, result: T) => void): Promise<T> {
  let changed = false;
  let observed: string | undefined;
  let initialized = false;
  const subscription = AuthClient.onAuthStateChange((_event, session) => {
    const next = session?.user.id;
    if (initialized && next !== observed) { changed = true; }
    observed = next;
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
export async function cacheOfflineColumns(workspaceId: Workspace.Id, read: () => Promise<Catalog>): Promise<Catalog> {
  return withOfflineColumnAccount(() => read(), (accountId, catalog) => {
    AvaQueryClient.setQueryData([PREFIX, accountId, workspaceId], catalog);
  });
}

/** Reads an account's workspace columns without a network request. */
export async function getOfflineWorkspaceColumns(workspaceId: Workspace.Id): Promise<Catalog> {
  return withOfflineColumnAccount(async (accountId) => {
    const catalog = AvaQueryClient.getQueryData<Catalog>([PREFIX, accountId, workspaceId]);
    if (!catalog) { throw new Error("Columns are not available on this computer"); }
    return catalog;
  });
}

/** Finds account-bound columns for query datasets whose workspace catalog is cached. */
export async function getOfflineDatasetColumns(datasetIds: readonly Dataset.Id[]): Promise<DatasetColumn.T[] | undefined> {
  try {
    return await withOfflineColumnAccount(async (accountId) => {
      const catalogs = AvaQueryClient.getQueriesData<Catalog>({ queryKey: [PREFIX, accountId] }).flatMap(([, value]) => value ? [value] : []);
      const catalog = catalogs.find((entry) => datasetIds.every((id) => entry.datasets.some((dataset) => dataset.id === id)));
      return catalog?.columns.filter((column) => datasetIds.includes(column.datasetId));
    });
  } catch (error) {
    if (error instanceof Error && error.message === "No authenticated account") { return undefined; }
    throw error;
  }
}
