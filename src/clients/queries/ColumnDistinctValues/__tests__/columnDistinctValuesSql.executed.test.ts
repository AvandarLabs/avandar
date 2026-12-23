import { describe, expect, it } from "vitest";
import { buildColumnCardinalitySql } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { buildColumnDistinctValuesSql } from "@/clients/queries/ColumnDistinctValues/buildColumnDistinctValuesSql/buildColumnDistinctValuesSql";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";
import { parseColumnDistinctValuesRows } from "@/clients/queries/ColumnDistinctValues/parseColumnDistinctValuesRows/parseColumnDistinctValuesRows";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { DuckDBConnection } from "@duckdb/node-api";

/**
 * Label table read by the distinct-values and cardinality queries in the
 * padding tests.
 */
const LABEL_TABLE_NAME = "label_rows";
const LABEL_DISTINCT_SQL = buildColumnDistinctValuesSql({
  relation: { type: "table", tableName: LABEL_TABLE_NAME, columnName: "label" },
  dataType: "varchar",
  limit: 10,
});
const LABEL_CARDINALITY_SQL = buildColumnCardinalitySql({
  relation: { type: "table", tableName: LABEL_TABLE_NAME },
  columns: [{ index: 0, columnName: "label" }],
});

/**
 * Runs the distinct-values and cardinality queries over a label table that
 * `createTableSql` builds.
 */
async function _readLabelCategories(createTableSql: string): Promise<{
  parsedDistinct: ReturnType<typeof parseColumnDistinctValuesRows>;
  parsedCardinality: Record<string, number>;
}> {
  return await withDuckDb(async (connection: DuckDBConnection) => {
    await connection.run(createTableSql);
    const distinctResult = await connection.runAndReadAll(LABEL_DISTINCT_SQL);
    const cardinalityResult = await connection.runAndReadAll(
      LABEL_CARDINALITY_SQL,
    );
    return {
      parsedDistinct: parseColumnDistinctValuesRows(
        distinctResult.getRowObjects(),
      ),
      parsedCardinality: parseColumnCardinalityRow({
        row: cardinalityResult.getRowObjects()[0],
        columnNames: ["label"],
      }),
    };
  });
}

describe("ColumnDistinctValues SQL executed", () => {
  it("strips tabs and newlines in both distinct-values and cardinality SQL with zero blank or duplicate categories", async () => {
    const distinctSql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: "whitespace_rows",
        columnName: "label",
      },
      dataType: "varchar",
      limit: 10,
    });
    const cardinalitySql = buildColumnCardinalitySql({
      relation: { type: "table", tableName: "whitespace_rows" },
      columns: [{ index: 0, columnName: "label" }],
    });

    const { distinctRows, cardinalityRow } = await withDuckDb(
      async (connection: DuckDBConnection) => {
        await connection.run(`
          CREATE TABLE whitespace_rows AS SELECT * FROM (VALUES
            (E'\\t'),
            (E'\\n'),
            (E' \\r\\n\\t '),
            ('A'),
            (E'A\\t'),
            (E'\\n A '),
            (NULL)
          ) AS t(label);
        `);
        const distinctResult = await connection.runAndReadAll(distinctSql);
        const cardinalityResult =
          await connection.runAndReadAll(cardinalitySql);
        return {
          distinctRows: distinctResult.getRowObjects(),
          cardinalityRow: cardinalityResult.getRowObjects()[0],
        };
      },
    );

    const parsedDistinct = parseColumnDistinctValuesRows(distinctRows);
    const parsedCardinality = parseColumnCardinalityRow({
      row: cardinalityRow,
      columnNames: ["label"],
    });

    expect(parsedDistinct.values).toEqual([{ value: "A", count: 3 }]);
    expect(parsedDistinct.totalDistinctCount).toBe(1);
    expect(parsedCardinality).toEqual({ label: 1 });
  });

  it("merges values that differ only by a non-breaking space or byte order mark into one category", async () => {
    const { parsedDistinct, parsedCardinality } = await _readLabelCategories(`
      CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES
        ('Clinic'), ('Clinic'), ('Clinic\u00A0'), ('\uFEFFClinic'), ('Hospital')
      ) AS t(label);
    `);

    expect(parsedDistinct.values).toEqual([
      { value: "Clinic", count: 4 },
      { value: "Hospital", count: 1 },
    ]);
    expect(parsedCardinality).toEqual({ label: 2 });
  });

  it("counts strings made only of non-breaking, narrow, byte order mark, or ideographic spaces as no category", async () => {
    const { parsedDistinct, parsedCardinality } = await _readLabelCategories(`
      CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES
        ('A'), ('A\u00A0'), ('A\u202F'), ('\u00A0'), ('\u202F'), ('\uFEFF'), ('\u3000'), (NULL)
      ) AS t(label);
    `);

    expect(parsedDistinct.values).toEqual([{ value: "A", count: 3 }]);
    expect(parsedDistinct.totalDistinctCount).toBe(1);
    expect(parsedCardinality).toEqual({ label: 1 });
  });

  it("totals the rows of every value, including those past the limit", async () => {
    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      await connection.run(`
        CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES
          ('Clinic'), ('Clinic'), ('Clinic'), ('Lab'), ('Lab'), ('Hospice'), (' '), (NULL)
        ) AS t(label);
      `);
      const result = await connection.runAndReadAll(
        buildColumnDistinctValuesSql({
          relation: {
            type: "table",
            tableName: LABEL_TABLE_NAME,
            columnName: "label",
          },
          dataType: "varchar",
          limit: 1,
        }),
      );
      return result.getRowObjects();
    });

    expect(parseColumnDistinctValuesRows(rows)).toEqual({
      values: [{ value: "Clinic", count: 3 }],
      totalDistinctCount: 3,
      totalRowCount: 6,
      hasMore: true,
    });
  });

  it.each([
    {
      dataType: "varchar" as const,
      cells: "(' O''Brien '), ('O''Brien'), ('Lab')",
      values: ["O'Brien", "Absent"],
      expected: [{ value: "O'Brien", count: 2 }],
    },
    {
      dataType: "bigint" as const,
      cells: "(9007199254740993::BIGINT), (9007199254740992::BIGINT)",
      values: ["9007199254740993"],
      expected: [{ value: "9007199254740993", count: 1 }],
    },
    {
      dataType: "double" as const,
      cells: "(1.0::DOUBLE), (1.0::DOUBLE), (2.5::DOUBLE), (3.0::DOUBLE)",
      values: ["1", "2.5", "not a number"],
      expected: [
        { value: "1", count: 2 },
        { value: "2.5", count: 1 },
      ],
    },
    {
      dataType: "boolean" as const,
      cells: "(TRUE), (FALSE), (TRUE)",
      values: ["true"],
      expected: [{ value: "true", count: 2 }],
    },
    {
      dataType: "date" as const,
      cells: "(DATE '2026-01-02'), (DATE '2026-01-03')",
      values: ["2026-01-02"],
      expected: [{ value: "2026-01-02", count: 1 }],
    },
  ])(
    "counts only the requested values of a $dataType column",
    async ({ dataType, cells, values, expected }) => {
      const rows = await withDuckDb(async (connection: DuckDBConnection) => {
        await connection.run(
          `CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES ${cells}) AS t(label);`,
        );
        const result = await connection.runAndReadAll(
          buildColumnDistinctValuesSql({
            relation: {
              type: "table",
              tableName: LABEL_TABLE_NAME,
              columnName: "label",
            },
            dataType,
            limit: values.length,
            values,
          }),
        );
        return result.getRowObjects();
      });

      expect(parseColumnDistinctValuesRows(rows).values).toEqual(expected);
    },
  );
});
