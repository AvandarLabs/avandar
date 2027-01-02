import { describe, expect, it } from "vitest";
import { readColumnDetails } from "@/lib/agent/dataAgent/columnDetails/readColumnDetails/readColumnDetails";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { DetailedColumn } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql";

const TABLE = "0b0f6f0e-1111-4111-8111-000000000001";

/**
 * Creates the dataset's table from `selectSql`, then reads the columns the
 * way the app does: every query passes the fail-closed SQL analyzer first.
 */
async function _read(
  options: Readonly<{
    selectSql: string;
    columns: ReadonlyArray<Readonly<DetailedColumn>>;
    includesLabels?: boolean;
  }>,
): Promise<ColumnDetails> {
  return withDuckDb(async (connection) => {
    await connection.run(`CREATE TABLE "${TABLE}" AS ${options.selectSql}`);
    const details = await readColumnDetails({
      tableName: TABLE,
      columns: options.columns,
      includesLabels: options.includesLabels ?? true,
      runQuery: async (sql) => {
        DuckDbSqlAnalyzer.getRelationsFromSqlTableReferences(sql);
        const reader = await connection.runAndReadAll(sql);
        return reader.getRowObjects();
      },
    });
    if ("error" in details) {
      throw new Error(details.error);
    }
    return details;
  });
}

/** `VALUES` SQL for one text column named `name`. */
function _textColumnSql({
  name,
  values,
}: {
  name: string;
  values: ReadonlyArray<string | null>;
}) {
  const rows = values.map((value) => {
    return value === null
      ? "(CAST(NULL AS VARCHAR))"
      : `('${value.replaceAll("'", "''")}')`;
  });
  return `SELECT * FROM (VALUES ${rows.join(", ")}) AS v("${name.replaceAll('"', '""')}")`;
}

describe("readColumnDetails", () => {
  it("counts blank text as empty", async () => {
    const details = await _read({
      selectSql: _textColumnSql({
        name: "Estado",
        values: ["Recibida", "  ", "", null],
      }),
      columns: [{ name: "Estado", dataType: "varchar" }],
    });

    expect(details.rowCount).toBe(4);
    expect(details.columns[0]).toMatchObject({
      filledCount: 1,
      labels: ["Recibida"],
    });
  });

  it("lists labels as stored, in alphabetical order", async () => {
    const details = await _read({
      selectSql: _textColumnSql({
        name: "Estado",
        values: ["Recibida", "En revisión ", "Única", "Árbol", "Recibida"],
      }),
      columns: [{ name: "Estado", dataType: "varchar" }],
    });

    expect(details.columns[0]).toMatchObject({
      labels: ["Árbol", "En revisión ", "Recibida", "Única"],
      distinctCount: 4,
      isDistinctExact: true,
    });
  });

  it("keeps a list of 30 labels and drops one of 31", async () => {
    const thirtyOne = `SELECT 'Label ' || i AS "Tipo", 'Label ' || (i % 30) AS "Zona" FROM range(31) AS r(i)`;
    const details = await _read({
      selectSql: thirtyOne,
      columns: [
        { name: "Tipo", dataType: "varchar" },
        { name: "Zona", dataType: "varchar" },
      ],
    });

    expect(details.columns[0]!.labels).toBeUndefined();
    expect(details.columns[0]!.isDistinctExact).toBe(false);
    expect(details.columns[1]!.labels).toHaveLength(30);
  });

  it("reads no labels when none are asked for", async () => {
    const details = await _read({
      selectSql: _textColumnSql({ name: "Estado", values: ["Recibida"] }),
      columns: [{ name: "Estado", dataType: "varchar" }],
      includesLabels: false,
    });

    expect(details.columns[0]!.labels).toBeUndefined();
  });

  it("lists no labels for a number column", async () => {
    const details = await _read({
      selectSql: `SELECT i % 3 AS "Nivel" FROM range(9) AS r(i)`,
      columns: [{ name: "Nivel", dataType: "bigint" }],
    });

    expect(details.columns[0]).toMatchObject({
      filledCount: 9,
      labels: undefined,
    });
  });

  it("tells Excel day counts stored as text by the column's name", async () => {
    const details = await _read({
      selectSql: `SELECT CAST(45900 + i AS VARCHAR) AS "Fecha de registro", CAST(45900 + i AS VARCHAR) AS "Monto" FROM range(20) AS r(i)`,
      columns: [
        { name: "Fecha de registro", dataType: "varchar" },
        { name: "Monto", dataType: "varchar" },
      ],
    });

    expect(details.columns[0]!.format).toEqual({ kind: "excel_serial_date" });
    expect(details.columns[1]!.format).toEqual({ kind: "text_number" });
  });

  it("tells day-first dates from ones that read both ways", async () => {
    const details = await _read({
      selectSql: `SELECT * FROM (VALUES ('25/01/2026', '05/01/2026'), ('26/01/2026', '06/01/2026')) AS v("Alta", "Baja")`,
      columns: [
        { name: "Alta", dataType: "varchar" },
        { name: "Baja", dataType: "varchar" },
      ],
    });

    expect(details.columns[0]!.format).toEqual({
      kind: "text_date",
      format: "%d/%m/%Y",
      isDayMonthAmbiguous: false,
    });
    expect(details.columns[1]!.format).toEqual({
      kind: "text_date",
      format: "%m/%d/%Y",
      isDayMonthAmbiguous: true,
    });
  });

  it("does not read a two-digit year as a date", async () => {
    const details = await _read({
      selectSql: _textColumnSql({
        name: "Alta",
        values: ["25/01/26", "26/01/26"],
      }),
      columns: [{ name: "Alta", dataType: "varchar" }],
    });

    expect(details.columns[0]!.format).toBeUndefined();
  });

  it("returns zero rows and empty column details for an empty table", async () => {
    const details = await _read({
      selectSql: `SELECT CAST(NULL AS VARCHAR) AS "Estado" WHERE false`,
      columns: [{ name: "Estado", dataType: "varchar" }],
    });

    expect(details).toEqual({
      rowCount: 0,
      columns: [
        {
          name: "Estado",
          filledCount: 0,
          distinctCount: 0,
          isDistinctExact: false,
          format: undefined,
          labels: undefined,
        },
      ],
    });
  });

  it("returns stored labels when the column name contains quotes", async () => {
    const details = await _read({
      selectSql: _textColumnSql({ name: `Tipo "A" d'or`, values: ["Uno"] }),
      columns: [{ name: `Tipo "A" d'or`, dataType: "varchar" }],
    });

    expect(details.columns[0]!.labels).toEqual(["Uno"]);
  });

  it("returns the message of a query that fails", async () => {
    const details = await readColumnDetails({
      tableName: TABLE,
      columns: [{ name: "Estado", dataType: "varchar" }],
      includesLabels: true,
      runQuery: async () => {
        throw new Error("Dataset is not available offline");
      },
    });

    expect(details).toEqual({ error: "Dataset is not available offline" });
  });
});
