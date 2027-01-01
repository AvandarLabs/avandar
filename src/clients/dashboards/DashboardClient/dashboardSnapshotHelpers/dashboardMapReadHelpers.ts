import { Model } from "@avandar/models";
import {
  makeBucketRecord,
  makeIdLookupMap,
  promiseMap,
  prop,
  propEq,
  where,
} from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { runWithMapDependencyErrors } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/runWithMapDependencyErrors";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { getDerivedDatasetReads } from "@/clients/dashboards/getDerivedDatasetReads/getDerivedDatasetReads";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { MapQueryInputsLoader } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  LoadedMapQueryInputs,
  WorkspaceMapQueryMetadata,
} from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

/** Captured publication dependencies and current metadata for editable rows. */
export type PublishDatasetInputs = {
  maps: PublishMap[];
  derivedDatasets: PublishDerivedDataset[];
  datasets: Dataset.T[];
  datasetColumns: DatasetColumn.T[];
  inputsByMapId: Map<AvaMap.Id, LoadedMapQueryInputs>;
};

function _hasConceptSource({
  datasetId,
  virtualSqlByDatasetId,
  visited,
}: Readonly<{
  datasetId: Dataset.Id;
  virtualSqlByDatasetId: ReadonlyMap<Dataset.Id, string>;
  visited: ReadonlySet<Dataset.Id>;
}>): boolean {
  if (visited.has(datasetId)) {
    return false;
  }
  const rawSql = virtualSqlByDatasetId.get(datasetId);
  if (rawSql === undefined) {
    return false;
  }
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  return (
    analysis.kind !== "read" ||
    analysis.relations.some((relation) => {
      return (
        relation.kind === "concept" ||
        _hasConceptSource({
          datasetId: relation.id,
          virtualSqlByDatasetId,
          visited: new Set([...visited, datasetId]),
        })
      );
    })
  );
}

function _needsColumnMappings({
  loadedMaps,
  chartIds,
  metadata,
}: Readonly<{
  loadedMaps: readonly LoadedMapQueryInputs[];
  chartIds: readonly Dataset.Id[];
  metadata: WorkspaceMapQueryMetadata;
}>): boolean {
  const directReads = loadedMaps.flatMap(({ inputs }) => {
    return getMapDatasetReads({
      config: inputs.config,
      conceptAttributes: metadata.conceptAttributes,
      datasetColumnMappings: [],
    });
  });
  const datasetIds = [
    ...new Set([...chartIds, ...directReads.map(prop("datasetId"))]),
  ];
  return (
    loadedMaps.some(({ inputs }) => {
      return inputs.config.layers.some((layer) => {
        return (
          Model.isOfModelType(layer.source.dataSource, "Concept") ||
          layer.source.joins.length > 0 ||
          layer.source.nestedSubquery !== undefined
        );
      });
    }) ||
    datasetIds.some((datasetId) => {
      return _hasConceptSource({
        datasetId,
        virtualSqlByDatasetId: metadata.virtualSqlByDatasetId,
        visited: new Set(),
      });
    })
  );
}

function _buildPublishMaps({
  loadedMaps,
  metadata,
  datasetColumnMappings,
}: Readonly<{
  loadedMaps: readonly LoadedMapQueryInputs[];
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: Awaited<
    ReturnType<typeof DatasetColumnMappingClient.getAll>
  >;
}>): PublishMap[] {
  const columnsByDataset = makeBucketRecord(metadata.datasetColumns, {
    key: "datasetId",
    valueKey: "name",
  });
  return loadedMaps.map(({ avaMap, inputs }) => {
    return {
      mapId: avaMap.id,
      name: avaMap.name,
      reads: getMapDatasetReads({
        config: inputs.config,
        conceptAttributes: metadata.conceptAttributes,
        datasetColumnMappings,
      }).map((read) => {
        const dataset = metadata.datasets.find(propEq("id", read.datasetId));
        return {
          ...read,
          datasetName: dataset?.name ?? i18n._(msg`a dataset hidden from you`),
          availableColumns: dataset
            ? (columnsByDataset[dataset.id] ?? [])
            : undefined,
        };
      }),
    };
  });
}

async function _loadPublishMapMetadata({
  mapIds,
  workspaceId,
  metadata: suppliedMetadata,
}: Readonly<{
  metadata?: WorkspaceMapQueryMetadata;
  mapIds: readonly AvaMap.Id[];
  workspaceId: Dashboard.T["workspaceId"];
}>): Promise<{
  metadata: WorkspaceMapQueryMetadata;
  loadedMaps: LoadedMapQueryInputs[];
  onInputError: (cause: unknown) => never;
}> {
  const avaMaps = await promiseMap(mapIds, (mapId) => {
    return MapQueryInputsLoader.getMapForPublish({ mapId, workspaceId });
  });
  const onInputError = (cause: unknown): never => {
    const avaMap = avaMaps[0];
    if (!avaMap) {
      throw cause;
    }
    throw new MapPublishInputError({
      mapId: avaMap.id,
      mapName: avaMap.name,
      cause,
    });
  };
  const metadata =
    suppliedMetadata ??
    (await MapQueryInputsLoader.loadWorkspaceMapQueryMetadata(
      workspaceId,
    ).catch(onInputError));
  const loadedMaps = avaMaps.map((avaMap) => {
    return {
      avaMap,
      inputs: MapQueryInputsLoader.hydrateMapQueryInputs({ avaMap, metadata }),
    };
  });
  return { metadata, loadedMaps, onInputError };
}

function _buildPublishDatasetInputs({
  chartIds,
  loadedMaps,
  metadata,
  datasetColumnMappings,
}: Readonly<{
  chartIds: readonly Dataset.Id[];
  loadedMaps: readonly LoadedMapQueryInputs[];
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: Awaited<
    ReturnType<typeof DatasetColumnMappingClient.getAll>
  >;
}>): PublishDatasetInputs {
  const maps = _buildPublishMaps({
    loadedMaps,
    metadata,
    datasetColumnMappings,
  });
  const rootIds = [
    ...new Set([
      ...chartIds,
      ...maps.flatMap((map) => {
        return map.reads.map(prop("datasetId"));
      }),
    ]),
  ];
  return {
    maps,
    derivedDatasets: getDerivedDatasetReads({
      datasetIds: rootIds,
      metadata,
      datasetColumnMappings,
    }),
    datasets: metadata.datasets,
    datasetColumns: metadata.datasetColumns,
    inputsByMapId: makeIdLookupMap(loadedMaps, { key: "avaMap.id" }),
  };
}

function _makeEmptyPublishInputs(): PublishDatasetInputs {
  return {
    maps: [],
    derivedDatasets: [],
    datasets: [],
    datasetColumns: [],
    inputsByMapId: new Map(),
  };
}

async function _loadPublishInputs({
  dashboard,
  visibility,
  includeCharts,
  metadata: suppliedMetadata,
}: Readonly<{
  metadata?: WorkspaceMapQueryMetadata;
  dashboard: Dashboard.T;
  visibility: PublishedVisibility;
  includeCharts: boolean;
}>): Promise<PublishDatasetInputs> {
  const mapIds =
    visibility === "public"
      ? DashboardMapBlocks.getMapIds(dashboard.config)
      : [];
  const chartIds = includeCharts
    ? getDatasetIdsFromDashboardConfig(dashboard.config)
    : [];
  if (mapIds.length === 0 && chartIds.length === 0) {
    return _makeEmptyPublishInputs();
  }
  const { metadata, loadedMaps, onInputError } = await _loadPublishMapMetadata({
    mapIds,
    workspaceId: dashboard.workspaceId,
    metadata: suppliedMetadata,
  });
  const needsColumnMappings = runWithMapDependencyErrors({
    loadedMaps,
    metadata,
    datasetColumnMappings: [],
    resolveReads: () => {
      return _needsColumnMappings({ loadedMaps, chartIds, metadata });
    },
  });
  const datasetColumnMappings = needsColumnMappings
    ? await DatasetColumnMappingClient.getAll(
        where("workspace_id", "eq", dashboard.workspaceId),
      ).catch(onInputError)
    : [];
  const inputs = { loadedMaps, metadata, datasetColumnMappings };
  return runWithMapDependencyErrors({
    ...inputs,
    resolveReads: () => {
      return _buildPublishDatasetInputs({ ...inputs, chartIds });
    },
  });
}

/** Captures direct public map reads and their derived source metadata. */
export async function loadPublishMapInputs(
  options: Readonly<{
    dashboard: Dashboard.T;
    visibility: PublishedVisibility;
    metadata?: WorkspaceMapQueryMetadata;
  }>,
): Promise<PublishDatasetInputs> {
  return _loadPublishInputs({ ...options, includeCharts: false });
}

/**
 * Captures chart and public-map dependencies for publish and preview planning.
 */
export async function loadPublishDatasetInputs(
  options: Readonly<{
    dashboard: Dashboard.T;
    visibility: PublishedVisibility;
    metadata?: WorkspaceMapQueryMetadata;
  }>,
): Promise<PublishDatasetInputs> {
  return _loadPublishInputs({ ...options, includeCharts: true });
}

/** Loads workspace metadata for publication previews. */
export async function loadPublishWorkspaceMetadata(
  workspaceId: Dashboard.T["workspaceId"],
): Promise<WorkspaceMapQueryMetadata> {
  return MapQueryInputsLoader.loadWorkspaceMapQueryMetadata(workspaceId);
}
