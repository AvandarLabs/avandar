import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  createSchoolLayer,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import {
  compileTestSnapshot,
  getFeatures,
  MAP_ID,
  mockDuckDb,
  SCHOOL_ROW,
} from "./compileMapSnapshot.testHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

const SINGLE_COLOR: MapLayer.Color = { type: "single", color: "#0072b2" };

function _createCategoricalColor(column: QueryColumn.T): MapLayer.Color {
  return {
    type: "categorical",
    value: { type: "queryColumn", column: column.id },
    categories: [{ value: "place-1", color: "#0072b2", label: "" }],
    other: { color: "#969696", label: "" },
    noData: { color: "#ced4da", label: "" },
  };
}

function _createGraduatedColor(column: QueryColumn.T): MapLayer.Color {
  return {
    type: "graduated",
    value: { type: "queryColumn", column: column.id },
    ramp: ["#eff3ff", "#08519c"],
    classification: { method: "quantile", classCount: 2 },
    normalization: undefined,
    noData: { color: "#ced4da", label: "" },
    classLabels: [undefined, undefined],
  };
}

function _withColor(
  options: Readonly<{ layer: MapLayer.T; color: MapLayer.Color }>,
): MapLayer.T {
  return {
    ...options.layer,
    symbology: {
      type: "circle",
      radius: 6,
      stroke: { width: 1, color: "#ffffff" },
      color: options.color,
    },
  } as MapLayer.T;
}

/** A school layer that queries `place_id` as `identifier`. */
function _createAliasedPlaceIdLayer(): {
  layer: MapLayer.T;
  datasetId: Dataset.Id;
  aliasedColumn: QueryColumn.T;
} {
  const base = createSchoolLayer({ mode: "exact" });
  const datasetId = base.source.dataSource!.id as Dataset.Id;
  const sourceColumn = createTextQueryColumn("place_id", datasetId);
  const aliasedColumn: QueryColumn.T = {
    ...QueryColumn.makeFromDatasetColumn(
      sourceColumn.baseColumn as DatasetColumn.T,
    ),
    outputAlias: "identifier",
  };
  return {
    datasetId,
    aliasedColumn,
    layer: {
      ...base,
      source: {
        ...base.source,
        queryColumns: [...base.source.queryColumns, aliasedColumn],
        sourceColumns: [sourceColumn],
      },
      popup: { columnIds: "all", action: undefined },
    },
  };
}

describe("compileMapSnapshot private color columns", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("refuses, before running any query, to publish layers colored by a coordinate column, and names each one", async () => {
    const base = createSchoolLayer({ mode: "exact" });
    const latitude = base.source.queryColumns[0]!;
    // Hydration gives a layer's source columns their own query column ids.
    const hydratedLatitude = QueryColumn.makeFromDatasetColumn(
      latitude.baseColumn as DatasetColumn.T,
    );
    const byLatitude = _withColor({
      layer: { ...base, name: "Schools" },
      color: _createGraduatedColor(latitude),
    });
    const other = createSchoolLayer({ mode: "exact" });
    const byHydratedLatitude = _withColor({
      layer: {
        ...other,
        name: "Clinics",
        source: {
          ...other.source,
          queryColumns: base.source.queryColumns,
          sourceColumns: [hydratedLatitude],
        },
        geoBinding: base.geoBinding,
      } as MapLayer.T,
      color: _createCategoricalColor(hydratedLatitude),
    });

    const publish = compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer({ mode: "exact" }),
      byLatitude,
      byHydratedLatitude,
    ]);

    await expect(publish).rejects.toBeInstanceOf(MapSnapshotPublishError);
    await expect(publish).rejects.toMatchObject({
      reason: "colorsByPrivateColumn",
      mapId: MAP_ID,
      mapName: "Coverage risk",
      layerNames: ["Schools", "Clinics"],
    });
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      colorType: "categorical",
      columnName: "identifier",
      createColor: _createCategoricalColor,
    },
    {
      colorType: "graduated",
      columnName: "identifier",
      createColor: _createGraduatedColor,
    },
    {
      colorType: "categorical",
      columnName: "place_id",
      createColor: _createCategoricalColor,
    },
  ])(
    "refuses, before running any query, to publish a places layer with $colorType color by its place_id column named $columnName",
    async ({ createColor, columnName }) => {
      const { layer, datasetId } = _createAliasedPlaceIdLayer();
      const colorColumn = [
        ...layer.source.queryColumns,
        ...layer.source.sourceColumns!,
      ].find((column) => {
        return QueryColumn.getDerivedColumnName(column) === columnName;
      })!;

      await expect(
        compileTestSnapshot(
          compileMapSnapshot,
          [_withColor({ layer, color: createColor(colorColumn) })],
          { placesDatasetIds: new Set([datasetId]) },
        ),
      ).rejects.toMatchObject({ reason: "colorsByPrivateColumn" });
      expect(runQueryMock).not.toHaveBeenCalled();
    },
  );

  it("never publishes an aliased place_id as a popup field of a places layer", async () => {
    const { layer, datasetId } = _createAliasedPlaceIdLayer();
    mockDuckDb(runQueryMock, {
      rows: [{ ...SCHOOL_ROW, identifier: "place-1" }],
    });

    const snapshot = await compileTestSnapshot(
      compileMapSnapshot,
      [_withColor({ layer, color: SINGLE_COLOR })],
      { placesDatasetIds: new Set([datasetId]) },
    );

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      school_name: "PS 11",
    });
  });

  it("publishes a column named place_id of a dataset that is not a places dataset", async () => {
    const { layer, aliasedColumn } = _createAliasedPlaceIdLayer();
    mockDuckDb(runQueryMock, {
      rows: [{ ...SCHOOL_ROW, identifier: "place-1" }],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      _withColor({ layer, color: _createCategoricalColor(aliasedColumn) }),
    ]);

    expect(getFeatures(snapshot)[0]!.properties).toMatchObject({
      school_name: "PS 11",
      identifier: "place-1",
      __avandar_class_index: 0,
    });
  });
});
