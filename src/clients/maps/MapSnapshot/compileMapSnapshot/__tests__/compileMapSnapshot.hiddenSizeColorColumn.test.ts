import { prop } from "@avandar/utils";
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
  switch (options.colorType) {
    case "single":
      return { type: "single", color: "#0072b2" };
    case "categorical":
      return {
        type: "categorical",
        value,
        categories: [{ value: "1.5", color: "#0072b2", label: "Low" }],
        other: { color: "#969696", label: "Other" },
        noData,
      };
    case "graduated":
      return {
        type: "graduated",
        value,
        ramp: ["#eff3ff", "#08519c"],
        classification: { method: "equalInterval", classCount: 2 },
        normalization: undefined,
        noData,
        classLabels: [undefined, undefined],
      };
  }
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

describe("compileMapSnapshot with one column setting symbol size and color", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it("refuses, before running any query, when the popup leaves the column out, and names each layer", async () => {
    const publish = compileTestSnapshot(compileMapSnapshot, [
      _createSizedLayer({ name: "Cases" }),
      _createSizedLayer({ name: "Beds", colorColumn: BEDS_COLUMN }),
      _createSizedLayer({ name: "Clinics", colorType: "categorical" }),
    ]);

    await expect(publish).rejects.toBeInstanceOf(MapSnapshotPublishError);
    await expect(publish).rejects.toMatchObject({
      reason: "sizesAndColorsByHiddenColumn",
      mapId: MAP_ID,
      mapName: "Coverage risk",
      layerNames: ["Cases", "Clinics"],
    });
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

  it("publishes a layer sized by a hidden column but drawn in one color", async () => {
    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      _createSizedLayer({ colorType: "single" }),
    ]);

    expect(getFeatures(snapshot)).toHaveLength(ROWS.length);
  });
});
