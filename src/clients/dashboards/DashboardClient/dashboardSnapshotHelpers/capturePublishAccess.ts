import { prop } from "@avandar/utils";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  captureDatasetEpochs,
  captureWorkspaceEpochs,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PublishAccess } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { PreparePublishSnapshotOptions } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots.types";

/**
 * Notes the access a publish begins under. `publishDashboard` calls it before
 * it reads anything, and names the workspace once it has read the dashboard.
 * The datasets the publish uses are added as soon as they become known, such
 * as the ones behind a charted saved query, and the publish checks all of it
 * again before it uploads more or commits.
 */
export function capturePublishAccess(): (
  workspaceId: Workspace.Id,
) => PublishAccess {
  const isSessionCurrent = LocationReadScope.captureCurrentCheck([]);
  const isWorkspaceCurrent = captureWorkspaceEpochs();
  const isDatasetCurrent = captureDatasetEpochs();
  return (workspaceId) => {
    const usedDatasetIds = new Set<Dataset.Id>();
    return {
      isAccessCurrent: () => {
        return (
          isSessionCurrent() &&
          isWorkspaceCurrent(workspaceId) &&
          [...usedDatasetIds].every(isDatasetCurrent)
        );
      },
      recordDatasetUsed: (datasetId) => {
        usedDatasetIds.add(datasetId);
      },
    };
  };
}

/**
 * Gets the ids of the charted datasets, and of every dataset the maps
 * read, directly or through a saved query.
 */
export function getPublishDatasetIds({
  candidateIds,
  maps,
  derivedDatasets = [],
}: Readonly<
  { candidateIds: readonly Dataset.Id[] } & Pick<
    PreparePublishSnapshotOptions,
    "maps" | "derivedDatasets"
  >
>): Dataset.Id[] {
  const sourceReads = [
    ...maps.flatMap(prop("reads")),
    ...derivedDatasets.flatMap(prop("sourceReads")),
  ];
  return [...candidateIds, ...sourceReads.map(prop("datasetId"))];
}

/**
 * Throws when access to a charted dataset, to one the maps read, or to a
 * source a snapshot query has read is not what it was as the publish began.
 * `uploadPreparedSnapshots` calls it before the first dataset upload, and
 * `publishDashboard` before the map uploads and before the commit.
 */
export function assertPublishAccessCurrent({
  isAccessCurrent,
}: Readonly<Pick<PublishAccess, "isAccessCurrent">>): void {
  if (!isAccessCurrent()) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}
