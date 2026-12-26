import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";
import { createDataset } from "$/models/AvaMap/MapLayer/MapLayerModule/__tests__/MapLayerModule.fixtures.ts";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";

function _createTextColumn(name: string): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
}

describe("MapLayer.toPropertyColumnNames classified color retention", () => {
  it("carries a categorical color column when the popup excludes it", () => {
    const dataset = createDataset();
    const name = QueryColumn.makeFromDatasetColumn(_createTextColumn("name"));
    const facilityType = QueryColumn.makeFromDatasetColumn(
      _createTextColumn("facility_type"),
    );
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Facilities"),
      source: {
        ...MapLayer.makeEmpty("Facilities").source,
        dataSource: dataset,
        queryColumns: [name, facilityType],
      },
      sensitivity: { mode: "jitter", radiusMeters: 500 },
      popup: { columnIds: [name.id], action: undefined },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    expect(MapLayer.toPropertyColumnNames(layer)).toEqual([
      QueryColumn.getDerivedColumnName(name),
      QueryColumn.getDerivedColumnName(facilityType),
    ]);
  });

  it("carries a graduated color column when the popup excludes it", () => {
    const dataset = createDataset();
    const name = QueryColumn.makeFromDatasetColumn(_createTextColumn("name"));
    const cases = QueryColumn.makeFromDatasetColumn(_createTextColumn("cases"));
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Cases"),
      source: {
        ...MapLayer.makeEmpty("Cases").source,
        dataSource: dataset,
        queryColumns: [name, cases],
      },
      popup: { columnIds: [name.id], action: undefined },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "graduated",
          value: { type: "queryColumn", column: cases.id },
          ramp: ["#eff3ff", "#08519c"],
          classification: { method: "quantile", classCount: 2 },
          normalization: undefined,
          noData: { color: "#ced4da", label: "" },
          classLabels: [undefined, undefined],
        },
      },
    };

    expect(MapLayer.toPropertyColumnNames(layer)).toEqual([
      QueryColumn.getDerivedColumnName(name),
      QueryColumn.getDerivedColumnName(cases),
    ]);
  });

  it("carries both disputed and categorical color columns without duplicates", () => {
    const dataset = createDataset();
    const name = QueryColumn.makeFromDatasetColumn(_createTextColumn("name"));
    const status = QueryColumn.makeFromDatasetColumn(
      _createTextColumn("status"),
    );
    const category = QueryColumn.makeFromDatasetColumn(
      _createTextColumn("category"),
    );
    const layer: MapLayer.T = {
      ...MapLayer.createArea("Admin 1"),
      source: {
        ...MapLayer.createArea("Admin 1").source,
        dataSource: dataset,
        queryColumns: [name, status, category],
      },
      popup: { columnIds: [name.id, category.id], action: undefined },
      disputedStatusColumn: { type: "queryColumn", column: status.id },
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: category.id },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    expect(MapLayer.toPropertyColumnNames(layer)).toEqual([
      QueryColumn.getDerivedColumnName(name),
      QueryColumn.getDerivedColumnName(category),
      QueryColumn.getDerivedColumnName(status),
    ]);
  });

  it("leaves popup columns unchanged for areaAggregation color and heatmap symbology", () => {
    const dataset = createDataset();
    const name = QueryColumn.makeFromDatasetColumn(_createTextColumn("name"));
    const areaLayer: MapLayer.T = {
      ...MapLayer.createArea("Admin 1"),
      source: {
        ...MapLayer.createArea("Admin 1").source,
        dataSource: dataset,
        queryColumns: [name],
      },
      popup: { columnIds: [name.id], action: undefined },
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: {
          type: "categorical",
          value: {
            type: "areaAggregation",
            outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
          },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const heatmapLayer: MapLayer.T = {
      ...MapLayer.makeEmpty("Density"),
      source: {
        ...MapLayer.makeEmpty("Density").source,
        dataSource: dataset,
        queryColumns: [name],
      },
      popup: { columnIds: [name.id], action: undefined },
      symbology: {
        type: "heatmap",
        radiusPx: MapLayer.defaultHeatmapRadiusPx,
        weight: undefined,
        ramp: MapLayer.defaultHeatmapRamp,
      },
    };

    expect(MapLayer.toPropertyColumnNames(areaLayer)).toEqual([
      QueryColumn.getDerivedColumnName(name),
    ]);
    expect(MapLayer.toPropertyColumnNames(heatmapLayer)).toEqual([
      QueryColumn.getDerivedColumnName(name),
    ]);
  });
});
