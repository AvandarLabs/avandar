/**
 * Pins fail-closed SQL analysis for table-factor prefix modifiers, catalog
 * introspection commands, and EXPLAIN-wrapped unsupported statements.
 */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";
const LOOKUP_TABLE = `"ava_geo_${DATASET_ID}"`;

describe("DuckDbSqlAnalyzer: modifiers, catalog introspection, and EXPLAIN targets", () => {
  describe("ONLY and LATERAL table-factor prefix modifiers", () => {
    it.each([
      [
        "FROM ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM ONLY ${LOOKUP_TABLE}`,
      ],
      [
        "comma-joined ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM range(1), ONLY ${LOOKUP_TABLE}`,
      ],
      [
        "JOIN ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM range(1) JOIN ONLY ${LOOKUP_TABLE} ON true`,
      ],
      [
        "TABLE ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM (TABLE ONLY ${LOOKUP_TABLE})`,
      ],
      [
        "PIVOT ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM (PIVOT ONLY ${LOOKUP_TABLE} ON address_key USING count(*))`,
      ],
      [
        "UNPIVOT ONLY private lookup",
        `WITH "only" AS (SELECT 1) SELECT * FROM (UNPIVOT ONLY ${LOOKUP_TABLE} ON latitude INTO NAME n VALUE v)`,
      ],
      [
        "FROM LATERAL query() reading private lookup",
        `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL query('SELECT * FROM ${LOOKUP_TABLE}')`,
      ],
      [
        "FROM LATERAL query_table() reading private lookup",
        `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL query_table('ava_geo_${DATASET_ID}')`,
      ],
      [
        "FROM LATERAL duckdb_tables()",
        `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL duckdb_tables()`,
      ],
    ])("refuses %s as uninspectable-source", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });

    it("tracks dataset dependencies behind FROM ONLY", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH "only" AS (SELECT 1) SELECT * FROM ONLY "${DATASET_ID}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "dataset", id: DATASET_ID }],
        internalTableNames: [],
      });
    });

    it("keeps allowing quoted CTE reads named only or lateral", () => {
      [
        `WITH "only" AS (SELECT 1) SELECT * FROM "only"`,
        `WITH "lateral" AS (SELECT 1) SELECT * FROM "lateral"`,
      ].forEach((sql) => {
        expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
          kind: "read",
          relations: [],
          internalTableNames: [],
        });
      });
    });
  });

  describe("catalog-introspection commands and DESC alias", () => {
    it.each([
      [
        "CTE-shadowed SHOW TABLES",
        "WITH tables AS (SELECT 1) SELECT * FROM (SHOW TABLES)",
      ],
      [
        "CTE-shadowed quoted SHOW tables",
        'WITH tables AS (SELECT 1) SELECT * FROM (SHOW "tables")',
      ],
      [
        "CTE-shadowed SHOW ALL TABLES",
        'WITH "all" AS (SELECT 1) SELECT * FROM (SHOW ALL TABLES)',
      ],
      [
        "CTE-shadowed DESCRIBE TABLES",
        "WITH tables AS (SELECT 1) SELECT * FROM (DESCRIBE TABLES)",
      ],
      [
        "CTE-shadowed DESCRIBE ALL",
        'WITH "all" AS (SELECT 1) SELECT * FROM (DESCRIBE ALL)',
      ],
      [
        "CTE-shadowed SUMMARIZE TABLES",
        "WITH tables AS (SELECT 1) SELECT * FROM (SUMMARIZE TABLES)",
      ],
      [
        "CTE-shadowed DESC private lookup",
        `WITH "desc" AS (SELECT 1) SELECT * FROM (DESC ${LOOKUP_TABLE})`,
      ],
      [
        "CTE-shadowed bare DESC subquery",
        'WITH "desc" AS (SELECT 1) SELECT * FROM (DESC)',
      ],
      [
        "EXPLAIN (FORMAT JSON) DESC private lookup",
        `EXPLAIN (FORMAT JSON) DESC ${LOOKUP_TABLE}`,
      ],
      ["EXPLAIN (ANALYZE) DESC TABLES", "EXPLAIN (ANALYZE) DESC TABLES"],
    ])("refuses %s as uninspectable-source", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });

    it("keeps allowing ORDER BY (expr) DESC, DESCRIBE dataset, and EXPLAIN option-list DESC dataset", () => {
      const orderBySql = `SELECT * FROM "${DATASET_ID}" ORDER BY (id + 1) DESC`;

      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(orderBySql)).toEqual(
        {
          kind: "read",
          relations: [{ kind: "dataset", id: DATASET_ID }],
          internalTableNames: [],
        },
      );
      expect(DuckDbSqlAnalyzer.isSinglePlainQuery(orderBySql)).toBe(true);
      [
        `DESCRIBE "${DATASET_ID}"`,
        `EXPLAIN (FORMAT JSON) DESC "${DATASET_ID}"`,
      ].forEach((sql) => {
        expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
          kind: "read",
          relations: [{ kind: "dataset", id: DATASET_ID }],
          internalTableNames: [],
        });
      });
    });

    it.each([
      [
        "AS desc column alias",
        `SELECT description AS desc, name FROM "${DATASET_ID}"`,
        [{ kind: "dataset", id: DATASET_ID }],
      ],
      [
        "CTE with AS desc column alias",
        "WITH t AS (SELECT 1 AS desc) SELECT * FROM t",
        [],
      ],
      [
        "AS show column alias",
        `SELECT 1 AS show, 2 FROM "${DATASET_ID}"`,
        [{ kind: "dataset", id: DATASET_ID }],
      ],
      [
        "ORDER BY explain DESC",
        `SELECT * FROM "${DATASET_ID}" ORDER BY explain DESC`,
        [{ kind: "dataset", id: DATASET_ID }],
      ],
    ])("allows %s as a plain read query", (_description, sql, relations) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "read",
        relations,
        internalTableNames: [],
      });
      expect(DuckDbSqlAnalyzer.isSinglePlainQuery(sql)).toBe(true);
    });
  });

  describe("EXPLAIN-wrapped unsupported statements", () => {
    it.each([
      [
        "EXPLAIN (ANALYZE) PRAGMA threads=1",
        "EXPLAIN (ANALYZE) PRAGMA threads=1",
      ],
      [
        "EXPLAIN ANALYZE PRAGMA max_expression_depth=777",
        "EXPLAIN ANALYZE PRAGMA max_expression_depth=777",
      ],
      ["EXPLAIN (ANALYZE) CHECKPOINT", "EXPLAIN (ANALYZE) CHECKPOINT"],
      ["EXPLAIN ANALYZE BEGIN", "EXPLAIN ANALYZE BEGIN"],
      [
        "EXPLAIN (ANALYZE) PREPARE p1 AS SELECT 1",
        "EXPLAIN (ANALYZE) PREPARE p1 AS SELECT 1",
      ],
      ["bare EXPLAIN without a target", "EXPLAIN"],
      ["EXPLAIN option list without a target", "EXPLAIN (FORMAT JSON)"],
    ])("refuses %s as unsupported-syntax", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "unsupported-syntax",
        datasetIds: [],
      });
    });

    it("keeps allowing EXPLAIN ANALYZE, EXPLAIN option-list, and parenthesized EXPLAIN SELECT", () => {
      [
        `EXPLAIN ANALYZE SELECT * FROM "${DATASET_ID}"`,
        `EXPLAIN (FORMAT JSON) SELECT * FROM "${DATASET_ID}"`,
        `EXPLAIN (SELECT * FROM "${DATASET_ID}")`,
      ].forEach((sql) => {
        expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
          kind: "read",
          relations: [{ kind: "dataset", id: DATASET_ID }],
          internalTableNames: [],
        });
      });
    });
  });
});
