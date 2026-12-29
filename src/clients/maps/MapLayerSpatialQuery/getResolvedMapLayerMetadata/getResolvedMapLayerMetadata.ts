import { Model } from "@avandar/models";
import { isDefined, propEq } from "@avandar/utils";
import { match } from "ts-pattern";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getDisputedStatusColumn } from "./getDisputedStatusColumn";
import {
  createRebindRequired,
  findBoundaryColumn,
} from "./getResolvedMapLayerMetadataHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  MapLayerMetadataResolution,
  MapLayerRebindRequired,
  ResolvedBoundarySource,
} from "../MapLayerSpatialQuery.types";
import type {
  BoundaryBinding,
  ResolveOptions,
} from "./getResolvedMapLayerMetadata.types";

type AggregatingBinding = BoundaryBinding | MapLayer.GridBinBinding;

type ResolvedDenominator = NonNullable<
  Extract<
    MapLayerMetadataResolution,
    { type: "resolved" }
  >["normalizationDenominator"]
>;

/** Returns the boundary-dependent form of a layer binding. */
function _getBoundaryBinding(layer: MapLayer.T): BoundaryBinding | undefined {
  const { geoBinding } = layer;
  return geoBinding?.type === "joinToBoundaries" ||
    geoBinding?.type === "aggregatePointsToBoundaries"
    ? geoBinding
    : undefined;
}

/** Returns the binding form that aggregates source rows into areas. */
function _getAggregatingBinding(
  layer: MapLayer.T,
): AggregatingBinding | undefined {
  const { geoBinding } = layer;
  return geoBinding?.type === "binPointsToGrid"
    ? geoBinding
    : _getBoundaryBinding(layer);
}

/** Returns every source column persisted by a geometry binding. */
function _getRequiredSourceColumnIds(
  binding: MapLayer.GeoBinding | undefined,
): QueryColumn.Id[] {
  if (!binding) {
    return [];
  }
  return match(binding)
    .with({ type: "latLngColumns" }, ({ latitude, longitude }) => {
      return [latitude, longitude].filter(isDefined);
    })
    .with({ type: "geometryColumn" }, ({ column }) => {
      return [column];
    })
    .with({ type: "joinToBoundaries" }, ({ dataKeyColumn }) => {
      return [dataKeyColumn];
    })
    .with({ type: "aggregatePointsToBoundaries" }, ({ points }) => {
      return _getRequiredSourceColumnIds(points);
    })
    .with({ type: "binPointsToGrid" }, ({ points }) => {
      return _getRequiredSourceColumnIds(points);
    })
    .with({ type: "bufferOfLayer" }, () => {
      return [];
    })
    .exhaustive();
}

/** Resolves all columns of one persisted boundary reference. */
function _getResolvedBoundary({
  binding,
  datasets,
  columns,
}: {
  binding: BoundaryBinding;
  datasets: readonly Dataset.T[];
  columns: readonly DatasetColumn.T[];
}): ResolvedBoundarySource | MapLayerMetadataResolution {
  const { boundary } = binding;
  const dataset = datasets.find(propEq("id", boundary.datasetId));
  if (!dataset) {
    return createRebindRequired("missingBoundaryDataset", boundary.datasetId);
  }
  const geometryColumn = findBoundaryColumn(
    columns,
    dataset.id,
    boundary.geometryColumnId,
  );
  if (!geometryColumn) {
    return createRebindRequired(
      "missingBoundaryGeometryColumn",
      boundary.geometryColumnId,
    );
  }
  return _getResolvedBoundaryWithGeometry({
    binding,
    dataset,
    geometryColumn,
    columns,
  });
}

/** Resolves key and optional display columns after geometry is known. */
function _getResolvedBoundaryWithGeometry(options: {
  binding: BoundaryBinding;
  dataset: Dataset.T;
  geometryColumn: DatasetColumn.T;
  columns: readonly DatasetColumn.T[];
}): ResolvedBoundarySource | MapLayerMetadataResolution {
  const { boundary } = options.binding;
  const keyColumn = findBoundaryColumn(
    options.columns,
    options.dataset.id,
    boundary.keyColumnId,
  );
  if (!keyColumn) {
    return createRebindRequired(
      "missingBoundaryKeyColumn",
      boundary.keyColumnId,
    );
  }
  const displayNameColumn = boundary.displayNameColumnId
    ? findBoundaryColumn(
        options.columns,
        options.dataset.id,
        boundary.displayNameColumnId,
      )
    : undefined;
  if (boundary.displayNameColumnId && !displayNameColumn) {
    return createRebindRequired(
      "missingBoundaryDisplayNameColumn",
      boundary.displayNameColumnId,
    );
  }
  return {
    datasetId: options.dataset.id,
    datasetName: options.dataset.name,
    geometryColumnName: options.geometryColumn.name,
    geometryEncoding: boundary.geometryEncoding,
    keyColumnName: keyColumn.name,
    displayNameColumnName: displayNameColumn?.name,
    simplification: boundary.simplification,
  };
}

/** Resolves and validates an optional non-count aggregation measure. */
function _getAggregationMeasure({
  layer,
  binding,
}: {
  layer: MapLayer.T;
  binding: AggregatingBinding;
}): string | MapLayerMetadataResolution | undefined {
  const { aggregation } = binding;
  if (aggregation.operation === "count") {
    return undefined;
  }
  const queryColumn = layer.source.queryColumns.find(
    propEq("id", aggregation.measureColumn),
  );
  if (!queryColumn) {
    return createRebindRequired(
      "missingSourceColumn",
      aggregation.measureColumn,
    );
  }
  if (!QueryColumn.isNumeric(queryColumn)) {
    return createRebindRequired(
      "aggregationMeasureNotNumeric",
      queryColumn.baseColumn.id,
    );
  }
  return QueryColumn.getDerivedColumnName(queryColumn);
}

function _getQueryColumnDenominator({
  options,
  binding,
  columnId,
}: {
  options: Readonly<ResolveOptions>;
  binding: AggregatingBinding | undefined;
  columnId: QueryColumn.Id;
}): ResolvedDenominator | MapLayerRebindRequired {
  if (binding?.type === "aggregatePointsToBoundaries") {
    return createRebindRequired(
      "unsupportedNormalizationDenominator",
      columnId,
    );
  }
  const column = options.layer.source.queryColumns.find(propEq("id", columnId));
  if (!column) {
    return createRebindRequired("missingSourceColumn", columnId);
  }
  if (!QueryColumn.isNumeric(column)) {
    return createRebindRequired("normalizationDenominatorNotNumeric", columnId);
  }
  return {
    type: "queryColumn",
    columnName: QueryColumn.getDerivedColumnName(column),
  };
}

function _getBoundaryDenominator({
  options,
  binding,
  columnId,
}: {
  options: Readonly<ResolveOptions>;
  binding: AggregatingBinding | undefined;
  columnId: DatasetColumn.Id;
}): ResolvedDenominator | MapLayerRebindRequired {
  const boundary =
    binding && "boundary" in binding ? binding.boundary : undefined;
  if (!boundary) {
    return createRebindRequired(
      "unsupportedNormalizationDenominator",
      columnId,
    );
  }
  const column = findBoundaryColumn(
    options.datasetColumns,
    boundary.datasetId,
    columnId,
  );
  if (!column) {
    return createRebindRequired("missingBoundaryDenominatorColumn", columnId);
  }
  const queryColumn = QueryColumn.makeFromDatasetColumn(column);
  if (!QueryColumn.isNumeric(queryColumn)) {
    return createRebindRequired("normalizationDenominatorNotNumeric", columnId);
  }
  return { type: "boundaryColumn", columnName: column.name };
}

/** Resolves the optional denominator used by graduated symbology. */
function _getNormalizationDenominator({
  options,
  binding,
}: {
  options: Readonly<ResolveOptions>;
  binding: AggregatingBinding | undefined;
}): ResolvedDenominator | MapLayerRebindRequired | undefined {
  const { symbology } = options.layer;
  const color = "color" in symbology ? symbology.color : undefined;
  const normalization =
    color?.type === "graduated" ? color.normalization : undefined;
  if (!normalization) {
    return undefined;
  }
  const { denominator } = normalization;
  if (denominator.type === "queryColumn") {
    return _getQueryColumnDenominator({
      options,
      binding,
      columnId: denominator.column,
    });
  }
  return _getBoundaryDenominator({
    options,
    binding,
    columnId: denominator.column,
  });
}

function _resolveSourceColumnNames(
  layer: MapLayer.T,
): Map<QueryColumn.Id, string> | MapLayerRebindRequired {
  const sourceColumnNames = new Map(
    layer.source.queryColumns.map((column) => {
      return [column.id, QueryColumn.getDerivedColumnName(column)];
    }),
  );
  const missingSourceColumnId = _getRequiredSourceColumnIds(
    layer.geoBinding,
  ).find((columnId) => {
    return !sourceColumnNames.has(columnId);
  });
  if (missingSourceColumnId) {
    return createRebindRequired("missingSourceColumn", missingSourceColumnId);
  }
  return sourceColumnNames;
}

function _resolveBoundaryOrRebind({
  options,
  binding,
}: {
  options: Readonly<ResolveOptions>;
  binding: BoundaryBinding | undefined;
}): ResolvedBoundarySource | MapLayerMetadataResolution | undefined {
  if (!binding) {
    return undefined;
  }
  const source = options.layer.source.dataSource;
  if (!Model.isOfModelType(source, "Dataset")) {
    return createRebindRequired(
      "missingSourceDataset",
      source?.id ?? "unbound",
    );
  }
  return _getResolvedBoundary({
    binding,
    datasets: options.datasets,
    columns: options.datasetColumns,
  });
}

/** Resolves persisted layer references against current workspace metadata. */
export function getResolvedMapLayerMetadata(
  options: Readonly<ResolveOptions>,
): MapLayerMetadataResolution {
  const sourceColumnNames = _resolveSourceColumnNames(options.layer);
  if (!(sourceColumnNames instanceof Map)) {
    return sourceColumnNames;
  }
  const aggregatingBinding = _getAggregatingBinding(options.layer);
  const binding = _getBoundaryBinding(options.layer);
  const normalizationDenominator = _getNormalizationDenominator({
    options,
    binding: aggregatingBinding,
  });
  if (normalizationDenominator?.type === "rebindRequired") {
    return normalizationDenominator;
  }
  const disputedStatusColumn = getDisputedStatusColumn(options, binding);
  if (disputedStatusColumn?.type === "rebindRequired") {
    return disputedStatusColumn;
  }
  const aggregationMeasure = aggregatingBinding
    ? _getAggregationMeasure({
        layer: options.layer,
        binding: aggregatingBinding,
      })
    : undefined;
  if (typeof aggregationMeasure !== "string" && aggregationMeasure) {
    return aggregationMeasure;
  }
  const boundary = _resolveBoundaryOrRebind({ options, binding });
  if (boundary && "type" in boundary) {
    return boundary;
  }
  return {
    type: "resolved",
    sourceColumnNames,
    boundary,
    aggregationMeasureColumnName: aggregationMeasure,
    normalizationDenominator,
    disputedStatusColumn,
  };
}
