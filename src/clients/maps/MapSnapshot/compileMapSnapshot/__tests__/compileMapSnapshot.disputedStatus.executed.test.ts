import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createGeometryLayer,
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import {
  compileTestSnapshot,
  getFeatures,
} from "./compileMapSnapshot.testHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

// Only layers that cannot compile their own SQL use this. Its real module
// imports Lingui macros, which the executed test config does not transform.
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: vi.fn() };
  },
);

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

/**
 * A polygon layer whose `statusName` column both colors it and marks its
 * disputed boundaries, and whose popup is empty.
 */
function _createStatusColoredLayer(statusName: string): MapLayer.T {
  const base = createGeometryLayer({
    family: "polygon",
    sensitivity: { mode: "exact" },
  });
  const statusColumn = createTextQueryColumn(statusName);
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, statusColumn],
    },
    symbology: {
      type: "fill",
      opacity: 1,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: statusColumn.id },
        categories: [{ value: "Disputed", label: "", color: "#0072b2" }],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: { columnIds: [], action: undefined },
    disputedStatusColumn: { type: "queryColumn", column: statusColumn.id },
    disputedStatusValues: {
      disputed: ["Disputed"],
      undetermined: ["Undetermined"],
    },
  };
}

/** Runs the layer's real SQL over one polygon per status. */
function _executeAgainstStatuses(
  options: Readonly<{
    layer: MapLayer.T;
    statusName: string;
    statuses: readonly string[];
  }>,
): void {
  const { layer, statusName, statuses } = options;
  const statusRowsSql = statuses.map((status) => {
    return `('${status}')`;
  });
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    const rows = await withDuckDb(async (connection) => {
      await connection.run("INSTALL spatial; LOAD spatial;");
      await connection.run(
        `CREATE TABLE "${layer.source.dataSource!.id}" AS
          SELECT 'POLYGON ((0 0, 1 0, 1 1, 0 1, 0 0))' AS shape,
            status AS "${statusName}"
          FROM (VALUES ${statusRowsSql.join(", ")}) AS t(status)`,
      );
      return (await connection.runAndReadAll(rawSql)).getRowObjects();
    });
    return createQueryResult(rows as UnknownRow[]);
  });
}

describe("compileMapSnapshot with a hidden color column that marks disputed boundaries", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it.each(["status", "__avandar_disputed_status"])(
    "publishes only statuses listed as disputed or undetermined from a column named %s",
    async (statusName) => {
      const layer = _createStatusColoredLayer(statusName);
      _executeAgainstStatuses({
        layer,
        statusName,
        // The map draws " Disputed " as settled: only exact text marks it.
        statuses: [
          "Disputed",
          "Undetermined",
          " Disputed ",
          "999 Private Road",
        ],
      });

      const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

      expect(getFeatures(snapshot).map(prop("properties"))).toEqual([
        { __avandar_class_index: 0, __avandar_disputed_status: "Disputed" },
        { __avandar_class_index: 1, __avandar_disputed_status: "Undetermined" },
        { __avandar_class_index: 0 },
        { __avandar_class_index: 1 },
      ]);
    },
  );
});
