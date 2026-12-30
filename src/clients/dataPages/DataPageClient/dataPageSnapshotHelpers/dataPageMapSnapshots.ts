import { assertIsDefined, propEq } from "@avandar/utils";
import { createPublishQueryAssertion } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/publishQueryAssertionHelpers";
import { DataPageMapBlocks } from "@/clients/dataPages/DataPageMapBlocks/DataPageMapBlocks";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import { PublicMapSnapshotStorageClient } from "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

function _compileMapSnapshot(options: {
  mapId: AvaMap.Id;
  workspaceId: DataPage.T["workspaceId"];
  loadedMap: LoadedMapQueryInputs | undefined;
  publishSettings: PublishSettings.T | undefined;
}): Promise<MapSnapshot> {
  const { mapId, workspaceId, loadedMap, publishSettings } = options;
  return createMapSnapshotFromMapId({
    mapId,
    workspaceId,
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
  });
}

/**
 * Compiles every map a data page shows, but only for a public publish. A
 * workspace data page renders its maps live for viewers who can open them.
 * Any map that cannot be compiled rejects the whole call, so a data page is
 * never published with some of its maps missing.
 */
export async function prepareMapSnapshots(
  options: Readonly<{
    dataPage: DataPage.T;
    visibility: PublishedVisibility;
    inputsByMapId?: ReadonlyMap<AvaMap.Id, LoadedMapQueryInputs>;
    publishSettings?: PublishSettings.T;
  }>,
): Promise<MapSnapshot[]> {
  if (options.visibility !== "public") {
    return [];
  }
  const mapIds = DataPageMapBlocks.getMapIds(options.dataPage.config);
  if (mapIds.length === 0) {
    return [];
  }
  const { publishSettings } = options;
  const snapshots: MapSnapshot[] = [];
  for (const mapId of mapIds) {
    const loadedMap = options.inputsByMapId?.get(mapId);
    if (options.inputsByMapId) {
      assertIsDefined(loadedMap, { name: `validated inputs for map ${mapId}` });
    }
    // Maps compile one at a time so DuckDB holds one map's layers at once.
    // react-doctor-disable-next-line
    snapshots.push(
      await _compileMapSnapshot({
        mapId,
        workspaceId: options.dataPage.workspaceId,
        loadedMap,
        publishSettings,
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
    dataPageId: DataPage.Id;
    snapshotRevision: string;
    mapSnapshots: readonly MapSnapshot[];
  }>,
): Promise<void> {
  const uploadResults = await Promise.allSettled(
    options.mapSnapshots.map((snapshot) => {
      return PublicMapSnapshotStorageClient.uploadMapSnapshot({
        bucket: options.bucket,
        dataPageId: options.dataPageId,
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
