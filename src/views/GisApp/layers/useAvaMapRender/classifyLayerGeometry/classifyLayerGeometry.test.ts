import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import { classifyLayerGeometry } from "@/views/GisApp/layers/useAvaMapRender/classifyLayerGeometry/classifyLayerGeometry";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LayerGeometry } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";

function _makeColumn(
  options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
): QueryColumn.T {
  const { name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: duckDbType,
    dataType,
    detectedDataType: duckDbType,
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

function _makeGeometry(
  propertiesList: ReadonlyArray<Record<string, unknown>>,
): LayerGeometry {
  return {
    featureCollection: {
      type: "FeatureCollection",
      features: propertiesList.map((properties, index) => {
        return {
          type: "Feature",
          id: index,
          geometry: { type: "Point", coordinates: [index, index] },
          properties,
        };
      }),
    },
    drops: [],
    error: undefined,
  };
}

describe("classifyLayerGeometry categorical color", () => {
  it("trims string values, treats blank strings as noData, omits Other when count is 0, and falls back to raw value for blank labels", () => {
    const col = _makeColumn({ name: "facility_type" });
    const base = MapLayer.makeEmpty("Facilities");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [col] },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: col.id },
          categories: [
            { value: "Clinic", label: "", color: "#0072b2" },
            {
              value: "Hospital",
              label: " General hospital ",
              color: "#e69f00",
            },
          ],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const result = classifyLayerGeometry({
      layer,
      geometry: _makeGeometry([
        { facility_type: " Clinic " },
        { facility_type: "Hospital" },
        { facility_type: "   " },
        { facility_type: null },
        {},
      ]),
      hasQueryData: true,
    });

    const features = result.geometry.featureCollection.features;
    expect(features[0]?.properties?.__avandar_class_index).toBe(0);
    expect(features[1]?.properties?.__avandar_class_index).toBe(1);
    expect(features[2]?.properties?.__avandar_class_index).toBeUndefined();
    expect(features[3]?.properties?.__avandar_class_index).toBeUndefined();
    expect(features[4]?.properties?.__avandar_class_index).toBeUndefined();

    expect(result.legendUpdate?.entries).toEqual([
      { type: "value", color: "#0072b2", label: "Clinic", count: 1 },
      { type: "value", color: "#e69f00", label: "General hospital", count: 1 },
      { type: "noData", color: "#ced4da", label: "", count: 3 },
    ]);
  });

  it("includes Other with real count when unmatched values exist and skips empty placeholder categories", () => {
    const col = _makeColumn({ name: "facility_type" });
    const base = MapLayer.makeEmpty("Facilities");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [col] },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: col.id },
          categories: [
            { value: "Clinic", label: "", color: "#0072b2" },
            { value: "", label: "", color: "#f16913" },
          ],
          other: { color: "#969696", label: " Remaining " },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const result = classifyLayerGeometry({
      layer,
      geometry: _makeGeometry([
        { facility_type: "Clinic", point_count: 5 },
        { facility_type: "Lab", point_count: 3 },
        { facility_type: "Pharmacy" },
      ]),
      hasQueryData: true,
    });

    expect(result.legendUpdate?.entries).toEqual([
      { type: "value", color: "#0072b2", label: "Clinic", count: 1 },
      { type: "value", color: "#969696", label: "Remaining", count: 2 },
    ]);
  });

  it("matches JS numbers and booleans against string category values", () => {
    const col = _makeColumn({ name: "tier", dataType: "bigint" });
    const base = MapLayer.makeEmpty("Tiers");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [col] },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: col.id },
          categories: [
            { value: "1", label: "Tier 1", color: "#0072b2" },
            { value: "true", label: "Active", color: "#009e73" },
          ],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const result = classifyLayerGeometry({
      layer,
      geometry: _makeGeometry([{ tier: 1 }, { tier: true }]),
      hasQueryData: true,
    });

    expect(result.legendUpdate?.entries).toEqual([
      { type: "value", color: "#0072b2", label: "Tier 1", count: 1 },
      { type: "value", color: "#009e73", label: "Active", count: 1 },
    ]);
  });

  it("matches padded saved categories against trimmed feature values, and prefers the category value SQL computed, even when it is null", () => {
    const col = _makeColumn({ name: "facility_type" });
    const base = MapLayer.makeEmpty("Facilities");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [col] },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: col.id },
          categories: [{ value: " Clinic ", label: "", color: "#0072b2" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const categoryValueName = CategoryValueProperty.getNameFromLayer(layer)!;

    const result = classifyLayerGeometry({
      layer,
      geometry: _makeGeometry([
        { facility_type: "Clinic" },
        { facility_type: "Hospital", [categoryValueName]: "Clinic" },
        { facility_type: "Clinic", [categoryValueName]: null },
      ]),
      hasQueryData: true,
    });

    expect(
      result.geometry.featureCollection.features.map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 0, undefined]);
    expect(result.legendUpdate?.entries).toEqual([
      { type: "value", color: "#0072b2", label: "Clinic", count: 2 },
      { type: "noData", color: "#ced4da", label: "", count: 1 },
    ]);
  });

  it("reads the color column, not an unrelated source column named like a category value", () => {
    const countryColumn = _makeColumn({ name: "country" });
    const lookalikeColumn = _makeColumn({ name: "__avandar_category_value" });
    const base = MapLayer.makeEmpty("Offices");
    const layer: MapLayer.T = {
      ...base,
      source: {
        ...base.source,
        queryColumns: [countryColumn, lookalikeColumn],
      },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: countryColumn.id },
          categories: [
            { value: "USA", label: "", color: "#0072b2" },
            { value: "CAN", label: "", color: "#e69f00" },
          ],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const result = classifyLayerGeometry({
      layer,
      geometry: _makeGeometry([
        { country: "USA", __avandar_category_value: "CAN" },
        { country: "CAN", __avandar_category_value: "USA" },
      ]),
      hasQueryData: true,
    });

    expect(
      result.geometry.featureCollection.features.map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1]);
  });
});
