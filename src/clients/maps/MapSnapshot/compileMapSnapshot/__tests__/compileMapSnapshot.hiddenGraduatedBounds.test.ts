import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import {
  createFeature,
  createGeometryLayer,
  createTextQueryColumn,
  UNIT_CELL,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { makeColorExpressionFromColor } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeColorExpressionFromColor";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  getFeatures,
  getStoredColor,
  mockDuckDb,
  publishAndRead,
} from "./compileMapSnapshot.testHelpers";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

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

/** Labels that name each class without its bounds. */
const NAMED_CLASS_LABELS = ["Low", "Mid", "High"];

const STROKE = { width: 1, color: "#ffffff" };

/** A line layer's and a polygon layer's shape and paint. */
const SHAPES: ReadonlyArray<{
  family: "line" | "polygon";
  geometry: GeoJSON.Geometry;
  createSymbology: (color: MapLayer.Color) => MapLayer.Symbology;
}> = [
  {
    family: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [0, 0],
        [1, 1],
      ],
    },
    createSymbology: (color) => {
      return { type: "line", color, stroke: STROKE };
    },
  },
  {
    family: "polygon",
    geometry: UNIT_CELL,
    createSymbology: (color) => {
      return { type: "fill", color, stroke: STROKE, opacity: 0.5 };
    },
  },
];

function _createColor({
  classification,
  classLabels = [undefined, undefined, "40.25 and up"],
}: Readonly<{
  classification: MapLayer.Classification;
  classLabels?: ReadonlyArray<string | undefined>;
}>): MapLayer.Color {
  return {
    type: "graduated",
    value: { type: "queryColumn", column: CODE_COLUMN.id },
    ramp: ["#eff3ff", "#6baed6", "#08519c"],
    classification,
    normalization: undefined,
    noData: { color: "#ced4da", label: "" },
    classLabels,
  };
}

/** A point layer colored by `code`, in three classes. */
function _createCodeColoredLayer(
  options: Readonly<{
    classification: MapLayer.Classification;
    popupColumnIds: readonly QueryColumn.Id[];
    legendPosition: MapLayer.Legend["position"];
    classLabels?: ReadonlyArray<string | undefined>;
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
      stroke: STROKE,
      color: _createColor({
        classification: options.classification,
        classLabels: options.classLabels,
      }),
    },
    legend: { ...base.legend, position: options.legendPosition },
    popup: { columnIds: options.popupColumnIds, action: undefined },
  };
}

/** A point layer colored by `code` whose visible legend names its classes. */
function _createNamedClassLayer(
  classification: MapLayer.Classification,
): MapLayer.T {
  return _createCodeColoredLayer({
    classification,
    popupColumnIds: [NAME_COLUMN.id],
    legendPosition: "bottomLeft",
    classLabels: NAMED_CLASS_LABELS,
  });
}

/** Publishes `ROWS` as a `family` layer with the `code` classes named. */
async function _publishNamedShapeLayer({
  family,
  geometry,
  createSymbology,
}: (typeof SHAPES)[number]) {
  mockDuckDb(runQueryMock, {
    features: ROWS.map(({ facility_name, code }) => {
      return createFeature(geometry, { facility_name, code });
    }),
  });
  const base = createGeometryLayer({
    family,
    sensitivity: { mode: "exact" },
  });
  const layer = {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, NAME_COLUMN, CODE_COLUMN],
    },
    symbology: createSymbology(
      _createColor({
        classification: { method: "quantile", classCount: 3 },
        classLabels: NAMED_CLASS_LABELS,
      }),
    ),
    popup: { columnIds: [NAME_COLUMN.id], action: undefined },
  } as MapLayer.T;

  return publishAndRead(compileMapSnapshot, layer);
}

describe("compileMapSnapshot with a graduated column", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it.each(CLASSIFICATIONS)(
    "publishes no value or $method bound when the popup and legend are both hidden",
    async ({ classification, bounds }) => {
      const { fileText } = await publishAndRead(
        compileMapSnapshot,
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
      const { stored } = await publishAndRead(
        compileMapSnapshot,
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
      expect(makeColorExpressionFromColor(getStoredColor(stored))).toEqual(
        makeColorExpressionFromColor(_createColor({ classification })),
      );
    },
  );

  it.each(CLASSIFICATIONS)(
    "publishes no value or $method bound when a visible legend names its classes",
    async ({ classification, bounds }) => {
      const { fileText } = await publishAndRead(
        compileMapSnapshot,
        _createNamedClassLayer(classification),
      );

      [...ROWS.map(prop("code")).map(String), ...bounds].forEach((value) => {
        expect(fileText).not.toContain(value);
      });
    },
  );

  it.each(CLASSIFICATIONS)(
    "draws each point in its $method class when a visible legend names its classes",
    async ({ classification, classIndexes }) => {
      const { stored } = await publishAndRead(
        compileMapSnapshot,
        _createNamedClassLayer(classification),
      );

      expect(
        getFeatures(stored).map((feature) => {
          return feature.properties?.__avandar_class_index;
        }),
      ).toEqual(classIndexes);
      expect(makeColorExpressionFromColor(getStoredColor(stored))).toEqual(
        makeColorExpressionFromColor(_createColor({ classification })),
      );
    },
  );

  it.each(CLASSIFICATIONS)(
    "keeps each $method class's name as its legend label when a visible legend names its classes",
    async ({ classification }) => {
      const { stored } = await publishAndRead(
        compileMapSnapshot,
        _createNamedClassLayer(classification),
      );

      expect(
        stored.config.layers[0]!.legend.entries.map(prop("label")),
      ).toEqual(NAMED_CLASS_LABELS);
    },
  );

  it.each(SHAPES)(
    "publishes no bound of a $family layer when a visible legend names its classes",
    async (shape) => {
      const { fileText } = await _publishNamedShapeLayer(shape);

      expect(fileText).not.toContain("7.125");
      expect(fileText).not.toContain("40.25");
    },
  );

  it.each(SHAPES)(
    "keeps each class's name as its legend label on a $family layer when a visible legend names its classes",
    async (shape) => {
      const { stored } = await _publishNamedShapeLayer(shape);

      expect(
        stored.config.layers[0]!.legend.entries.map(prop("label")),
      ).toEqual(NAMED_CLASS_LABELS);
    },
  );

  it.each(SHAPES)(
    "publishes each $family feature with only its facility name and class index when a visible legend names its classes",
    async (shape) => {
      const { stored } = await _publishNamedShapeLayer(shape);

      expect(getFeatures(stored).map(prop("properties"))).toEqual([
        { facility_name: "Clinic 0", __avandar_class_index: 0 },
        { facility_name: "Clinic 1", __avandar_class_index: 1 },
        { facility_name: "Clinic 2", __avandar_class_index: 2 },
      ]);
    },
  );

  it("keeps the ranges a visible legend shows as its labels", async () => {
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _createCodeColoredLayer({
        classification: { method: "manual", breaks: [7.125, 40.25] },
        popupColumnIds: [NAME_COLUMN.id],
        legendPosition: "bottomLeft",
      }),
    );

    const { legend } = stored.config.layers[0]!;
    expect(getStoredColor(stored)).toEqual(
      _createColor({ classification: { method: "manual", breaks: [0, 1] } }),
    );
    expect(legend.breaks).toEqual([]);
    expect(legend.entries).toEqual([
      { type: "value", color: "#eff3ff", label: "< 7.125", count: 1 },
      { type: "value", color: "#6baed6", label: "7.125 to 40.25", count: 1 },
      { type: "value", color: "#08519c", label: "40.25 and up", count: 1 },
    ]);
  });

  it("keeps the class bounds when the popup shows the column", async () => {
    const classification: MapLayer.Classification = {
      method: "manual",
      breaks: [7.125, 40.25],
    };
    const { stored } = await publishAndRead(
      compileMapSnapshot,
      _createCodeColoredLayer({
        classification,
        popupColumnIds: [NAME_COLUMN.id, CODE_COLUMN.id],
        legendPosition: "hidden",
      }),
    );

    const { legend } = stored.config.layers[0]!;
    expect(getStoredColor(stored)).toEqual(_createColor({ classification }));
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
  });
});
