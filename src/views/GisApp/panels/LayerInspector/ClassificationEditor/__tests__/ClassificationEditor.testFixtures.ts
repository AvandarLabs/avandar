import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

type GraduatedColor = Extract<MapLayer.Color, { type: "graduated" }>;

/** Builds a dataset column for ClassificationEditor fixtures. */
export function createDatasetColumn(options: {
  name: string;
  dataType: "double" | "varchar";
  datasetId?: Dataset.Id;
}): DatasetColumn.T {
  const now = new Date().toISOString();
  const sqlType = options.dataType === "double" ? "DOUBLE" : "VARCHAR";
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: options.datasetId ?? uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name: options.name,
    originalName: options.name,
    originalDataType: sqlType,
    dataType: options.dataType,
    detectedDataType: sqlType,
    description: undefined,
    columnIdx: 0,
  });
}

/** Builds a query column for ClassificationEditor tests. */
export function createColumn(
  name: string,
  dataType: "double" | "varchar",
): QueryColumn.T {
  return QueryColumn.makeFromDatasetColumn(
    createDatasetColumn({ name, dataType }),
  );
}

/** Builds an area layer preconfigured with a 5-class graduated ramp. */
export function createGraduatedLayer(): MapLayer.T {
  const column = createColumn("Cases", "double");
  const layer = MapLayer.createArea("Districts");
  return {
    ...layer,
    source: { ...layer.source, queryColumns: [column] },
    symbology: {
      ...MapLayer.createDefaultFillSymbology(),
      color: {
        type: "graduated",
        value: { type: "queryColumn", column: column.id },
        ramp: ["#eff3ff", "#bdd7e7", "#6baed6", "#2171b5", "#08306b"],
        classLabels: [undefined, undefined, undefined, undefined, undefined],
        classification: { method: "quantile", classCount: 5 },
        normalization: undefined,
        noData: { color: "#ced4da", label: "" },
      },
    },
    legend: {
      ...layer.legend,
      breaks: [
        { lower: undefined, upper: 10 },
        { lower: 10, upper: undefined },
      ],
      entries: [
        { type: "value", color: "#eff3ff", label: "< 10", count: 4 },
        { type: "value", color: "#08306b", label: "≥ 10", count: 2 },
      ],
    },
  };
}

/** Builds an empty Schools layer with explicit query and source columns. */
export function withSourceColumns(options: {
  queryColumns: QueryColumn.T[];
  sourceColumns: QueryColumn.T[];
}): MapLayer.T {
  const layer = MapLayer.makeEmpty("Schools");
  return {
    ...layer,
    source: {
      ...layer.source,
      queryColumns: options.queryColumns,
      sourceColumns: options.sourceColumns,
    },
  };
}

/** Overrides fields on a graduated fill layer's color config. */
export function withGraduatedColor(
  layer: MapLayer.T,
  overrides: Partial<GraduatedColor>,
): MapLayer.T {
  if (
    layer.symbology.type !== "fill" ||
    layer.symbology.color.type !== "graduated"
  ) {
    throw new Error("Expected a graduated fill layer");
  }
  return {
    ...layer,
    symbology: {
      ...layer.symbology,
      color: { ...layer.symbology.color, ...overrides },
    },
  };
}
