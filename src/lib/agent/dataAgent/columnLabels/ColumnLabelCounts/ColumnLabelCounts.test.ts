import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { ColumnLabelCounts } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnLabelCounts";
import type { CountedLabels } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnLabelCounts";

const TABLE = "0b0f6f0e-1111-4111-8111-000000000001";
const OTHER_TABLE = "0b0f6f0e-1111-4111-8111-000000000002";
const LABELS = ["Atendida", "Cerrada", "En revisión", "Recibida"];
const PENDING = `"Estado" IN ('En revisión', 'Recibida')`;

function _count(sql: string): CountedLabels {
  return ColumnLabelCounts.getFromSql({
    sql: sql
      .replaceAll("t0", `"${TABLE}"`)
      .replaceAll("t1", `"${OTHER_TABLE}"`),
    lists: [{ tableName: TABLE, columnName: "Estado", labels: LABELS }],
  });
}

function _groupsOf(sql: string): unknown {
  const counted = _count(sql);
  return counted.kind === "read"
    ? counted.columns.flatMap(prop("groups"))
    : "unclear";
}

describe("ColumnLabelCounts", () => {
  it.each([
    ["IN", `WHERE ${PENDING}`],
    ["=", `WHERE "Estado" = 'En revisión' OR "Estado" = 'Recibida'`],
    ["<>", `WHERE "Estado" <> 'Atendida' AND "Estado" != 'Cerrada'`],
    ["NOT IN", `WHERE "Estado" NOT IN ('Atendida', 'Cerrada')`],
    ["NOT", `WHERE NOT ("Estado" IN ('Atendida', 'Cerrada'))`],
    ["ILIKE", `WHERE "Estado" ILIKE '%revisión' OR "Estado" LIKE 'Reci%'`],
    ["LOWER", `WHERE lower(trim("Estado")) IN ('en revisión', 'recibida')`],
    ["a cast", `WHERE "Estado"::VARCHAR IN ('En revisión', 'Recibida')`],
    ["another column", `WHERE ${PENDING} AND "Zona" = 'Norte' AND "Monto" > 5`],
    ["an unquoted name", `WHERE estado IN ('En revisión', 'Recibida')`],
    ["a table alias", `AS q WHERE q.${PENDING}`],
    ["TRY_CAST", `WHERE ${PENDING} AND TRY_CAST("Fecha" AS DOUBLE) > 45900`],
    [
      "QUALIFY",
      `WHERE ${PENDING} QUALIFY row_number() OVER (PARTITION BY "Zona" ORDER BY "Fecha") = 1`,
    ],
  ])("returns the counted label group for %s in WHERE", (_form, clause) => {
    expect(_groupsOf(`SELECT "Zona", "Fecha" FROM t0 ${clause}`)).toEqual([
      ["En revisión", "Recibida"],
    ]);
  });

  it.each([
    ["FILTER", `count(*) FILTER (WHERE ${PENDING})`],
    ["count_if", `count_if(${PENDING})`],
    ["CASE", `sum(CASE WHEN ${PENDING} THEN 1 ELSE 0 END)`],
    [
      "CASE with a value",
      `sum(CASE "Estado" WHEN 'En revisión' THEN 1 WHEN 'Recibida' THEN 1 END)`,
    ],
    ["CASE with an amount", `sum(CASE WHEN ${PENDING} THEN "Monto" END)`],
  ])("reads %s in the counted column", (_form, expression) => {
    expect(
      _groupsOf(
        `SELECT "Responsable", ${expression} AS n FROM t0 GROUP BY ALL ORDER BY n DESC`,
      ),
    ).toEqual([["En revisión", "Recibida"]]);
  });

  it("counts all labels when COUNT receives zero for the other labels", () => {
    expect(
      _groupsOf(
        `SELECT count(CASE WHEN "Estado" = 'Cerrada' THEN 1 ELSE 0 END) FROM t0`,
      ),
    ).toEqual([]);
  });

  it("excludes labels when COUNT receives NULL for them", () => {
    expect(
      _groupsOf(
        `SELECT count(CASE WHEN "Estado" = 'Cerrada' THEN 1 ELSE NULL END) FROM t0`,
      ),
    ).toEqual([["Cerrada"]]);
  });

  it("returns unclear for a CASE nested inside another COUNT expression", () => {
    expect(
      _count(
        `SELECT count(coalesce(CASE WHEN "Estado" = 'Cerrada' THEN 1 END, 0)) FROM t0`,
      ),
    ).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("excludes zero contributions to SUM", () => {
    expect(
      _groupsOf(
        `SELECT sum(CASE WHEN "Estado" = 'Cerrada' THEN 1 ELSE 0 END) FROM t0`,
      ),
    ).toEqual([["Cerrada"]]);
  });

  it("returns the counted label group from an aggregate used only in ORDER BY", () => {
    expect(
      _groupsOf(
        `SELECT "Responsable" FROM t0 GROUP BY 1 ORDER BY count(*) FILTER (WHERE ${PENDING}) DESC LIMIT 1`,
      ),
    ).toEqual([["En revisión", "Recibida"]]);
  });

  it("returns the counted label group from an aggregate in HAVING", () => {
    expect(
      _groupsOf(
        `SELECT "Responsable" FROM t0 GROUP BY 1 HAVING count(*) FILTER (WHERE ${PENDING}) > 2`,
      ),
    ).toEqual([["En revisión", "Recibida"]]);
  });

  it.each([
    [
      "a subquery",
      `SELECT count(*) FROM (SELECT * FROM t0 WHERE ${PENDING}) AS p`,
    ],
    [
      "a named query",
      `WITH p AS (SELECT * FROM t0 WHERE ${PENDING}) SELECT count(*) FROM p`,
    ],
    [
      "a renamed column",
      `WITH p AS (SELECT "Estado" AS e FROM t0) SELECT count(*) FROM p WHERE e IN ('En revisión', 'Recibida')`,
    ],
    [
      "a scalar subquery",
      `SELECT (SELECT count(*) FROM t0 WHERE ${PENDING}) AS n`,
    ],
    [
      "IN over a subquery",
      `SELECT count(*) FROM t1 WHERE "id" IN (SELECT "id" FROM t0 WHERE ${PENDING})`,
    ],
    [
      "a join",
      `SELECT count(*) FROM t1 JOIN t0 AS a ON a."id" = "z" AND a.${PENDING}`,
    ],
  ])(
    "includes the counted label group for a condition inside %s",
    (_form, sql) => {
      expect(_groupsOf(sql)).toContainEqual(["En revisión", "Recibida"]);
    },
  );

  it("does not attribute an unrelated nested source's qualified column", () => {
    expect(
      _count(
        `SELECT count(*) FROM t0 a WHERE EXISTS (SELECT 1 FROM t1 b WHERE b."Estado" = 'Cerrada')`,
      ),
    ).toEqual({ kind: "read", columns: [] });
  });

  it("returns the shared column's counted label group in an independent nested query", () => {
    expect(
      _groupsOf(
        `SELECT count(*) FROM t1 b WHERE EXISTS (SELECT 1 FROM t0 a WHERE a."Estado" = 'Cerrada')`,
      ),
    ).toEqual([["Cerrada"]]);
  });

  it("returns unclear when an unrelated nested source uses an unqualified column", () => {
    expect(
      _count(
        `SELECT count(*) FROM t0 a WHERE EXISTS (SELECT 1 FROM t1 b WHERE "Estado" = 'Cerrada')`,
      ),
    ).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("does not attribute another joined table's qualified column to the shared table", () => {
    expect(
      _count(
        `SELECT count(*) FROM t0 a JOIN t1 b ON a.id = b.id WHERE b."Estado" = 'Cerrada'`,
      ),
    ).toEqual({ kind: "read", columns: [] });
  });

  it("returns the shared table's counted label group in an inner join", () => {
    expect(
      _groupsOf(
        `SELECT count(*) FROM t0 a JOIN t1 b ON a.id = b.id WHERE a."Estado" = 'Cerrada'`,
      ),
    ).toEqual([["Cerrada"]]);
  });

  it("returns unclear for an ambiguous unqualified column in a join", () => {
    expect(
      _count(
        `SELECT count(*) FROM t0 a JOIN t1 b ON a.id = b.id WHERE "Estado" = 'Cerrada'`,
      ),
    ).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("does not narrow preserved rows using a left join condition", () => {
    expect(
      _count(
        `SELECT count(*) FROM t0 a LEFT JOIN t1 b ON a.id = b.id AND a."Estado" = 'Cerrada'`,
      ),
    ).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("returns unclear when two joined shared tables have the same column", () => {
    expect(
      ColumnLabelCounts.getFromSql({
        sql: `SELECT count(*) FROM "${TABLE}" a JOIN "${OTHER_TABLE}" b ON a.id = b.id WHERE b."Estado" = 'Cerrada'`,
        lists: [
          { tableName: TABLE, columnName: "Estado", labels: LABELS },
          { tableName: OTHER_TABLE, columnName: "Estado", labels: LABELS },
        ],
      }),
    ).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("combines the conditions of a query and the one it reads from", () => {
    expect(
      _groupsOf(
        `WITH p AS (SELECT * FROM t0 WHERE "Estado" <> 'Cerrada') SELECT count(*) FROM p WHERE "Estado" <> 'Atendida'`,
      ),
    ).toEqual([["En revisión", "Recibida"]]);
  });

  it("keeps two groups counted side by side apart", () => {
    expect(
      _groupsOf(
        `SELECT count(*) FILTER (WHERE ${PENDING}) AS a, count(*) FILTER (WHERE "Estado" = 'Cerrada') AS b FROM t0`,
      ),
    ).toEqual([["En revisión", "Recibida"], ["Cerrada"]]);
  });

  it("returns separate counted label groups for each side of a UNION ALL", () => {
    expect(
      _groupsOf(
        `SELECT 1 FROM t0 WHERE ${PENDING} UNION ALL SELECT 2 FROM t0 WHERE "Estado" = 'Cerrada'`,
      ),
    ).toEqual([["En revisión", "Recibida"], ["Cerrada"]]);
  });

  it.each([
    ["shows the column", `SELECT "Estado", count(*) FROM t0 GROUP BY 1`],
    [
      "does not use the column",
      `SELECT count(*) FROM t0 WHERE "Zona" = 'Norte'`,
    ],
    ["counts the column's values", `SELECT count(DISTINCT "Estado") FROM t0`],
    [
      "only drops empty cells",
      `SELECT count(*) FROM t0 WHERE "Estado" IS NOT NULL`,
    ],
    [
      "sorts by a custom order",
      `SELECT "Estado" FROM t0 ORDER BY CASE "Estado" WHEN 'Recibida' THEN 1 ELSE 2 END`,
    ],
    [
      "matches no label",
      `SELECT count(*) FROM t0 WHERE "Estado" = 'Pendiente'`,
    ],
    [
      "names a text that looks like SQL",
      `SELECT 'GROUP BY ALL "Estado"' FROM t0`,
    ],
  ])("names no labels when the query %s", (_case, sql) => {
    expect(_groupsOf(sql)).toEqual([]);
  });

  it.each([
    [
      "a regular expression",
      `SELECT count(*) FROM t0 WHERE regexp_matches("Estado", 'rev')`,
    ],
    [
      "a CASE that renames labels",
      `SELECT CASE WHEN ${PENDING} THEN 'Pendiente' ELSE 'Cerrada' END AS g, count(*) FROM t0 GROUP BY 1`,
    ],
    [
      "a condition shown as a column",
      `SELECT ${PENDING} AS p, count(*) FROM t0 GROUP BY 1`,
    ],
    [
      "a list read from another table",
      `SELECT count(*) FROM t0 WHERE "Estado" IN (SELECT s FROM t1)`,
    ],
    [
      "a changed name used again",
      `WITH p AS (SELECT lower("Estado") AS e FROM t0) SELECT count(*) FROM p WHERE e = 'recibida'`,
    ],
    [
      "SQL the parser does not know",
      `FROM t0 SELECT count(*) WHERE ${PENDING}`,
    ],
  ])("says it cannot read %s", (_case, sql) => {
    expect(_count(sql)).toEqual({ kind: "unclear", columnNames: ["Estado"] });
  });

  it("ignores a shared column of a table the query does not read", () => {
    expect(
      ColumnLabelCounts.getFromSql({
        sql: `SELECT count(*) FROM "${OTHER_TABLE}" WHERE regexp_matches("Estado", 'x')`,
        lists: [{ tableName: TABLE, columnName: "Estado", labels: LABELS }],
      }),
    ).toEqual({ kind: "read", columns: [] });
  });

  it("returns the counted label containing a quote", () => {
    expect(
      ColumnLabelCounts.getFromSql({
        sql: `SELECT count(*) FROM "${TABLE}" WHERE "Tipo" = 'Punto d''eau'`,
        lists: [
          {
            tableName: TABLE,
            columnName: "Tipo",
            labels: ["Otro", "Punto d'eau"],
          },
        ],
      }),
    ).toEqual({
      kind: "read",
      columns: [{ columnName: "Tipo", groups: [["Punto d'eau"]] }],
    });
  });
});
