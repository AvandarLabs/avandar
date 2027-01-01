import { getIsOnline } from "@avandar/browser-utils";
import { useQuery } from "@avandar/query-hooks";
import {
  assertIsDefined,
  isNullish,
  promiseMap,
  prop,
  propEq,
} from "@avandar/utils";
import { modals } from "@mantine/modals";
import { useEffect, useState } from "react";
import { uuid } from "$/lib/uuid";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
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

/** Whose local datasets to check. */
type LocalDatasetScope = { workspaceId: Workspace.Id; userId: User.Id };

async function _isSignedInAs(userId: User.Id): Promise<boolean> {
  return (await AuthClient.getCurrentSession())?.user.id === userId;
}

/**
 * Lists the workspace's dataset IDs as the server knows them now, or returns
 * undefined when only an older or incomplete list could be had.
 */
async function _fetchServerDatasetIds(
  options: Readonly<LocalDatasetScope>,
): Promise<Dataset.Id[] | undefined> {
  const { workspaceId, userId } = options;
  // The desktop app answers from its own copy, which can be behind the server.
  if (!getIsOnline() || (await waitForPlatform()) === "desktop") {
    return undefined;
  }
  // Without a session the server answers with an empty list, not an error.
  if (!(await _isSignedInAs(userId))) {
    return undefined;
  }
  const datasets = await DatasetClient.getAll({
    where: {
      // On a slow connection the service worker repeats an old answer to the
      // same address. The second ID names no workspace and makes the address
      // new each time, so only the server can answer it.
      workspace_id: { in: [workspaceId, uuid() as Workspace.Id] },
    },
  });
  return (await _isSignedInAs(userId)) ? datasets.map(prop("id")) : undefined;
}

/**
 * Deletes the person's local datasets that the server no longer lists for
 * them. The server lists only what a person may open, so a dataset goes when
 * it was deleted and also when the person lost access to it.
 *
 * A local dataset can be the only copy of its file, so this never relies on a
 * cached list, which can be older than the dataset.
 */
async function _deleteStaleLocalDatasets(
  options: Readonly<LocalDatasetScope>,
): Promise<void> {
  const { workspaceId, userId } = options;
  // Read before the server is asked, so that a dataset saved in the meantime
  // is not taken for a deleted one.
  const localDatasets = await LocalDatasetClient.getAll({
    where: { userId: { eq: userId }, workspaceId: { eq: workspaceId } },
  });
  if (localDatasets.length === 0) {
    return;
  }
  const serverDatasetIds = await _fetchServerDatasetIds(options);
  if (!serverDatasetIds) {
    return;
  }
  const staleDatasetIds = difference(
    localDatasets.map(prop("datasetId")),
    serverDatasetIds,
  );
  if (staleDatasetIds.length > 0) {
    await LocalDatasetClient.bulkDelete({ ids: staleDatasetIds });
  }
}

/**
 * Removes local datasets that were deleted elsewhere or that the person may no
 * longer open, once each time a workspace is opened.
 */
function useGarbageDatasetCollection(): void {
  const { id: workspaceId } = useCurrentWorkspace();
  const userId = useCurrentUser()?.id as User.Id | undefined;

  useEffect(
    function garbageCollectStaleLocalDatasets() {
      if (userId) {
        // After a failure the rows stay until the workspace is opened again.
        // The error can name a dataset, and somebody else can be signed in by
        // now, so only its kind is logged.
        _deleteStaleLocalDatasets({ workspaceId, userId }).catch(
          (error: unknown) => {
            Logger.error(
              "Removing local datasets that the server no longer lists failed",
              { reason: error instanceof Error ? error.name : "unknown" },
            );
          },
        );
      }
    },
    [workspaceId, userId],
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
