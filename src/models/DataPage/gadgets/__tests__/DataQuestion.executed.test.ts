import { describe, expect, it } from "vitest";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";

const A = "11111111-1111-4111-8111-111111111111";

const COLLISION_CASES: Array<{
  question: DataQuestion.T;
  names: string[];
  rows: unknown[][];
}> = [
  {
    question: {
      datasetId: A,
      show: { type: "sum", columnName: "Rows" },
      by: { columnName: "Rows" },
    },
    names: ["Rows_group", "Rows"],
    rows: [
      [2, 4n],
      [3, 3n],
    ],
  },
  {
    question: {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "Rows" },
    },
    names: ["Rows_group", "rows"],
    rows: [
      [2, 2n],
      [3, 1n],
    ],
  },
  {
    question: {
      datasetId: A,
      show: { type: "sum", columnName: "Rows" },
      by: { columnName: "category" },
      splitBy: "Rows",
    },
    names: ["category", "Rows_split", "Rows"],
    rows: [
      ["a", 2, 2n],
      ["a", 3, 3n],
      ["b", 2, 2n],
    ],
  },
  {
    question: {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "category" },
      splitBy: "Rows",
    },
    names: ["category", "Rows_split", "rows"],
    rows: [
      ["a", 2, 1n],
      ["a", 3, 1n],
      ["b", 2, 1n],
    ],
  },
  {
    question: {
      datasetId: A,
      show: { type: "sum", columnName: "Rows" },
      by: { columnName: "Rows" },
      splitBy: "Rows_group",
    },
    names: ["Rows_group_2", "Rows_group", "Rows"],
    rows: [
      [2, "x", 2n],
      [2, "y", 2n],
      [3, "z", 3n],
    ],
  },
  {
    question: {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "category" },
      splitBy: "category",
    },
    names: ["category", "category_split", "rows"],
    rows: [
      ["a", "a", 2n],
      ["b", "b", 1n],
    ],
  },
];
const AGGREGATE_CHECKS = [
  [{ datasetId: A, show: { type: "every_row" } }, `SELECT * FROM "${A}"`],
  [
    { datasetId: A, show: { type: "rows" } },
    `SELECT count(*) AS rows FROM "${A}"`,
  ],
  ...(["sum", "avg", "min", "max"] as const).map((type) => {
    return [
      {
        datasetId: A,
        show: { type, columnName: "v" },
        by: { columnName: "g" },
        splitBy: "s",
        order: "largest",
      },
      `SELECT g, s, ${type}(v) AS v FROM "${A}" GROUP BY g, s ORDER BY sum(${type}(v)) OVER (PARTITION BY g) DESC NULLS LAST, g, s`,
    ];
  }),
  ...(["day", "week", "month", "quarter", "year"] as const).map((every) => {
    return [
      {
        datasetId: A,
        show: { type: "rows" },
        by: { columnName: "d", every },
        splitBy: "s",
        order: "smallest",
      },
      `SELECT CAST(date_trunc('${every}', d) AS DATE) AS d, s, count(*) AS rows FROM "${A}" WHERE d IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2`,
    ];
  }),
  [
    {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "g" },
      order: "smallest",
    },
    `SELECT g, count(*) AS rows FROM "${A}" GROUP BY g ORDER BY 2 ASC NULLS LAST, 1`,
  ],
  [
    {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "g" },
      order: "name",
    },
    `SELECT g, count(*) AS rows FROM "${A}" GROUP BY g ORDER BY 1`,
  ],
] as const;

function _expectedSql({ show, by, splitBy, order }: DataQuestion.T): string {
  const group = by
    ? "every" in by
      ? `CAST(date_trunc('${by.every}', d) AS DATE)`
      : "g"
    : undefined;
  const fields = [
    group && `${group} AS ${by?.columnName}`,
    splitBy,
    `${show.type === "rows" ? "count(*)" : `${show.type}(v)`} AS ${show.type === "rows" ? "rows" : "v"}`,
  ].filter(Boolean);
  const groups = [group, splitBy].filter(Boolean);
  const where = by && "every" in by ? " WHERE d IS NOT NULL" : "";
  const grouped = groups.length ? ` GROUP BY ${groups.join(", ")}` : "";
  const direction = order === "largest" ? "DESC" : "ASC";
  const value = show.type === "rows" ? "count(*)" : `${show.type}(v)`;
  const size =
    group && splitBy ? `sum(${value}) OVER (PARTITION BY ${group})` : value;
  const ordering = !groups.length
    ? ""
    : (by && "every" in by) || !order || order === "name"
      ? ` ORDER BY ${groups.join(", ")}`
      : ` ORDER BY ${size} ${direction} NULLS LAST, ${groups.join(", ")}`;
  return `SELECT ${fields.join(", ")} FROM "${A}"${where}${grouped}${ordering}`;
}

async function _verifyAggregateChecks(
  connection: Parameters<Parameters<typeof withDuckDb>[0]>[0],
): Promise<void> {
  for (const [question, expectedSql] of AGGREGATE_CHECKS) {
    const actual = await connection.runAndReadAll(
      DataQuestion.toSql(question as DataQuestion.T),
    );
    const expected = await connection.runAndReadAll(expectedSql as string);
    expect(actual.getRows()).toEqual(expected.getRows());
  }
}

describe("DataQuestion SQL in DuckDB", () => {
  it("keeps colliding group and split names distinct from the measure", async () => {
    await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE VIEW "${A}" AS SELECT * FROM (VALUES (2, 'a', 'x'), (2, 'b', 'y'), (3, 'a', 'z')) t("Rows", category, "Rows_group")`,
      );
      for (const { question, names, rows } of COLLISION_CASES) {
        const result = await connection.runAndReadAll(
          DataQuestion.toSql(question),
        );
        expect(result.columnNames()).toEqual(names);
        expect(result.getRows()).toEqual(rows);
        expect(
          Object.values(DataQuestion.getResultColumnNames(question)),
        ).toEqual(names);
      }
    });
  });

  it("returns the expected aggregates, ordering and dates", async () => {
    await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE VIEW "${A}" AS SELECT * FROM (VALUES (DATE '2024-01-02', 'a', 'x', 2), (DATE '2024-01-03', 'a', 'y', 3), (DATE '2024-02-01', 'b', 'x', 5), (NULL, 'c', 'x', 5)) t(d, g, s, v)`,
      );
      for (const show of [
        { type: "rows" } as const,
        ...(["sum", "avg", "min", "max"] as const).map((type) => {
          return {
            type,
            columnName: "v",
          };
        }),
      ]) {
        for (const by of [
          undefined,
          { columnName: "g" },
          ...(["day", "week", "month", "quarter", "year"] as const).map(
            (every) => {
              return { columnName: "d", every };
            },
          ),
        ]) {
          for (const splitBy of [undefined, "s"]) {
            for (const order of [
              undefined,
              "name",
              "largest",
              "smallest",
            ] as const) {
              const question = { datasetId: A, show, by, splitBy, order };
              const expectedSql = _expectedSql(question);
              const actual = await connection.runAndReadAll(
                DataQuestion.toSql(question),
              );
              const expected = await connection.runAndReadAll(expectedSql);
              expect(actual.getRows()).toEqual(expected.getRows());
            }
          }
        }
      }
      await _verifyAggregateChecks(connection);
    });
  });
});
