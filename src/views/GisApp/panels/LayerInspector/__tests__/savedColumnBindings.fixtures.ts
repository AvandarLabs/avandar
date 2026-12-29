import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

type ProportionalSymbology = Extract<
  MapLayer.Symbology,
  { type: "proportionalSymbol" }
>;

function _createDataset(): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Escuelas",
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: uuid<Workspace.Id>(),
  });
}

/**
 * Builds a `double` dataset column fixture for `datasetId`. Use it in layer
 * inspector tests to seed loaded or cached column lists, such as a dataset
 * snapshot that predates a layer's bound columns.
 */
export function createNumericColumn(
  options: Readonly<{ name: string; datasetId: Dataset.Id }>,
): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: options.datasetId,
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name: options.name,
    originalName: options.name,
    originalDataType: "DOUBLE",
    dataType: "double",
    detectedDataType: "DOUBLE",
    description: undefined,
    columnIdx: 0,
  });
}

function _createProportionalSymbology(
  value: QueryColumn.Id,
): ProportionalSymbology {
  return {
    type: "proportionalSymbol",
    value,
    minRadius: 4,
    maxRadius: 24,
    scale: "sqrt",
    color: { type: "single", color: "#228be6" },
    stroke: { width: 1, color: "#ffffff" },
  };
}

/**
 * A point layer over a dataset whose coordinate columns are named so the
 * coordinate guesser would not recognize them, bound by latitude and
 * longitude and sized by enrollment.
 */
export function createBoundPointLayer(): {
  layer: MapLayer.Standard;
  dataset: Dataset.T;
  datasetColumns: DatasetColumn.T[];
  symbology: ProportionalSymbology;
} {
  const dataset = _createDataset();
  const latitudeColumn = createNumericColumn({
    name: "Latitud",
    datasetId: dataset.id,
  });
  const longitudeColumn = createNumericColumn({
    name: "Longitud",
    datasetId: dataset.id,
  });
  const enrollmentColumn = createNumericColumn({
    name: "Matricula",
    datasetId: dataset.id,
  });
  const latitude = QueryColumn.makeFromDatasetColumn(latitudeColumn);
  const longitude = QueryColumn.makeFromDatasetColumn(longitudeColumn);
  const enrollment = QueryColumn.makeFromDatasetColumn(enrollmentColumn);
  const symbology = _createProportionalSymbology(enrollment.id);
  const layer = MapLayer.makeEmpty("Escuelas");
  return {
    dataset,
    datasetColumns: [latitudeColumn, longitudeColumn, enrollmentColumn],
    symbology,
    layer: {
      ...layer,
      source: {
        ...layer.source,
        dataSource: dataset,
        queryColumns: [latitude, longitude, enrollment],
      },
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude.id,
        longitude: longitude.id,
      },
      symbology,
    },
  };
}

/**
 * Builds an `aggregatePointsToBoundaries` binding reusing `layer`'s saved
 * latitude and longitude columns. Use it in layer inspector tests that check
 * point aggregation pickers keep saved bindings while columns load or fail.
 */
export function makePointAggregationBindingFromLayer(
  layer: Readonly<MapLayer.Standard>,
): Extract<MapLayer.GeoBinding, { type: "aggregatePointsToBoundaries" }> {
  const points =
    layer.geoBinding?.type === "latLngColumns" ? layer.geoBinding : undefined;
  return {
    type: "aggregatePointsToBoundaries",
    points: {
      type: "latLngColumns",
      latitude: points?.latitude,
      longitude: points?.longitude,
    },
    boundary: {
      datasetId: uuid<Dataset.Id>(),
      geometryColumnId: uuid<DatasetColumn.Id>(),
      geometryEncoding: "wkt",
      keyColumnId: uuid<DatasetColumn.Id>(),
      displayNameColumnId: undefined,
      simplification: { tolerancePixels: 0.75 },
    },
    aggregation: {
      operation: "count",
      outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
    },
  };
}
