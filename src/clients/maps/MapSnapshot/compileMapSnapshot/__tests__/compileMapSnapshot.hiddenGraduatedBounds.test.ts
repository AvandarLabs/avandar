import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { makeColorExpressionFromColor } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeColorExpressionFromColor";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  compileTestSnapshot,
  getFeatures,
  mockDuckDb,
} from "./compileMapSnapshot.testHelpers";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

const NAME_COLUMN = createTextQueryColumn("facility_name");
const TEXT_CODE_COLUMN = createTextQueryColumn("code");
const CODE_COLUMN = {
  ...TEXT_CODE_COLUMN,
  baseColumn: { ...TEXT_CODE_COLUMN.baseColumn, dataType: "double" },
} as QueryColumn.T;

const ROWS = [
  { lat: 5, lon: 5, facility_name: "Clinic 0", code: 1.5 },
  { lat: 35, lon: 65, facility_name: "Clinic 1", code: 7.125 },
  { lat: 40, lon: 70, facility_name: "Clinic 2", code: 40.25 },
];

/** Each way to cut `code` into three classes, and the bounds it gives. */
const CLASSIFICATIONS: ReadonlyArray<{
  method: string;
  classification: MapLayer.Classification;
  bounds: readonly string[];
  classIndexes: readonly number[];
}> = [
  {
    method: "quantile",
    classification: { method: "quantile", classCount: 3 },
    bounds: ["7.125", "40.25"],
    classIndexes: [0, 1, 2],
  },
  {
    method: "equal interval",
    classification: { method: "equalInterval", classCount: 3 },
    bounds: ["14.41", "27.33"],
    classIndexes: [0, 0, 2],
  },
  {
    // The inspector's Manual method starts from the bounds it replaces.
    method: "manual",
    classification: { method: "manual", breaks: [7.125, 40.25] },
    bounds: ["7.125", "40.25"],
    classIndexes: [0, 1, 2],
  },
];

function _createColor(classification: MapLayer.Classification): MapLayer.Color {
  return {
    type: "graduated",
    value: { type: "queryColumn", column: CODE_COLUMN.id },
    ramp: ["#eff3ff", "#6baed6", "#08519c"],
    classification,
    normalization: undefined,
    noData: { color: "#ced4da", label: "" },
    classLabels: [undefined, undefined, "40.25 and up"],
  };
}

/** A point layer colored by `code`, in three classes. */
function _createCodeColoredLayer(
  options: Readonly<{
    classification: MapLayer.Classification;
    popupColumnIds: readonly QueryColumn.Id[];
    legendPosition: MapLayer.Legend["position"];
  }>,
): MapLayer.T {
  const base = createQueryableLayer();
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, NAME_COLUMN, CODE_COLUMN],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: _createColor(options.classification),
    },
    legend: { ...base.legend, position: options.legendPosition },
    popup: { columnIds: options.popupColumnIds, action: undefined },
  };
}

/** Publishes `layer` and reads it back from the file the public page loads. */
async function _publishAndRead(
  layer: MapLayer.T,
): Promise<{ fileText: string; stored: MapSnapshot }> {
  const fileText = MapSnapshotJson.toJson(
    await compileTestSnapshot(compileMapSnapshot, [layer]),
  );
  return { fileText, stored: MapSnapshotJson.fromJson(fileText) };
}

function _getStoredColor(snapshot: MapSnapshot): MapLayer.Color {
  const { symbology } = snapshot.config.layers[0]!;
  if (symbology.type !== "circle") {
    throw new Error("Expected the published layer to draw circles");
  }
  return symbology.color;
}

describe("compileMapSnapshot with a graduated column", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it.each(CLASSIFICATIONS)(
    "publishes no value or $method bound when the popup and legend are both hidden",
    async ({ classification, bounds }) => {
      const { fileText } = await _publishAndRead(
        _createCodeColoredLayer({
          classification,
          popupColumnIds: [NAME_COLUMN.id],
          legendPosition: "hidden",
        }),
      );

      expect(fileText).toContain("Clinic 1");
      [...ROWS.map(prop("code")).map(String), ...bounds].forEach((value) => {
        expect(fileText).not.toContain(value);
      });
    },
  );

  it.each(CLASSIFICATIONS)(
    "draws each point in its $method class when the popup and legend are both hidden",
    async ({ classification, classIndexes }) => {
      const { stored } = await _publishAndRead(
        _createCodeColoredLayer({
          classification,
          popupColumnIds: [NAME_COLUMN.id],
          legendPosition: "hidden",
        }),
      );

      expect(
        getFeatures(stored).map((feature) => {
          return feature.properties?.__avandar_class_index;
        }),
      ).toEqual(classIndexes);
      expect(makeColorExpressionFromColor(_getStoredColor(stored))).toEqual(
        makeColorExpressionFromColor(_createColor(classification)),
      );
    },
  );

  it.each([
    {
      condition: "the legend is visible",
      popupColumnIds: [NAME_COLUMN.id],
      legendPosition: "bottomLeft",
    },
    {
      condition: "the popup shows the column",
      popupColumnIds: [NAME_COLUMN.id, CODE_COLUMN.id],
      legendPosition: "hidden",
    },
  ] as const)(
    "keeps the class bounds when $condition",
    async ({ popupColumnIds, legendPosition }) => {
      const classification: MapLayer.Classification = {
        method: "manual",
        breaks: [7.125, 40.25],
      };
      const { stored } = await _publishAndRead(
        _createCodeColoredLayer({
          classification,
          popupColumnIds,
          legendPosition,
        }),
      );

      const { legend } = stored.config.layers[0]!;
      expect(_getStoredColor(stored)).toEqual(_createColor(classification));
      expect(legend.breaks).toEqual([
        { upper: 7.125 },
        { lower: 7.125, upper: 40.25 },
        { lower: 40.25 },
      ]);
      expect(legend.entries.map(prop("label"))).toEqual([
        "< 7.125",
        "7.125 to 40.25",
        "40.25 and up",
      ]);
    },
  );
});
