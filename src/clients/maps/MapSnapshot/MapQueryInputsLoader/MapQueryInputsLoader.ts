import { prop, propEq, where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { Logger } from "@/utils/Logger";
import { getLocatedDatasetsFromLayers } from "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { MapSourceHydration } from "@/views/GisApp/useGisApp/MapSourceHydration/MapSourceHydration";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocatedDatasetsRead } from "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers";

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

/**
 * Map query inputs whose config already has the defaults of datasets with
 * location settings, so the config planned is the config published.
 */
export type LocatedMapQueryInputs = MapQueryInputs & {
  /**
   * Throws once access to, or the location settings of, any dataset the
   * defaults came from may have changed. Call it just before an upload.
   */
  assertLocationSourcesCurrent: () => void;
};

/** One readable map version and the metadata used to hydrate its config. */
export type LoadedMapQueryInputs = {
  avaMap: AvaMap.T;
  inputs: LocatedMapQueryInputs;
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
): Promise<LocatedMapQueryInputs> {
  const metadata = await _loadWorkspaceMapQueryMetadata(
    avaMap.workspaceId,
  ).catch((cause: unknown) => {
    throw new MapPublishInputError({
      mapId: avaMap.id,
      mapName: avaMap.name,
      cause,
    });
  });
  return await _resolveLocatedMapQueryInputs({
    avaMap,
    inputs: _hydrateMapQueryInputs({ avaMap, metadata }),
  });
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

/**
 * Throws unless each dataset's latitude, longitude and match columns are its
 * own in the metadata. Address columns are not required: only a layer that
 * queries the locations needs them, and its query refuses them itself.
 */
function _assertLocationOutputColumns(
  options: Readonly<{
    bindings: LocatedDatasetsRead["bindings"];
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): void {
  options.bindings.forEach((binding) => {
    const ownColumnIds = new Set(
      options.datasetColumns
        .filter((column) => {
          return (
            column.datasetId === binding.datasetId &&
            column.workspaceId === binding.workspaceId
          );
        })
        .map(prop("id")),
    );
    const outputColumnIds = [
      binding.latitudeColumnId,
      binding.longitudeColumnId,
      binding.matchColumnId,
    ];
    if (
      !outputColumnIds.every((columnId) => {
        return ownColumnIds.has(columnId);
      })
    ) {
      throw new Error(
        `Dataset ${binding.datasetId} has location settings for a column that is not in the workspace metadata.`,
      );
    }
  });
}

/**
 * Verifies the location settings of the datasets the publisher can see. A
 * dataset hidden from them has no settings to read, and the publication plan
 * or the layer's own query refuses it.
 */
async function _readLocatedDatasets(
  options: Readonly<{ avaMap: AvaMap.T; inputs: MapQueryInputs }>,
): Promise<LocatedDatasetsRead> {
  const { avaMap, inputs } = options;
  const visibleDatasetIds = new Set(inputs.datasets.map(prop("id")));
  const located = await getLocatedDatasetsFromLayers({
    layers: inputs.config.layers.filter((layer) => {
      const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer);
      return datasetId !== undefined && visibleDatasetIds.has(datasetId);
    }),
    workspaceId: avaMap.workspaceId,
  });
  _assertLocationOutputColumns({
    bindings: located.bindings,
    datasetColumns: inputs.datasetColumns,
  });
  return located;
}

async function _resolveLocatedMapQueryInputs({
  avaMap,
  inputs,
}: Readonly<{
  avaMap: AvaMap.T;
  inputs: MapQueryInputs;
}>): Promise<LocatedMapQueryInputs> {
  const { locatedDatasets, assertSourcesCurrent } = await _readLocatedDatasets({
    avaMap,
    inputs,
  }).catch((cause: unknown) => {
    Logger.error(cause, {
      devMsg: "Reading location settings for map publication failed",
    });
    // The fix is in the data's location settings or the connection, not in
    // the map's layers, which is where `MapPublishInputError` sends people.
    throw Object.assign(new IncompleteLocationSourcesError(), { cause });
  });
  return {
    ...inputs,
    config: withLocatedDatasetDefaults({
      mapConfig: inputs.config,
      locatedDatasets,
      datasetColumns: inputs.datasetColumns,
    }),
    assertLocationSourcesCurrent: assertSourcesCurrent,
  };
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
   * The map's saved settings matched to current workspace metadata, with the
   * defaults of its located datasets, for a snapshot of a map that was not
   * captured beforehand.
   */
  loadMapQueryInputs: _loadMapQueryInputs,
  /**
   * Reads reusable workspace metadata for publication planning and map
   * queries.
   */
  loadWorkspaceMapQueryMetadata: _loadWorkspaceMapQueryMetadata,
  /** Hydrates one captured map against the metadata shared by a publish. */
  hydrateMapQueryInputs: _hydrateMapQueryInputs,
  /**
   * Applies the defaults of datasets with location settings to hydrated
   * inputs, leaving their metadata as it is. Call it before planning what a
   * map reads, so the plan covers the columns the published map queries.
   *
   * Rejects with `IncompleteLocationSourcesError` when a dataset's settings
   * cannot be read, or name an output column the dataset does not have.
   */
  resolveLocatedMapQueryInputs: _resolveLocatedMapQueryInputs,
};
