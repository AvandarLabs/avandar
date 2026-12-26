import { propEq, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import {
  getMapForPublish,
  loadMapQueryInputs,
} from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

/**
 * Each dashboard map's dataset reads for publication planning. Only public
 * dashboards publish map files. Workspace dashboards render their maps live.
 */
export async function loadPublishMaps(
  options: Readonly<{
    dashboard: Dashboard.T;
    visibility: PublishedVisibility;
  }>,
): Promise<PublishMap[]> {
  const { dashboard, visibility } = options;
  if (visibility !== "public") {
    return [];
  }
  return await Promise.all(
    DashboardMapBlocks.getMapIds(dashboard.config).map(async (mapId) => {
      const avaMap = await getMapForPublish({
        mapId,
        workspaceId: dashboard.workspaceId,
      });
      const [{ conceptAttributes, config, datasets }, datasetColumnMappings] =
        await Promise.all([
          loadMapQueryInputs(avaMap),
          DatasetColumnMappingClient.getAll(
            where("workspace_id", "eq", dashboard.workspaceId),
          ),
        ]);
      return {
        mapId,
        name: avaMap.name,
        reads: getMapDatasetReads({
          config,
          conceptAttributes,
          datasetColumnMappings,
        }).map((read) => {
          return {
            ...read,
            datasetName:
              datasets.find(propEq("id", read.datasetId))?.name ??
              i18n._(msg`a dataset hidden from you`),
          };
        }),
      };
    }),
  );
}
