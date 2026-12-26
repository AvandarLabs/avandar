import { Model } from "@avandar/models";
import { isDefined, prop, propEq } from "@avandar/utils";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { makeFilterColumnFromStructuredQuery } from "$/models/queries/StructuredQuery/structuredQueryToSql/makeFilterColumnFromStructuredQuery";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";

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

function _getFilterColumnNames(
  options: Readonly<{
    query: StructuredQuery.Partial;
    group: StructuredQuery.FilterGroup;
    clause: "where" | "having";
  }>,
): Array<string | undefined> {
  const { query, group, clause } = options;
  return group.rules.flatMap((rule) => {
    if (rule.type === "group") {
      return _getFilterColumnNames({ ...options, group: rule });
    }
    const filterColumn = makeFilterColumnFromStructuredQuery({
      query,
      clause,
      columnId: rule.columnId,
    });
    const columns =
      clause === "where" ? query.sourceColumns : query.queryColumns;
    const column = filterColumn && columns?.find(propEq("id", rule.columnId));
    return column && Model.isOfModelType(column.baseColumn, "DatasetColumn")
      ? QueryColumn.getSourceColumnName(column)
      : undefined;
  });
}

function _getDatasetRead(
  layer: Readonly<MapLayer.T>,
): MapDatasetRead | undefined {
  const { dataSource, joins, nestedSubquery, queryColumns } = layer.source;
  if (!dataSource || !Model.isOfModelType(dataSource, "Dataset")) {
    return undefined;
  }
  const columnNames = [
    ...queryColumns.map((column) => {
      return Model.isOfModelType(column.baseColumn, "DatasetColumn")
        ? QueryColumn.getSourceColumnName(column)
        : undefined;
    }),
    ..._getFilterColumnNames({
      query: layer.source,
      group: layer.source.filters,
      clause: "where",
    }),
    ..._getFilterColumnNames({
      query: layer.source,
      group: layer.source.having,
      clause: "having",
    }),
  ];
  const isListComplete =
    joins.length === 0 &&
    nestedSubquery === undefined &&
    columnNames.every(isDefined);
  return {
    datasetId: dataSource.id,
    columnNames: isListComplete ? columnNames.filter(isDefined) : "unknown",
  };
}

function _getCompoundQueryReads(
  options: Readonly<Omit<MapReadsOptions, "config"> & { layer: MapLayer.T }>,
): MapDatasetRead[] {
  const { source } = options.layer;
  if (source.joins.length === 0 && source.nestedSubquery === undefined) {
    return [];
  }
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
    structuredQueryToSql(source),
  );
  if (analysis.kind !== "read" || analysis.internalTableNames.length > 0) {
    throw new Error("Cannot determine map query dependencies.");
  }
  return analysis.relations.flatMap((relation): MapDatasetRead[] => {
    return relation.kind === "dataset"
      ? [{ datasetId: relation.id, columnNames: "unknown" }]
      : _getConceptReads({ ...options, conceptId: relation.id });
  });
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
 * supply spatial filters to visible layers. Filter columns use the SQL
 * compiler's ID resolution. Untraceable compound queries stop planning.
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
        ..._getCompoundQueryReads({ ...options, layer }),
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
