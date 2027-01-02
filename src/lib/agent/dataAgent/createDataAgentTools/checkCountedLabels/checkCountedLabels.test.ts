import { describe, expect, it } from "vitest";
import { createHost } from "@/lib/agent/dataAgent/createDataAgentTools/__tests__/dataAgentTools.fixtures";
import { checkCountedLabels } from "@/lib/agent/dataAgent/createDataAgentTools/checkCountedLabels/checkCountedLabels";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

const UNREADABLE_SQL = `SELECT CASE WHEN "Estado" IN ('En revisión', 'Recibida') THEN 'Pendiente' ELSE 'Otra' END AS g, count(*) FROM "requests" GROUP BY 1`;

function _createState(): DataAgentRunState {
  return {
    ...createDataAgentRunState(),
    describedColumns: [
      {
        toolCallId: "call-1",
        datasetId: "requests",
        tableName: "requests",
        description: {
          alias: "t0",
          details: { rowCount: 90, columns: [] },
          asksForLabels: true,
          sharedLists: [
            {
              columnName: "Estado",
              labels: ["Cerrada", "En revisión", "Recibida"],
            },
          ],
          droppedColumnNames: [],
        },
      },
    ],
  };
}

function _check(options: {
  sql: string;
  state?: DataAgentRunState;
  isShared?: boolean;
}): ReturnType<typeof checkCountedLabels> {
  return checkCountedLabels({
    sql: options.sql,
    state: options.state ?? _createState(),
    host: createHost({
      isColumnShared: () => {
        return options.isShared ?? true;
      },
    }),
  });
}

describe("checkCountedLabels", () => {
  it("returns the labels a query counts", () => {
    expect(
      _check({
        sql: `SELECT count(*) FROM "requests" WHERE "Estado" <> 'Cerrada'`,
      }),
    ).toMatchObject({
      kind: "ready",
      countedColumns: [
        { columnName: "Estado", groups: [["En revisión", "Recibida"]] },
      ],
    });
  });

  it("leaves shared labels out of the values that need consent", () => {
    expect(
      _check({
        sql: `SELECT count(*) FROM "requests" WHERE "Estado" = 'Recibida' AND "Zona" = 'Norte'`,
      }),
    ).toMatchObject({ unsharedValues: ["Norte"] });
  });

  it("treats a list the user stopped sharing as not shared", () => {
    expect(
      _check({
        sql: `SELECT count(*) FROM "requests" WHERE "Estado" = 'Recibida'`,
        isShared: false,
      }),
    ).toMatchObject({ countedColumns: [], unsharedValues: ["Recibida"] });
  });

  it("asks for a plain filter once, then lets the query run", () => {
    const state = _createState();

    const first = _check({ sql: UNREADABLE_SQL, state });
    const second = _check({ sql: UNREADABLE_SQL, state });

    expect(first).toEqual({
      kind: "needs_plain_filter",
      message: expect.stringContaining(`"Estado"`),
    });
    expect(second).toMatchObject({
      kind: "ready",
      countedColumns: [],
      unreadLabels: [
        { columnName: "Estado", labels: ["En revisión", "Recibida"] },
      ],
    });
  });

  it("reports only labels from sources used by an unreadable query", () => {
    const state = _createState();
    const described = state.describedColumns![0]!;
    state.describedColumns = [
      {
        ...described,
        description: {
          ...described.description,
          sharedLists: [{ columnName: "Estado", labels: ["Open", "Closed"] }],
        },
      },
      {
        ...described,
        datasetId: "incidents",
        tableName: "incidents",
        description: {
          ...described.description,
          sharedLists: [{ columnName: "Estado", labels: ["North", "South"] }],
        },
      },
    ];
    const sql = `SELECT CASE WHEN "Estado" = 'Open' THEN 'North' ELSE 'Other' END, count(*) FROM "requests" GROUP BY 1`;

    expect(_check({ sql, state }).kind).toBe("needs_plain_filter");
    expect(_check({ sql, state })).toMatchObject({
      kind: "ready",
      unreadLabels: [{ columnName: "Estado", labels: ["Open"] }],
    });
  });

  it.each(["/* don't merge */", "/* 'Cerrada' */", `"don't",`])(
    "ignores quoted text outside literals in %s",
    (comment) => {
      const state = _createState();
      const sql = `SELECT ${comment} CASE WHEN "Estado" = 'Recibida' THEN 'Pending' ELSE 'Other' END, count(*) FROM "requests" GROUP BY 1`;
      _check({ sql, state });
      expect(_check({ sql, state })).toMatchObject({
        kind: "ready",
        unreadLabels: [{ columnName: "Estado", labels: ["Recibida"] }],
      });
    },
  );

  it("asks nothing of a query that does not use a shared column", () => {
    expect(
      _check({
        sql: `SELECT CASE WHEN "Zona" = 'Norte' THEN 'N' END FROM "requests"`,
      }),
    ).toMatchObject({ kind: "ready", unreadLabels: [] });
  });
});
