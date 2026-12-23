import { prop } from "@avandar/utils";
import { match } from "ts-pattern";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  compileTestSnapshot,
  getFeatures,
  MAP_ID,
  mockDuckDb,
} from "./compileMapSnapshot.testHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

const NAME_COLUMN = createTextQueryColumn("facility_name");
const CASES_COLUMN = createTextQueryColumn("cases");
const BEDS_COLUMN = createTextQueryColumn("beds");

/** The `cases` column under a query column id of its own. */
const CASES_COLUMN_COPY = QueryColumn.makeFromDatasetColumn(
  CASES_COLUMN.baseColumn as DatasetColumn.T,
);

const ROWS = [
  { lat: 5, lon: 5, facility_name: "Clinic 0", cases: 1.5, beds: 10 },
  { lat: 35, lon: 65, facility_name: "Clinic 1", cases: 7.125, beds: 20 },
];

type SizedLayerOptions = {
  name: string;
  sizeColumn: QueryColumn.T;
  colorColumn: QueryColumn.T;
  colorType: "graduated" | "categorical" | "single";
  popupColumnIds: QueryColumn.Id[] | "all";
};

function _createColor(
  options: Readonly<Pick<SizedLayerOptions, "colorColumn" | "colorType">>,
): MapLayer.Color {
  const value = {
    type: "queryColumn",
    column: options.colorColumn.id,
  } as const;
  const noData = { color: "#ced4da", label: "" };
  return match(options.colorType)
    .returnType<MapLayer.Color>()
    .with("single", () => {
      return { type: "single", color: "#0072b2" };
    })
    .with("categorical", () => {
      return {
        type: "categorical",
        value,
        categories: [{ value: "1.5", color: "#0072b2", label: "Low" }],
        other: { color: "#969696", label: "Other" },
        noData,
      };
    })
    .with("graduated", () => {
      return {
        type: "graduated",
        value,
        ramp: ["#eff3ff", "#08519c"],
        classification: { method: "equalInterval", classCount: 2 },
        normalization: undefined,
        noData,
        classLabels: [undefined, undefined],
      };
    })
    .exhaustive();
}

/** A point layer sized by `cases`, colored by it, and hiding it, by default. */
function _createSizedLayer(
  overrides: Readonly<Partial<SizedLayerOptions>> = {},
): MapLayer.T {
  const options: SizedLayerOptions = {
    name: "Cases",
    sizeColumn: CASES_COLUMN,
    colorColumn: CASES_COLUMN,
    colorType: "graduated",
    popupColumnIds: [NAME_COLUMN.id],
    ...overrides,
  };
  const base = createQueryableLayer();
  return {
    ...base,
    name: options.name,
    source: {
      ...base.source,
      queryColumns: [
        ...base.source.queryColumns,
        NAME_COLUMN,
        ...new Set([options.sizeColumn, options.colorColumn]),
      ],
    },
    symbology: {
      type: "proportionalSymbol",
      value: options.sizeColumn.id,
      minRadius: 4,
      maxRadius: 20,
      scale: "sqrt",
      stroke: { width: 1, color: "#ffffff" },
      color: _createColor(options),
    },
    popup: { columnIds: options.popupColumnIds, action: undefined },
  };
}

/**
 * A circle layer still colored by `beds` after its query stopped reading that
 * column, as happens when the author changes the layer's data source.
 */
function _createCircleLayerWithUnqueriedColor(): MapLayer.T {
  const base = createQueryableLayer();
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, NAME_COLUMN],
    },
    symbology: {
      type: "circle",
      radius: 6,
      stroke: { width: 1, color: "#ffffff" },
      color: _createColor({ colorColumn: BEDS_COLUMN, colorType: "graduated" }),
    },
    popup: { columnIds: [NAME_COLUMN.id], action: undefined },
  };
}

describe("compileMapSnapshot with one column setting symbol size and color", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it("refuses to publish the map when the popup leaves the column out", async () => {
    const publish = compileTestSnapshot(compileMapSnapshot, [
      _createSizedLayer(),
    ]);

    await expect(publish).rejects.toBeInstanceOf(MapSnapshotPublishError);
    await expect(publish).rejects.toMatchObject({
      reason: "sizesAndColorsByHiddenColumn",
      mapId: MAP_ID,
      mapName: "Coverage risk",
    });
  });

  it("names only the refused layers in the error", async () => {
    await expect(
      compileTestSnapshot(compileMapSnapshot, [
        _createSizedLayer({ name: "Cases" }),
        _createSizedLayer({ name: "Beds", colorColumn: BEDS_COLUMN }),
        _createSizedLayer({ name: "Clinics", colorType: "categorical" }),
      ]),
    ).rejects.toMatchObject({ layerNames: ["Cases", "Clinics"] });
  });

  it("runs no query for a map it refuses", async () => {
    await expect(
      compileTestSnapshot(compileMapSnapshot, [
        _createSizedLayer({ name: "Beds", colorColumn: BEDS_COLUMN }),
        _createSizedLayer({ name: "Cases" }),
      ]),
    ).rejects.toBeInstanceOf(MapSnapshotPublishError);

    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("refuses when size and color read the column through different query columns", async () => {
    await expect(
      compileTestSnapshot(compileMapSnapshot, [
        _createSizedLayer({ colorColumn: CASES_COLUMN_COPY }),
      ]),
    ).rejects.toMatchObject({ reason: "sizesAndColorsByHiddenColumn" });
  });

  it.each([
    { popup: "all", popupColumnIds: "all" as const },
    { popup: "listed", popupColumnIds: [NAME_COLUMN.id, CASES_COLUMN.id] },
    {
      popup: "listed through another query column",
      popupColumnIds: [NAME_COLUMN.id, CASES_COLUMN_COPY.id],
    },
  ])(
    "publishes the column's values when its popup fields are $popup",
    async ({ popupColumnIds }) => {
      const snapshot = await compileTestSnapshot(compileMapSnapshot, [
        _createSizedLayer({ colorColumn: CASES_COLUMN_COPY, popupColumnIds }),
      ]);

      expect(getFeatures(snapshot).map(prop("properties"))).toMatchObject([
        { facility_name: "Clinic 0", cases: 1.5, __avandar_class_index: 0 },
        { facility_name: "Clinic 1", cases: 7.125, __avandar_class_index: 1 },
      ]);
    },
  );

  it("publishes a map whose only such layer is hidden", async () => {
    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      { ..._createSizedLayer({ name: "Draft" }), isVisible: false },
      _createSizedLayer({ name: "Beds", colorColumn: BEDS_COLUMN }),
    ]);

    expect(snapshot.config.layers.map(prop("name"))).toEqual(["Beds"]);
  });

  it("publishes none of the column's values when it only sizes the symbols", async () => {
    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      _createSizedLayer({ colorType: "single" }),
    ]);

    expect(getFeatures(snapshot).map(prop("properties"))).toEqual([
      { facility_name: "Clinic 0" },
      { facility_name: "Clinic 1" },
    ]);
  });

  it("publishes a circle layer whose color column its query no longer reads", async () => {
    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      _createCircleLayerWithUnqueriedColor(),
    ]);

    expect(getFeatures(snapshot).map(prop("properties"))).toEqual([
      { facility_name: "Clinic 0" },
      { facility_name: "Clinic 1" },
    ]);
  });
});
