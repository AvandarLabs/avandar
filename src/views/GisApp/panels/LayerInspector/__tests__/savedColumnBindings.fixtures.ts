import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

type PointAggregationBinding = Extract<
  MapLayer.GeoBinding,
  { type: "aggregatePointsToBoundaries" }
>;

type ProportionalSymbology = Extract<
  MapLayer.Symbology,
  { type: "proportionalSymbol" }
>;

type BoundPointLayer = {
  layer: MapLayer.Standard;
  dataset: Dataset.T;
  datasetColumns: DatasetColumn.T[];
  symbology: ProportionalSymbology;
};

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

/** A numeric dataset column named `name`, in the dataset `datasetId`. */
export function createNumericColumn(options: {
  name: string;
  datasetId: Dataset.Id;
}): DatasetColumn.T {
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
export function createBoundPointLayer(): BoundPointLayer {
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

/** A point aggregation over `layer`'s latitude and longitude columns. */
export function createPointAggregationBinding(
  layer: MapLayer.Standard,
): PointAggregationBinding {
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
