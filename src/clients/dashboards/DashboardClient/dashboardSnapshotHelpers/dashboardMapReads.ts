import { propEq, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import {
  getMapForPublish,
  loadMapQueryInputs,
} from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

async function _loadSinglePublishMapInput(
  options: Readonly<{
    mapId: AvaMap.Id;
    workspaceId: Dashboard.T["workspaceId"];
  }>,
): Promise<{ loadedMap: LoadedMapQueryInputs; map: PublishMap }> {
  const { mapId, workspaceId } = options;
  const avaMap = await getMapForPublish({ mapId, workspaceId });
  const [inputs, datasetColumnMappings] = await Promise.all([
    loadMapQueryInputs(avaMap),
    DatasetColumnMappingClient.getAll(
      where("workspace_id", "eq", workspaceId),
    ).catch((cause: unknown) => {
      throw new MapPublishInputError({
        mapId,
        mapName: avaMap.name,
        cause,
      });
    }),
  ]);
  const { conceptAttributes, config, datasets } = inputs;
  return {
    loadedMap: { avaMap, inputs },
    map: {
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
    },
  };
}

/**
 * Captures each public map's version and hydrated inputs alongside the reads
 * to validate before compiling those same inputs into a snapshot.
 */
export async function loadPublishMapInputs(
  options: Readonly<{
    dashboard: Dashboard.T;
    visibility: PublishedVisibility;
  }>,
): Promise<{
  maps: PublishMap[];
  inputsByMapId: ReadonlyMap<AvaMap.Id, LoadedMapQueryInputs>;
}> {
  const { dashboard, visibility } = options;
  if (visibility !== "public") {
    return { maps: [], inputsByMapId: new Map() };
  }
  const loadedMaps = await Promise.all(
    DashboardMapBlocks.getMapIds(dashboard.config).map((mapId) => {
      return _loadSinglePublishMapInput({
        mapId,
        workspaceId: dashboard.workspaceId,
      });
    }),
  );
  return {
    maps: loadedMaps.map(({ map }) => {
      return map;
    }),
    inputsByMapId: new Map(
      loadedMaps.map(({ map, loadedMap }) => {
        return [map.mapId, loadedMap];
      }),
    ),
  };
}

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
  const { maps } = await loadPublishMapInputs(options);
  return maps;
}
