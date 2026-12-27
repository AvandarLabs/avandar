import { prop, propEq, where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { MapSourceHydration } from "@/views/GisApp/useGisApp/MapSourceHydration/MapSourceHydration";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Hydrated settings and metadata for map publication checks and queries. */
export type WorkspaceMapQueryMetadata = {
  datasets: Dataset.T[];
  datasetColumns: DatasetColumn.T[];
  conceptAttributes: ConceptAttribute.T[];
  placesDatasetIds: Set<Dataset.Id>;
  virtualSqlByDatasetId: Map<Dataset.Id, string>;
};

/** Hydrated map configuration and shared workspace metadata for queries. */
export type MapQueryInputs = WorkspaceMapQueryMetadata & {
  config: AvaMapConfig.T;
};

/** One readable map version and the metadata used to hydrate its config. */
export type LoadedMapQueryInputs = {
  avaMap: AvaMap.T;
  inputs: MapQueryInputs;
};

type HydrationMetadata = {
  datasetColumns: readonly DatasetColumn.T[];
  conceptAttributes: readonly ConceptAttribute.T[];
};

function _getLayerNamesWithInvalidFilters(
  options: Readonly<{ config: AvaMapConfig.T; metadata: HydrationMetadata }>,
): string[] {
  return options.config.layers
    .filter((layer) => {
      const { issues } = MapSourceHydration.fromMetadata({
        ...options.metadata,
        config: { ...options.config, layers: [layer] },
      });
      return issues.length > 0;
    })
    .map(prop("name"));
}

function _hydrateMapConfig(
  options: Readonly<{ avaMap: AvaMap.T; metadata: HydrationMetadata }>,
): AvaMapConfig.T {
  const { avaMap, metadata } = options;
  const { config, issues } = MapSourceHydration.fromMetadata({
    ...metadata,
    config: avaMap.config,
  });
  if (issues.length > 0) {
    throw new MapSnapshotPublishError({
      reason: "filtersNoLongerApply",
      mapId: avaMap.id,
      mapName: avaMap.name,
      layerNames: _getLayerNamesWithInvalidFilters({
        config: avaMap.config,
        metadata,
      }),
    });
  }
  return config;
}

async function _getMapForPublish(
  options: Readonly<{ mapId: AvaMap.Id; workspaceId: Workspace.Id }>,
): Promise<AvaMap.T> {
  const { mapId, workspaceId } = options;
  const avaMap = await AvaMapClient.getById({ id: mapId }).catch(
    (cause: unknown) => {
      throw new MapPublishInputError({ mapId, cause });
    },
  );
  if (!avaMap || avaMap.workspaceId !== workspaceId) {
    throw new MapPublishInputError({ mapId });
  }
  return avaMap;
}

async function _loadMapQueryInputs(
  avaMap: Readonly<AvaMap.T>,
): Promise<MapQueryInputs> {
  const metadata = await _loadWorkspaceMapQueryMetadata(
    avaMap.workspaceId,
  ).catch((cause: unknown) => {
    throw new MapPublishInputError({
      mapId: avaMap.id,
      mapName: avaMap.name,
      cause,
    });
  });
  return _hydrateMapQueryInputs({ avaMap, metadata });
}

async function _loadWorkspaceMapQueryMetadata(
  workspaceId: Workspace.Id,
): Promise<WorkspaceMapQueryMetadata> {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const [datasets, datasetColumns, conceptAttributes, virtualDatasets] =
    await Promise.all([
      DatasetClient.getAll(inWorkspace),
      DatasetColumnClient.getAll(inWorkspace),
      ConceptAttributeClient.getAll(inWorkspace),
      VirtualDatasetClient.getAll(inWorkspace),
    ]);
  return {
    datasets,
    datasetColumns,
    conceptAttributes,
    placesDatasetIds: new Set(
      virtualDatasets.filter(propEq("isPlaces", true)).map(prop("datasetId")),
    ),
    virtualSqlByDatasetId: new Map(
      virtualDatasets.flatMap((dataset) => {
        return typeof dataset.rawSql === "string"
          ? [[dataset.datasetId, dataset.rawSql] as const]
          : [];
      }),
    ),
  };
}

function _hydrateMapQueryInputs({
  avaMap,
  metadata,
}: Readonly<{
  avaMap: AvaMap.T;
  metadata: WorkspaceMapQueryMetadata;
}>): MapQueryInputs {
  return { ...metadata, config: _hydrateMapConfig({ avaMap, metadata }) };
}

/** Loads and hydrates map query inputs and shared workspace metadata. */
export const MapQueryInputsLoader = {
  /**
   * The readable map in the requested workspace for publication planning or
   * snapshot creation. Throws when the map is unavailable or in another
   * workspace.
   */
  getMapForPublish: _getMapForPublish,
  /**
   * The map's saved settings matched to current workspace metadata for
   * publication planning and snapshot creation.
   */
  loadMapQueryInputs: _loadMapQueryInputs,
  /**
   * Reads reusable workspace metadata for publication planning and map
   * queries.
   */
  loadWorkspaceMapQueryMetadata: _loadWorkspaceMapQueryMetadata,
  /** Hydrates one captured map against the metadata shared by a publish. */
  hydrateMapQueryInputs: _hydrateMapQueryInputs,
};
