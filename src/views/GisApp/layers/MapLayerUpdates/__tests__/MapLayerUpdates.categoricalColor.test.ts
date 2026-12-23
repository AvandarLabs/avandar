import { Model } from "@avandar/models";
import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

type CategoricalLayerFixture = {
  layer: MapLayer.T;
  lat: QueryColumn.T;
  lng: QueryColumn.T;
  facilityType: QueryColumn.T;
  district: QueryColumn.T;
};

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

function _makeCategoricalLayer(): CategoricalLayerFixture {
  const lat = _makeColumn({ name: "latitude", dataType: "double" });
  const lng = _makeColumn({ name: "longitude", dataType: "double" });
  const facilityType = _makeColumn({ name: "facility_type" });
  const district = _makeColumn({ name: "district" });
  const base = MapLayer.makeEmpty("Facilities");
  const layer: MapLayer.T = {
    ...base,
    geoBinding: {
      type: "latLngColumns",
      latitude: lat.id,
      longitude: lng.id,
    },
    source: {
      ...base.source,
      queryColumns: [lat, lng, facilityType],
      sourceColumns: [lat, lng, facilityType, district],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: facilityType.id },
        categories: [
          { value: "Clinic", color: "#0072b2", label: "" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
        other: { color: "#969696", label: "Remaining" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  };
  return { layer, lat, lng, facilityType, district };
}

describe("MapLayerUpdates categorical color helpers", () => {
  it("switches categorical column, adds it to queryColumns, clears categories, and preserves geoBinding", () => {
    const { layer, lat, lng, district } = _makeCategoricalLayer();

    const updated = MapLayerUpdates.withCategoryColumn({
      layer,
      column: district,
    });

    expect(updated.geoBinding).toEqual(layer.geoBinding);
    expect(updated.source.queryColumns.map(prop("id"))).toEqual([
      lat.id,
      lng.id,
      layer.source.queryColumns[2]!.id,
      district.id,
    ]);
    expect(updated.symbology).toMatchObject({
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: district.id },
        categories: [],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    });
  });

  it("returns the same layer reference when switching to the already-active categorical column", () => {
    const { layer, facilityType } = _makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryColumn({ layer, column: facilityType }),
    ).toBe(layer);
  });

  it("replaces categories and preserves reference identity when unchanged", () => {
    const { layer } = _makeCategoricalLayer();
    const sameCategories = [
      { value: "Clinic", color: "#0072b2", label: "" },
      { value: "Hospital", color: "#e69f00", label: "General hospital" },
    ];
    expect(
      MapLayerUpdates.withCategories({ layer, categories: sameCategories }),
    ).toBe(layer);

    const nextCategories = [
      { value: "Clinic", color: "#0072b2", label: "" },
      { value: "Lab", color: "#009e73", label: "" },
    ];
    const updated = MapLayerUpdates.withCategories({
      layer,
      categories: nextCategories,
    });
    expect(updated.symbology).toMatchObject({
      color: { categories: nextCategories },
    });
  });

  it("updates a single category color or label without mutating its raw value", () => {
    const { layer } = _makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryColor({
        layer,
        categoryIndex: 0,
        color: "#0072b2",
      }),
    ).toBe(layer);
    expect(
      MapLayerUpdates.withCategoryColor({
        layer,
        categoryIndex: 99,
        color: "#d55e00",
      }),
    ).toBe(layer);

    const recolored = MapLayerUpdates.withCategoryColor({
      layer,
      categoryIndex: 0,
      color: "#d55e00",
    });
    expect(recolored.symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", color: "#d55e00", label: "" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
      },
    });

    const relabeled = MapLayerUpdates.withCategoryLabel({
      layer: recolored,
      categoryIndex: 0,
      label: "Health clinic",
    });
    expect(relabeled.symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", color: "#d55e00", label: "Health clinic" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
      },
    });
  });

  it("updates Other color and label with reference stability", () => {
    const { layer } = _makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryOtherColor({ layer, color: "#969696" }),
    ).toBe(layer);
    expect(
      MapLayerUpdates.withCategoryOtherLabel({ layer, label: "Remaining" }),
    ).toBe(layer);

    const updated = MapLayerUpdates.withCategoryOtherLabel({
      layer: MapLayerUpdates.withCategoryOtherColor({
        layer,
        color: "#486581",
      }),
      label: "All other sites",
    });
    expect(updated.symbology).toMatchObject({
      color: { other: { color: "#486581", label: "All other sites" } },
    });
  });
});
