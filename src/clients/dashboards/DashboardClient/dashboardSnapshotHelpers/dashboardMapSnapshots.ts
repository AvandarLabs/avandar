import { assertIsDefined, propEq } from "@avandar/utils";
import { createPublishQueryAssertion } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/publishQueryAssertionHelpers";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import { PublicMapSnapshotStorageClient } from "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { LocationSourcesReadListener } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

/** What a publish compiles its maps from. */
export type PrepareMapSnapshotsOptions = {
  dashboard: Dashboard.T;
  visibility: PublishedVisibility;
  inputsByMapId?: ReadonlyMap<AvaMap.Id, LoadedMapQueryInputs>;
  publishSettings?: PublishSettings.T;
  onLocationSourcesRead?: LocationSourcesReadListener;
};

/**
 * Compiles every map a dashboard shows, but only for a public publish. A
 * workspace dashboard renders its maps live for viewers who can open them.
 * Any map that cannot be compiled rejects the whole call, so a dashboard is
 * never published with some of its maps missing. So does a map whose
 * locations cannot all be read.
 *
 * `onLocationSourcesRead` collects the checks to repeat before the snapshots
 * are uploaded. A caller that uploads nothing, such as the preview shown
 * before a publish, can leave it out.
 */
export async function prepareMapSnapshots(
  options: Readonly<PrepareMapSnapshotsOptions>,
): Promise<MapSnapshot[]> {
  if (options.visibility !== "public") {
    return [];
  }
  const { publishSettings } = options;
  const snapshots: MapSnapshot[] = [];
  for (const mapId of DashboardMapBlocks.getMapIds(options.dashboard.config)) {
    const loadedMap = options.inputsByMapId?.get(mapId);
    if (options.inputsByMapId) {
      assertIsDefined(loadedMap, { name: `validated inputs for map ${mapId}` });
    }
    // Maps compile one at a time so DuckDB holds one map's layers at once.
    // react-doctor-disable-next-line
    snapshots.push(
      await createMapSnapshotFromMapId({
        mapId,
        workspaceId: options.dashboard.workspaceId,
        requireCompleteLocationSources: true,
        onLocationSourcesRead: options.onLocationSourcesRead,
        ...(loadedMap ? { loadedMap } : {}),
        ...(loadedMap && publishSettings
          ? {
              assertQueryRelations: createPublishQueryAssertion({
                settings: publishSettings,
                workspaceId: loadedMap.avaMap.workspaceId,
                datasets: loadedMap.inputs.datasets,
                datasetColumns: loadedMap.inputs.datasetColumns,
                map: {
                  mapId: loadedMap.avaMap.id,
                  name: loadedMap.avaMap.name,
                },
              }),
            }
          : {}),
      }),
    );
  }
  return snapshots;
}

/**
 * Writes compiled map snapshots into a staged snapshot generation. Every
 * upload settles before the first failure is rethrown, so the publish never
 * cleans up a generation while a map is still being written into it.
 */
export async function uploadMapSnapshots(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dashboardId: Dashboard.Id;
    snapshotRevision: string;
    mapSnapshots: readonly MapSnapshot[];
  }>,
): Promise<void> {
  const uploadResults = await Promise.allSettled(
    options.mapSnapshots.map((snapshot) => {
      return PublicMapSnapshotStorageClient.uploadMapSnapshot({
        bucket: options.bucket,
        dashboardId: options.dashboardId,
        snapshotRevision: options.snapshotRevision,
        snapshot,
      });
    }),
  );
  const failedUpload = uploadResults.find(propEq("status", "rejected"));
  if (failedUpload?.status === "rejected") {
    throw failedUpload.reason;
  }
}
