import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { createPublicMapConfigFromMapConfig } from "@/clients/maps/MapSnapshot/createPublicMapConfigFromMapConfig/createPublicMapConfigFromMapConfig";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { prop } from "@avandar/utils";

function _createConfig(layers: readonly MapLayer.T[]): AvaMapConfig.T {
  return layers.reduce((config, layer) => {
    return AvaMapConfig.withLayerAdded({ config, layer });
  }, AvaMapConfig.makeEmpty());
}

describe("createPublicMapConfigFromMapConfig", () => {
  it("drops each layer's data source and filters but keeps its column names", () => {
    const layer = createQueryableLayer();

    const publicLayer = createPublicMapConfigFromMapConfig({
      config: _createConfig([layer]),
      publishedLayerIds: new Set([layer.id]),
    }).layers[0]!;

    expect(publicLayer.source.dataSource).toBeUndefined();
    expect(publicLayer.source.filters).toEqual(
      StructuredQuery.makeEmpty().filters,
    );
    expect(
      publicLayer.source.queryColumns.map(QueryColumn.getDerivedColumnName),
    ).toEqual(layer.source.queryColumns.map(QueryColumn.getDerivedColumnName));
    expect(publicLayer.geoBinding).toEqual(layer.geoBinding);
  });

  it("keeps only the published layers", () => {
    const published = createQueryableLayer();
    const hidden = { ...createQueryableLayer(), isVisible: false };

    const publicConfig = createPublicMapConfigFromMapConfig({
      config: _createConfig([hidden, published]),
      publishedLayerIds: new Set([published.id]),
    });

    expect(
      publicConfig.layers.map(prop("id")),
    ).toEqual([published.id]);
  });

  it("drops the dataset column metadata behind each query column", () => {
    const layer = createQueryableLayer();

    const publicLayer = createPublicMapConfigFromMapConfig({
      config: _createConfig([layer]),
      publishedLayerIds: new Set([layer.id]),
    }).layers[0]!;

    publicLayer.source.queryColumns.forEach((column) => {
      expect(Object.keys(column.baseColumn).sort()).toEqual([
        "__type",
        "dataType",
        "name",
      ]);
    });
  });

  it("keeps a displaced layer's mode without its radius", () => {
    const layer = MapLayer.withSensitivity(createQueryableLayer(), {
      mode: "jitter",
      radiusMeters: 750,
    });

    const publicLayer = createPublicMapConfigFromMapConfig({
      config: _createConfig([layer]),
      publishedLayerIds: new Set([layer.id]),
    }).layers[0]!;

    expect(publicLayer.sensitivity).toEqual({
      mode: "jitter",
      radiusMeters: 0,
    });
  });

  it("replaces the category values of a color column the popup leaves out with class numbers", () => {
    const base = createQueryableLayer();
    const [shownColumn, colorColumn] = base.source.queryColumns;
    const color = {
      type: "categorical",
      value: { type: "queryColumn", column: colorColumn!.id },
      categories: [
        { value: "999 Private Road", color: "#0072b2", label: "Shelter 3" },
        { value: " ", color: "#e69f00", label: "" },
      ],
      other: { color: "#969696", label: "Other" },
      noData: { color: "#ced4da", label: "" },
    } as const;
    const layer: MapLayer.T = {
      ...base,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color,
      },
      popup: { columnIds: [shownColumn!.id], action: undefined },
    };
    const config = _createConfig([layer]);

    const publicConfig = createPublicMapConfigFromMapConfig({
      config,
      publishedLayerIds: new Set([layer.id]),
    });

    expect(publicConfig.layers[0]!.symbology).toMatchObject({
      color: {
        ...color,
        categories: [
          { value: "class-0", color: "#0072b2", label: "Shelter 3" },
          { value: "class-1", color: "#e69f00", label: "" },
        ],
      },
    });
    expect(config.layers[0]!.symbology).toMatchObject({ color });
  });

  it.each([{ popup: "listed" }, { popup: "all" }])(
    "replaces the category values of a color column the query no longer reads with class numbers when the popup fields are $popup",
    ({ popup }) => {
      const base = createQueryableLayer();
      const [shownColumn, colorColumn] = base.source.queryColumns;
      const layer: MapLayer.T = {
        ...base,
        source: { ...base.source, queryColumns: [shownColumn!] },
        symbology: {
          type: "circle",
          radius: MapLayer.defaultSymbolRadius,
          stroke: { width: 1, color: "#ffffff" },
          color: {
            type: "categorical",
            value: { type: "queryColumn", column: colorColumn!.id },
            categories: [
              { value: "1 Main St", color: "#0072b2", label: "" },
              { value: "999 Private Road", color: "#e69f00", label: "" },
            ],
            other: { color: "#969696", label: "Other" },
            noData: { color: "#ced4da", label: "" },
          },
        },
        popup: {
          columnIds: popup === "all" ? "all" : [shownColumn!.id],
          action: undefined,
        },
      };

      const publicConfig = createPublicMapConfigFromMapConfig({
        config: _createConfig([layer]),
        publishedLayerIds: new Set([layer.id]),
      });

      expect(publicConfig.layers[0]!.symbology).toMatchObject({
        color: { categories: [{ value: "class-0" }, { value: "class-1" }] },
      });
    },
  );

  it("replaces the manual breaks of a hidden color column and legend with class numbers", () => {
    const base = createQueryableLayer();
    const [shownColumn, colorColumn] = base.source.queryColumns;
    const color = {
      type: "graduated",
      value: { type: "queryColumn", column: colorColumn!.id },
      ramp: ["#eff3ff", "#6baed6", "#08519c"],
      classification: { method: "manual", breaks: [7.125, 40.25] },
      normalization: undefined,
      noData: { color: "#ced4da", label: "" },
      classLabels: ["Below 7.125", undefined, undefined],
    } as const;
    const layer: MapLayer.T = {
      ...base,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color,
      },
      legend: { ...base.legend, position: "hidden" },
      popup: { columnIds: [shownColumn!.id], action: undefined },
    };
    const config = _createConfig([layer]);

    const publicConfig = createPublicMapConfigFromMapConfig({
      config,
      publishedLayerIds: new Set([layer.id]),
    });

    expect(publicConfig.layers[0]!.symbology).toMatchObject({
      color: {
        ...color,
        classification: { method: "manual", breaks: [0, 1] },
        classLabels: [undefined, undefined, undefined],
      },
    });
    expect(config.layers[0]!.symbology).toMatchObject({ color });
  });
});
