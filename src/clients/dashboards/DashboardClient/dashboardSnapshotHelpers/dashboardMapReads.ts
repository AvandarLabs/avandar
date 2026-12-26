import { Model } from "@avandar/models";
import { makeBucketRecord, propEq, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { getDerivedDatasetReads } from "@/clients/dashboards/getDerivedDatasetReads/getDerivedDatasetReads";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import { getMapForPublish, hydrateMapQueryInputs, loadWorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDerivedDataset, PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

/** Captured publication dependencies and current metadata for editable rows. */
export type PublishDatasetInputs = {
  maps: PublishMap[];
  derivedDatasets: PublishDerivedDataset[];
  datasets: Dataset.T[];
  datasetColumns: DatasetColumn.T[];
  inputsByMapId: ReadonlyMap<AvaMap.Id, LoadedMapQueryInputs>;
};

function _hasConceptSource({ datasetId, virtualSqlByDatasetId, visited }: Readonly<{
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
  return analysis.kind !== "read" || analysis.relations.some((relation) => relation.kind === "concept" || _hasConceptSource({ datasetId: relation.id, virtualSqlByDatasetId, visited: new Set([...visited, datasetId]) }));
}

async function _loadPublishInputs({ dashboard, visibility, includeCharts }: Readonly<{
  dashboard: Dashboard.T;
  visibility: PublishedVisibility;
  includeCharts: boolean;
}>): Promise<PublishDatasetInputs> {
  const mapIds = visibility === "public" ? DashboardMapBlocks.getMapIds(dashboard.config) : [];
  const chartIds = includeCharts ? getDatasetIdsFromDashboardConfig(dashboard.config) as Dataset.Id[] : [];
  if (mapIds.length === 0 && chartIds.length === 0) {
    return { maps: [], derivedDatasets: [], datasets: [], datasetColumns: [], inputsByMapId: new Map() };
  }
  const avaMaps = await Promise.all(mapIds.map((mapId) => getMapForPublish({ mapId, workspaceId: dashboard.workspaceId })));
  const onInputError = (cause: unknown): never => {
    const avaMap = avaMaps[0];
    if (!avaMap) {
      throw cause;
    }
    throw new MapPublishInputError({ mapId: avaMap.id, mapName: avaMap.name, cause });
  };
  const metadata = await loadWorkspaceMapQueryMetadata(dashboard.workspaceId).catch(onInputError);
  const loadedMaps = avaMaps.map((avaMap) => ({ avaMap, inputs: hydrateMapQueryInputs({ avaMap, metadata }) }));
  const directReads = loadedMaps.flatMap(({ inputs }) => getMapDatasetReads({ config: inputs.config, conceptAttributes: metadata.conceptAttributes, datasetColumnMappings: [] }));
  const datasetIds = [...new Set([...chartIds, ...directReads.map((read) => read.datasetId)])];
  const needsMappings = loadedMaps.some(({ inputs }) => inputs.config.layers.some((layer) => Model.isOfModelType(layer.source.dataSource, "Concept") || layer.source.joins.length > 0 || layer.source.nestedSubquery !== undefined)) || datasetIds.some((datasetId) => _hasConceptSource({ datasetId, virtualSqlByDatasetId: metadata.virtualSqlByDatasetId, visited: new Set() }));
  const datasetColumnMappings = needsMappings ? await DatasetColumnMappingClient.getAll(where("workspace_id", "eq", dashboard.workspaceId)).catch(onInputError) : [];
  const columnsByDataset = makeBucketRecord(metadata.datasetColumns, { key: "datasetId", valueKey: "name" });
  const maps = loadedMaps.map(({ avaMap, inputs }) => ({
    mapId: avaMap.id,
    name: avaMap.name,
    reads: getMapDatasetReads({ config: inputs.config, conceptAttributes: metadata.conceptAttributes, datasetColumnMappings }).map((read) => {
      const dataset = metadata.datasets.find(propEq("id", read.datasetId));
      return { ...read, datasetName: dataset?.name ?? i18n._(msg`a dataset hidden from you`), availableColumns: dataset ? (columnsByDataset[dataset.id] ?? []) : undefined };
    }),
  }));
  const rootIds = [...new Set([...chartIds, ...maps.flatMap((map) => map.reads.map((read) => read.datasetId))])];
  return {
    maps,
    derivedDatasets: getDerivedDatasetReads({ datasetIds: rootIds, metadata, datasetColumnMappings }),
    datasets: metadata.datasets,
    datasetColumns: metadata.datasetColumns,
    inputsByMapId: new Map(loadedMaps.map((loadedMap) => [loadedMap.avaMap.id, loadedMap])),
  };
}

/** Captures direct public map reads and their derived source metadata. */
export async function loadPublishMapInputs(options: Readonly<{ dashboard: Dashboard.T; visibility: PublishedVisibility }>): Promise<PublishDatasetInputs> {
  return _loadPublishInputs({ ...options, includeCharts: false });
}

/** Captures chart and public-map dependencies for publish and preview planning. */
export async function loadPublishDatasetInputs(options: Readonly<{ dashboard: Dashboard.T; visibility: PublishedVisibility }>): Promise<PublishDatasetInputs> {
  return _loadPublishInputs({ ...options, includeCharts: true });
}

/** Direct map dataset reads for a public dashboard publication. */
export async function loadPublishMaps(options: Readonly<{ dashboard: Dashboard.T; visibility: PublishedVisibility }>): Promise<PublishMap[]> {
  return (await loadPublishMapInputs(options)).maps;
}
