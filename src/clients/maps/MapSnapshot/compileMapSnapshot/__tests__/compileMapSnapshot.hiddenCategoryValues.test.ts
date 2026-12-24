import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { makeColorExpressionFromColor } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeColorExpressionFromColor";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  getFeatures,
  getStoredColor,
  JITTER,
  mockDuckDb,
  publishAndRead,
} from "./compileMapSnapshot.testHelpers";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

const NAME_COLUMN = createTextQueryColumn("facility_name");
const ADDRESS_COLUMN = createTextQueryColumn("address");

const ROWS = [
  { lat: 5, lon: 5, facility_name: "Clinic 0", address: "1 Main St" },
  { lat: 35, lon: 65, facility_name: "Clinic 1", address: "999 Private Road" },
  { lat: 40, lon: 70, facility_name: "Clinic 2", address: "5 Unlisted Way" },
];

/** Categories for a public address and for one the author renamed. */
const COLOR: MapLayer.Color = {
  type: "categorical",
  value: { type: "queryColumn", column: ADDRESS_COLUMN.id },
  categories: [
    { value: "1 Main St", color: "#0072b2", label: "" },
    { value: "999 Private Road", color: "#e69f00", label: "Shelter 3" },
  ],
  other: { color: "#969696", label: "Other" },
  noData: { color: "#ced4da", label: "" },
};

/** `COLOR` with the one address outside its categories typed as Other. */
const COLOR_WITH_ADDRESS_AS_OTHER: MapLayer.Color = {
  ...COLOR,
  other: { ...COLOR.other, label: "5 Unlisted Way" },
};

/** A displaced point layer colored by `address`. */
function _createAddressColoredLayer(
  popupColumnIds: MapLayer.T["popup"]["columnIds"],
): MapLayer.T {
  const base = createQueryableLayer();
  return MapLayer.withSensitivity(
    {
      ...base,
      source: {
        ...base.source,
        queryColumns: [
          ...base.source.queryColumns,
          NAME_COLUMN,
          ADDRESS_COLUMN,
        ],
      },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: COLOR,
      },
      popup: { columnIds: popupColumnIds, action: undefined },
    },
    JITTER,
  );
}

function _withHiddenLegend(layer: MapLayer.T): MapLayer.T {
  return MapLayerUpdates.withLegend({ layer, legend: { position: "hidden" } });
}

/** A hidden-legend layer whose Other label is the address `COLOR` omits. */
function _createHiddenLegendAddressOtherLayer(): MapLayer.T {
  return _withHiddenLegend(
    MapLayerUpdates.withLayerColor({
      layer: _createAddressColoredLayer([NAME_COLUMN.id]),
      color: COLOR_WITH_ADDRESS_AS_OTHER,
    }),
  );
}

describe("compileMapSnapshot with a categorical column its popup leaves out", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it("publishes no trace of a renamed category's value", async () => {
    const { fileText } = await publishAndRead(
      compileMapSnapshot,
      _createAddressColoredLayer([NAME_COLUMN.id]),
    );

    expect(fileText).toContain("Shelter 3");
    expect(fileText).not.toContain("999 Private Road");
    expect(fileText).not.toContain("5 Unlisted Way");
  });

  it("draws and labels each point the way the editable map does", async () => {
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _createAddressColoredLayer([NAME_COLUMN.id]),
    );

    expect(
      getFeatures(stored).map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1, 2]);
    expect(makeColorExpressionFromColor(getStoredColor(stored))).toEqual(
      makeColorExpressionFromColor(COLOR),
    );
    expect(stored.config.layers[0]!.legend.entries).toEqual([
      { type: "value", color: "#0072b2", label: "1 Main St", count: 1 },
      { type: "value", color: "#e69f00", label: "Shelter 3", count: 1 },
      { type: "value", color: "#969696", label: "Other", count: 1 },
    ]);
  });

  it("publishes no address when the layer's legend is hidden", async () => {
    const { fileText } = await publishAndRead(
      compileMapSnapshot,
      _withHiddenLegend(
        MapLayerUpdates.withLayerColor({
          layer: _createAddressColoredLayer([NAME_COLUMN.id]),
          color: {
            ...COLOR,
            categories: [
              { value: "1 Main St", color: "#0072b2", label: "" },
              {
                value: "999 Private Road",
                color: "#e69f00",
                label: "999 Private Road",
              },
            ],
          },
        }),
      ),
    );

    expect(fileText).toContain("Clinic 1");
    ROWS.map(prop("address")).forEach((address) => {
      expect(fileText).not.toContain(address);
    });
  });

  it("draws each point the way the editable map does when the legend is hidden", async () => {
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _withHiddenLegend(_createAddressColoredLayer([NAME_COLUMN.id])),
    );

    expect(
      getFeatures(stored).map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1, 2]);
    expect(makeColorExpressionFromColor(getStoredColor(stored))).toEqual(
      makeColorExpressionFromColor(COLOR),
    );
  });

  it("publishes no address typed as the Other label when the legend is hidden", async () => {
    const { fileText } = await publishAndRead(
      compileMapSnapshot,
      _createHiddenLegendAddressOtherLayer(),
    );

    ROWS.map(prop("address")).forEach((address) => {
      expect(fileText).not.toContain(address);
    });
  });

  it("draws each point the way the editable map does when a hidden legend's Other label is an address", async () => {
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _createHiddenLegendAddressOtherLayer(),
    );

    expect(
      getFeatures(stored).map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1, 2]);
    expect(makeColorExpressionFromColor(getStoredColor(stored))).toEqual(
      makeColorExpressionFromColor(COLOR_WITH_ADDRESS_AS_OTHER),
    );
  });

  it("leaves the editable layer's color unchanged when a hidden legend's Other label is an address", async () => {
    const layer = _createHiddenLegendAddressOtherLayer();

    await publishAndRead(compileMapSnapshot, layer);

    expect(layer.symbology).toMatchObject({
      color: COLOR_WITH_ADDRESS_AS_OTHER,
    });
  });

  it.each([
    {
      condition: "the legend is visible",
      popupColumnIds: [NAME_COLUMN.id],
      legendPosition: "bottomLeft",
    },
    {
      condition: "the popup shows the column",
      popupColumnIds: [NAME_COLUMN.id, ADDRESS_COLUMN.id],
      legendPosition: "hidden",
    },
  ] as const)(
    "keeps the Other label when $condition",
    async ({ popupColumnIds, legendPosition }) => {
      const { stored } = await publishAndRead(
        compileMapSnapshot,
        MapLayerUpdates.withLegend({
          layer: MapLayerUpdates.withLayerColor({
            layer: _createAddressColoredLayer(popupColumnIds),
            color: COLOR_WITH_ADDRESS_AS_OTHER,
          }),
          legend: { position: legendPosition },
        }),
      );

      expect(getStoredColor(stored)).toMatchObject({
        other: { color: "#969696", label: "5 Unlisted Way" },
      });
      expect(stored.config.layers[0]!.legend.entries.at(-1)).toEqual({
        type: "value",
        color: "#969696",
        label: "5 Unlisted Way",
        count: 1,
      });
    },
  );

  it("keeps a hidden legend's rows when the popup shows the column", async () => {
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _withHiddenLegend(
        _createAddressColoredLayer([NAME_COLUMN.id, ADDRESS_COLUMN.id]),
      ),
    );

    expect(getStoredColor(stored)).toEqual(COLOR);
    expect(stored.config.layers[0]!.legend.entries.map(prop("label"))).toEqual([
      "1 Main St",
      "Shelter 3",
      "Other",
    ]);
  });

  it.each([
    { popup: "all", popupColumnIds: "all" as const },
    { popup: "listed", popupColumnIds: [NAME_COLUMN.id, ADDRESS_COLUMN.id] },
  ])(
    "publishes the category values when the popup fields are $popup",
    async ({ popupColumnIds }) => {
      const { stored } = await publishAndRead(
        compileMapSnapshot,
        _createAddressColoredLayer(popupColumnIds),
      );

      expect(getStoredColor(stored)).toEqual(COLOR);
      expect(getFeatures(stored).map(prop("properties"))).toMatchObject([
        { address: "1 Main St" },
        { address: "999 Private Road" },
        { address: "5 Unlisted Way" },
      ]);
    },
  );
});
