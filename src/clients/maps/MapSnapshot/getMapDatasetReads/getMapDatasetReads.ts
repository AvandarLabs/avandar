import { Model } from "@avandar/models";
import { isDefined, prop, propEq } from "@avandar/utils";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

/** A map's dataset dependency for checking publication limits. */
export type MapDatasetRead = {
  datasetId: Dataset.Id;
  /** `"unknown"` when the layer's source cannot supply a column list. */
  columnNames: readonly string[] | "unknown";
};

type MapReadsOptions = {
  config: AvaMapConfig.T;
  conceptAttributes: readonly ConceptAttribute.T[];
  datasetColumnMappings: readonly DatasetColumnMapping.T[];
};

function _getConceptReads(
  options: Readonly<
    Omit<MapReadsOptions, "config"> & {
      conceptId: ConceptAttribute.T["conceptId"];
    }
  >,
): MapDatasetRead[] {
  const { conceptAttributes, conceptId, datasetColumnMappings } = options;
  const attributeIds = new Set(
    conceptAttributes.filter(propEq("conceptId", conceptId)).map(prop("id")),
  );
  return datasetColumnMappings
    .filter(({ conceptAttributeId }) => {
      return attributeIds.has(conceptAttributeId);
    })
    .map(({ datasetId }) => {
      return { datasetId, columnNames: "unknown" };
    });
}

function _getDatasetRead(
  layer: Readonly<MapLayer.T>,
): MapDatasetRead | undefined {
  const { dataSource, joins, nestedSubquery, queryColumns } = layer.source;
  if (!dataSource || !Model.isOfModelType(dataSource, "Dataset")) {
    return undefined;
  }
  const columnNames = queryColumns.map(({ baseColumn }) => {
    return Model.isOfModelType(baseColumn, "DatasetColumn")
      ? baseColumn.name
      : undefined;
  });
  const isListComplete =
    joins.length === 0 &&
    nestedSubquery === undefined &&
    columnNames.every(isDefined);
  return {
    datasetId: dataSource.id,
    columnNames: isListComplete ? columnNames.filter(isDefined) : "unknown",
  };
}

function _getBoundaryRead(
  layer: Readonly<MapLayer.T>,
): MapDatasetRead | undefined {
  const binding = layer.geoBinding;
  return binding?.type === "joinToBoundaries" ||
    binding?.type === "aggregatePointsToBoundaries"
    ? { datasetId: binding.boundary.datasetId, columnNames: "unknown" }
    : undefined;
}

/**
 * Every dataset a hydrated map reads, once, for checking publication limits.
 * Includes popup and buffer-label fields through the same query-layer
 * expansion as snapshot compilation. Hidden layers count because they can
 * supply spatial filters to visible layers.
 */
export function getMapDatasetReads(
  options: Readonly<MapReadsOptions>,
): MapDatasetRead[] {
  const columnNamesByDatasetId = new Map<
    Dataset.Id,
    MapDatasetRead["columnNames"]
  >();
  getQueryLayersFromMapLayers(options.config.layers)
    .flatMap((layer) => {
      const { dataSource } = layer.source;
      return [
        ...(dataSource && Model.isOfModelType(dataSource, "Concept")
          ? _getConceptReads({ ...options, conceptId: dataSource.id })
          : []),
        _getDatasetRead(layer),
        _getBoundaryRead(layer),
      ];
    })
    .filter(isDefined)
    .forEach(({ datasetId, columnNames }) => {
      const earlierNames = columnNamesByDatasetId.get(datasetId) ?? [];
      columnNamesByDatasetId.set(
        datasetId,
        earlierNames === "unknown" || columnNames === "unknown"
          ? "unknown"
          : Array.from(new Set([...earlierNames, ...columnNames])),
      );
    });
  return Array.from(columnNamesByDatasetId, ([datasetId, columnNames]) => {
    return { datasetId, columnNames };
  });
}
