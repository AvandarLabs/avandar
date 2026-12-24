import { useQuery } from "@avandar/query-hooks";
import {
  assertIsDefined,
  isNullish,
  makeArrayWithLength,
  promiseMap,
  prop,
  propEq,
} from "@avandar/utils";
import { modals } from "@mantine/modals";
import { useEffect, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { difference } from "@/lib/utils/arrays/difference/difference";
import { isEmptyArray, or } from "@/lib/utils/guards/guards";
import { Logger } from "@/utils/Logger";
import { ResyncDatasetsBlock } from "@/views/DataManagerApp/ResyncDatasetsBlock/ResyncDatasetsBlock";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

// Keeps the URL of each confirming read to a few kilobytes
const CONFIRMATION_BATCH_SIZE = 100;

/**
 * Deletes the local copies of the candidates that a new read of the workspace's
 * datasets does not list. Candidates are the ids of datasets that have a local
 * copy but are missing from the dataset list that the app already loaded.
 *
 * Called by `useGarbageDatasetCollection`. Resolves to false if a read or the
 * deletion fails, so that the hook can try again later.
 */
async function _deleteLocalDatasetsMissingFromServer(
  options: Readonly<{
    candidateIds: readonly Dataset.Id[];
    workspaceId: Workspace.Id;
  }>,
): Promise<boolean> {
  const { candidateIds, workspaceId } = options;
  const batches = makeArrayWithLength(
    Math.ceil(candidateIds.length / CONFIRMATION_BATCH_SIZE),
  ).map((batchIndex) => {
    const start = batchIndex * CONFIRMATION_BATCH_SIZE;
    return candidateIds.slice(start, start + CONFIRMATION_BATCH_SIZE);
  });
  try {
    // Naming the ids gives each read a URL unlike the list query's, so the web
    // app's service worker cannot answer it with its cached copy of that list.
    // It can still answer from its cache if it has fetched the same URL before.
    // The desktop app reads its local SQLite mirror, not the server.
    const serverDatasets = await promiseMap(batches, (ids) => {
      return DatasetClient.getAll({
        where: { workspace_id: { eq: workspaceId }, id: { in: ids } },
      });
    });
    const idsToDelete = difference(
      candidateIds,
      serverDatasets.flat().map(prop("id")),
    );
    if (idsToDelete.length > 0) {
      await LocalDatasetClient.bulkDelete({ ids: idsToDelete });
    }
    return true;
  } catch (error) {
    Logger.warn("Could not clean up leftover local datasets", { error });
    return false;
  }
}

/**
 * Cleans up leftover local datasets of the current workspace: local copies of
 * datasets that the workspace no longer lists for the current user.
 *
 * Called by `useSyncLocalDatasets`, so that these copies do not stay in local
 * storage (IndexedDB) after their datasets are gone.
 */
function useGarbageDatasetCollection(): void {
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();

  const [allWorkspaceDatasets] = DatasetClient.useGetAll({
    where: { workspace_id: { eq: workspace.id } },
  });

  const [localDatasets] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: user!.id as User.Id },
      workspaceId: { eq: workspace.id },
    },
    useQueryOptions: {
      enabled: !!user,
    },
  });
  const [isGarbageCollectionDone, setIsGarbageCollectionDone] = useState(false);

  useEffect(
    function garbageCollectStaleLocalDatasets() {
      if (isGarbageCollectionDone || !allWorkspaceDatasets || !localDatasets) {
        return;
      }
      const extraDatasetIds = difference(
        localDatasets.map(prop("datasetId")),
        allWorkspaceDatasets.map(prop("id")),
      );
      if (extraDatasetIds.length > 0) {
        // These ids are only candidates for deletion, because the loaded
        // dataset list can lack a saved dataset. A second read has to confirm
        // that they are missing before their local copies are deleted.
        _deleteLocalDatasetsMissingFromServer({
          candidateIds: extraDatasetIds,
          workspaceId: workspace.id,
        }).then((isCleanedUp) => {
          if (isCleanedUp) {
            setIsGarbageCollectionDone(true);
          }
        });
      }
    },
    [
      allWorkspaceDatasets,
      localDatasets,
      isGarbageCollectionDone,
      workspace.id,
    ],
  );
}

async function _findMissingLocalDatasets(
  options: Readonly<{
    datasets: readonly Dataset.T[];
    workspaceId: Workspace.Id;
    userId: User.Id;
  }>,
): Promise<Dataset.T[]> {
  const { datasets, workspaceId, userId } = options;
  const datasetStatuses = await promiseMap(datasets, async (dataset) => {
    const isInLocalStorage = await LocalDatasetClient.getById({
      id: dataset.id,
    });

    if (isInLocalStorage) {
      return { dataset, isLoaded: true };
    }

    // If not in local storage, fetch it from cloud object storage and store it
    // in IndexedDB.
    try {
      await LocalDatasetClient.fetchCloudDatasetToLocalStorage({
        datasetId: dataset.id,
        workspaceId,
        userId,
      });

      return { dataset, isLoaded: true };
    } catch {
      return { dataset, isLoaded: false };
    }
  });

  return datasetStatuses.filter(propEq("isLoaded", false)).map(prop("dataset"));
}

function _syncMissingDatasetsModal(
  options: Readonly<{
    missingDatasets: readonly Dataset.T[] | undefined;
    modalId: string | undefined;
    setModalId: (nextModalId: string | undefined) => void;
  }>,
): void {
  const { missingDatasets, modalId, setModalId } = options;
  if (or(missingDatasets, isNullish, isEmptyArray)) {
    if (modalId) {
      modals.closeAll();
    }
    setModalId(undefined);
    return;
  }
  if (modalId) {
    modals.updateModal({
      modalId,
      children: <ResyncDatasetsBlock datasets={[...missingDatasets]} />,
    });
    return;
  }
  setModalId(
    modals.open({
      title: "Some datasets are missing data",
      withCloseButton: false,
      closeOnClickOutside: false,
      closeOnEscape: false,
      children: <ResyncDatasetsBlock datasets={[...missingDatasets]} />,
    }),
  );
}

/**
 * Checks that all datasets that require locally-loaded data (i.e. datasets of
 * type `"csv_file"` or `"xlsx_file"`) are available in local storage
 * (IndexedDB).
 *
 * For all missing datasets that require local data, we will display an
 * error modal notifying the user that the data could not be found.
 *
 * In this modal, the user can either re-upload the dataset or delete it.
 *
 * TODO(jpsyx): add syncing google sheets from backend
 */
export function useSyncLocalDatasets(): void {
  useGarbageDatasetCollection();
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const [modalId, setModalId] = useState<string | undefined>(undefined);

  // get all datasets that are available to this user and require locally
  // loaded data (i.e. csv_file or xlsx_file).
  const [datasets] = DatasetClient.useGetAll({
    where: {
      workspace_id: { eq: workspace.id },
      source_type: { in: ["csv_file", "xlsx_file"] },
    },
  });

  // TODO(jpsyx): this should be a DatasetClient query
  const [missingDatasets] = useQuery({
    enabled: !!datasets && !!user,
    usePreviousDataAsPlaceholder: true,
    queryKey: ["missing-datasets", datasets, user, workspace.id],
    queryFn: async () => {
      assertIsDefined(datasets);
      assertIsDefined(user);
      return _findMissingLocalDatasets({
        datasets,
        workspaceId: workspace.id,
        userId: user.id as User.Id,
      });
    },
  });

  useEffect(
    function syncResyncModalForMissingDatasets() {
      // we use queue microtask to ensure that the Mantine ModalsProvider is
      // ready before opening a modal
      queueMicrotask(() => {
        _syncMissingDatasetsModal({ missingDatasets, modalId, setModalId });
      });
    },
    [missingDatasets, modalId],
  );
}
