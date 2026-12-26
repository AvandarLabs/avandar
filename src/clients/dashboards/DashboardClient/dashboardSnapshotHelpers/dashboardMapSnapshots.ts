import { assertIsDefined, propEq } from "@avandar/utils";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { PublicMapSnapshotStorageClient } from "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

function _assertPublishConceptRelations(
  options: Readonly<{
    loadedMap: LoadedMapQueryInputs;
    settings: PublishSettings.T;
    plans: readonly ConceptRelationPlan[];
  }>,
): void {
  const { avaMap, inputs } = options.loadedMap;
  const datasetIds = new Set(
    options.plans.flatMap((plan) => {
      return plan.contributingDatasetIds;
    }),
  );
  const reads = [...datasetIds].map((datasetId) => {
    const dataset = inputs.datasets.find(propEq("id", datasetId));
    if (!dataset || dataset.workspaceId !== avaMap.workspaceId) {
      throw new MapPublishInputError({
        mapId: avaMap.id,
        mapName: avaMap.name,
      });
    }
    return {
      datasetId,
      datasetName: dataset.name,
      columnNames: "unknown" as const,
    };
  });
  const { blockers } = planPublishDatasets({
    settings: options.settings,
    datasets: [],
    charts: [],
    pageFilterColumns: [],
    maps: [{ mapId: avaMap.id, name: avaMap.name, reads }],
  });
  if (blockers.length > 0) {
    throw new PublishBlockedError(blockers);
  }
}

/**
 * Compiles every map a dashboard shows, but only for a public publish. A
 * workspace dashboard renders its maps live for viewers who can open them.
 * Any map that cannot be compiled rejects the whole call, so a dashboard is
 * never published with some of its maps missing.
 */
export async function prepareMapSnapshots(
  options: Readonly<{
    dashboard: Dashboard.T;
    visibility: PublishedVisibility;
    inputsByMapId?: ReadonlyMap<AvaMap.Id, LoadedMapQueryInputs>;
    publishSettings?: PublishSettings.T;
  }>,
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
        ...(loadedMap ? { loadedMap } : {}),
        ...(loadedMap && publishSettings
          ? {
              assertConceptRelations: (
                plans: readonly ConceptRelationPlan[],
              ) => {
                _assertPublishConceptRelations({
                  loadedMap,
                  settings: publishSettings,
                  plans,
                });
              },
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
