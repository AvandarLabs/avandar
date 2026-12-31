import { getIsOnline } from "@avandar/browser-utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Query, QueryClient } from "@tanstack/react-query";

type ForgetVirtualDatasetRecordsOptions = {
  hasLocalRecords?: boolean;
  datasetIds?: readonly Dataset.Id[];
  workspaceId?: Workspace.Id;
};

type VirtualDatasetQueryFilters = {
  where?: {
    dataset_id?: { eq?: Dataset.Id; in?: readonly Dataset.Id[] };
    workspace_id?: { eq?: Workspace.Id };
    linked_source_dataset_id?: { eq?: Dataset.Id };
  };
};

function _matchesVirtualDatasetQuery(params: {
  query: Query;
  options: Readonly<ForgetVirtualDatasetRecordsOptions>;
}): boolean {
  const { query, options } = params;
  if (options.datasetIds === undefined) {
    return true;
  }
  const targetIds = new Set(options.datasetIds);
  const data = query.state.data;
  const records = Array.isArray(data) ? data : [data];
  if (
    records.some((record: unknown) => {
      return (
        record !== null &&
        typeof record === "object" &&
        "datasetId" in record &&
        targetIds.has(record.datasetId as Dataset.Id)
      );
    })
  ) {
    return true;
  }
  const filters = query.queryKey[2] as VirtualDatasetQueryFilters | undefined;
  const where = filters?.where;
  if (where?.dataset_id?.eq !== undefined) {
    return targetIds.has(where.dataset_id.eq);
  }
  if (Array.isArray(where?.dataset_id?.in)) {
    return where.dataset_id.in.some((id) => {
      return targetIds.has(id);
    });
  }
  if (where?.workspace_id?.eq !== undefined) {
    return (
      options.workspaceId !== undefined &&
      where.workspace_id.eq === options.workspaceId
    );
  }
  if (where?.linked_source_dataset_id?.eq !== undefined) {
    return false;
  }
  return true;
}

async function _waitForRunningReads(params: {
  queryClient: QueryClient;
  runningReads: readonly Query[];
}): Promise<Set<Query>> {
  const { queryClient, runningReads } = params;
  const pausedReads = new Set<Query>();
  await Promise.all(
    runningReads.map((query) => {
      return new Promise<void>((resolve) => {
        const finish = (): void => {
          unsubscribe();
          resolve();
        };
        const unsubscribe = queryClient.getQueryCache().subscribe(() => {
          if (query.state.fetchStatus === "paused") {
            pausedReads.add(query);
            finish();
          }
        });
        void Promise.resolve(query.promise).then(finish, finish);
      });
    }),
  );
  return pausedReads;
}

/**
 * Forgets matching virtual SQL records for dataset and places saves.
 * Active matching reads settle first. Paused reads and unrelated records stay
 * cached. Offline calls retain records unless local records are supplied.
 */
export async function forgetVirtualDatasetRecords(
  queryClient: QueryClient,
  options: Readonly<ForgetVirtualDatasetRecordsOptions> = {},
): Promise<void> {
  if (!options.hasLocalRecords && !getIsOnline()) {
    return;
  }
  const queryKey = [VirtualDatasetClient.getClientName()];
  const runningReads = queryClient.getQueryCache().findAll({
    queryKey,
    fetchStatus: "fetching",
    predicate: (query) => {
      return _matchesVirtualDatasetQuery({ query, options });
    },
  });
  const pausedReads = await _waitForRunningReads({ queryClient, runningReads });
  if (!options.hasLocalRecords && !getIsOnline()) {
    return;
  }
  queryClient.removeQueries({
    queryKey,
    fetchStatus: "idle",
    predicate: (query) => {
      return (
        !pausedReads.has(query) &&
        _matchesVirtualDatasetQuery({ query, options })
      );
    },
  });
}
