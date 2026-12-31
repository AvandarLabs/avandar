/** Tests dataset dependency extraction from SQL table references. */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";
const JOINED_DATASET_ID = "33333333-3333-4333-8333-333333333333";
const CONCEPT_ID = "9a8b7c6d-2222-4333-8444-f6e5d4c3b2a1";

describe("DuckDbSqlAnalyzer: CTE scopes and syntax", () => {
  describe("sources the keyword list used to miss", () => {
    const conceptRelation = { kind: "concept", id: CONCEPT_ID };

    it.each([
      ["TABLE", `SELECT * FROM (TABLE "concept_${CONCEPT_ID}")`],
      [
        "PIVOT_WIDER",
        `SELECT * FROM (PIVOT_WIDER "concept_${CONCEPT_ID}" ON a USING max(a))`,
      ],
      [
        "PIVOT_LONGER",
        `SELECT * FROM (PIVOT_LONGER "concept_${CONCEPT_ID}" ON a INTO NAME n VALUE v)`,
      ],
      ["SHOW", `SHOW "concept_${CONCEPT_ID}"`],
      [
        "TABLE after UNION ALL",
        `SELECT 1 UNION ALL TABLE "concept_${CONCEPT_ID}"`,
      ],
    ])("reads the relation named after %s", (_keyword, sql) => {
      const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql);

      expect(JSON.stringify(analysis)).toContain(CONCEPT_ID);
      expect(analysis.kind === "read" ? analysis.relations : []).toEqual(
        analysis.kind === "read" ? [conceptRelation] : [],
      );
    });

    it("reads the dataset named after AS TABLE in a CREATE", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `CREATE TABLE "${DATASET_ID}" AS TABLE "${JOINED_DATASET_ID}"`,
        ),
      ).toEqual({
        kind: "mutating",
        readDatasetIds: [JOINED_DATASET_ID],
        mutatedDatasetIds: [DATASET_ID],
      });
    });

    it("does not read the target of a CREATE, DROP, or ALTER TABLE as a source", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `DROP TABLE IF EXISTS "${DATASET_ID}"`,
        ),
      ).toEqual({
        kind: "mutating",
        readDatasetIds: [],
        mutatedDatasetIds: [DATASET_ID],
      });
    });

    it("refuses SHOW of anything that is not a relation", () => {
      ["SHOW TABLES", "SHOW ALL TABLES"].forEach((sql) => {
        expect(
          DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql),
        ).toMatchObject({ kind: "unsafe", reason: "uninspectable-source" });
      });
    });
  });

  describe("common table expression scope", () => {
    it("reads the real view a CTE of the same name selects from", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH "concept_${CONCEPT_ID}" AS (SELECT * FROM "concept_${CONCEPT_ID}")
           SELECT * FROM "concept_${CONCEPT_ID}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });

    it("reads the real staging table a CTE of the same name selects from", () => {
      const stagingTableName = `ava_staging_individuals_${CONCEPT_ID}`;

      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH "${stagingTableName}" AS (SELECT * FROM "${stagingTableName}")
           SELECT * FROM "${stagingTableName}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [],
        internalTableNames: [stagingTableName],
      });
    });

    it("lets a recursive CTE read its own name", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH RECURSIVE counter(n) AS (
             SELECT 1 UNION ALL SELECT n + 1 FROM counter WHERE n < 3
           ) SELECT * FROM counter`,
        ),
      ).toEqual({ kind: "read", relations: [], internalTableNames: [] });
    });

    it("reads the real view in the base term of a recursive CTE of the same name", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH RECURSIVE "concept_${CONCEPT_ID}" AS (
             SELECT * FROM "concept_${CONCEPT_ID}"
             UNION ALL SELECT a + 1 FROM "concept_${CONCEPT_ID}" WHERE a < 3
           ) SELECT * FROM "concept_${CONCEPT_ID}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });

    it("reads the real view in an earlier term of a recursive CTE with several unions", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH RECURSIVE "concept_${CONCEPT_ID}" AS (
             SELECT 1
             UNION ALL SELECT a FROM "concept_${CONCEPT_ID}"
             UNION ALL SELECT a + 1 FROM "concept_${CONCEPT_ID}" WHERE a < 3
           ) SELECT 1`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });

    it("reads the real view when the shadowing CTE is not the first in the list", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH first_cte AS (SELECT 1),
                "concept_${CONCEPT_ID}" AS (SELECT * FROM "concept_${CONCEPT_ID}")
           SELECT * FROM "concept_${CONCEPT_ID}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });

    it("lets a later CTE in the list read an earlier one", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH first_cte AS (SELECT * FROM "${DATASET_ID}"),
                second_cte AS (SELECT * FROM first_cte)
           SELECT * FROM second_cte`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "dataset", id: DATASET_ID }],
        internalTableNames: [],
      });
    });

    it("does not treat a WINDOW definition as a CTE", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `SELECT 'x' FROM range(1) WINDOW "concept_${CONCEPT_ID}" AS (ORDER BY 1)
           UNION ALL SELECT a FROM "concept_${CONCEPT_ID}"`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });
  });

  describe("syntax the tokenizer reads differently from DuckDB", () => {
    it.each([
      [
        "a nested block comment",
        `SELECT 1 /* /* */ ' */, (SELECT max(a) FROM "concept_${CONCEPT_ID}") --'`,
      ],
      ["an unterminated block comment", `SELECT 1 /* never closed`],
      ["an unterminated string", `SELECT 'never closed`],
      ["an E string", `SELECT E'\\'', (SELECT 1 FROM x) --'`],
      ["a lowercase E string", `SELECT e'a'`],
      ["dollar quoting", `SELECT $$'$$, (SELECT 1 FROM x) --'`],
      ["tagged dollar quoting", `SELECT $q$'$q$, (SELECT 1 FROM x) --'`],
      ["a positional parameter", `SELECT $1`],
    ])("refuses %s", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "unsupported-syntax",
        datasetIds: [],
      });
    });

    it("ends a line comment at a carriage return", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `SELECT 1 --x\r, (SELECT max(a) FROM "concept_${CONCEPT_ID}")`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "concept", id: CONCEPT_ID }],
        internalTableNames: [],
      });
    });

    it("keeps accepting quotes, escapes, and dollar signs where they are plain text", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `SELECT 'it''s $$ E''x', "a$b", "e", e_col$1, /* a $$ b */ 1
           FROM "${DATASET_ID}" -- $$ E'
           WHERE name = 'E'`,
        ),
      ).toEqual({
        kind: "read",
        relations: [{ kind: "dataset", id: DATASET_ID }],
        internalTableNames: [],
      });
    });
  });

  describe("unquoted Unicode names and non-breaking spaces", () => {
    it.each([
      ["an accented column", `SELECT café FROM "${DATASET_ID}"`],
      ["a CJK column", `SELECT 城市 FROM "${DATASET_ID}"`],
      ["an accented alias", `SELECT id AS année FROM "${DATASET_ID}"`],
      ["a non-breaking space", `SELECT\u00a0id FROM "${DATASET_ID}"`],
      [
        "a non-breaking space after quotes and comments",
        `SELECT /* café */ 'it''s $1', "a$b" -- it's
         \u00a0AS\u00a0ville FROM "${DATASET_ID}"`,
      ],
    ])("accepts %s as a valid dataset read", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "read",
        relations: [{ kind: "dataset", id: DATASET_ID }],
        internalTableNames: [],
      });
      expect(DuckDbSqlAnalyzer.isSinglePlainQuery(sql)).toBe(true);
    });

    it.each([
      ["ſelect", `SELECT ſelect FROM "${DATASET_ID}"`],
      ["unıon", `SELECT unıon FROM "${DATASET_ID}"`],
      ["inſert", `SELECT inſert FROM "${DATASET_ID}"`],
    ])("does not fold %s to an ASCII SQL keyword", (_name, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "read",
        relations: [{ kind: "dataset", id: DATASET_ID }],
        internalTableNames: [],
      });
    });

    it("does not start a query with a word that only folds to SELECT", () => {
      const sql = `ſelect id FROM "${DATASET_ID}"`;

      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toMatchObject({
        kind: "unsafe",
        reason: "invalid-sql",
      });
      expect(DuckDbSqlAnalyzer.isSinglePlainQuery(sql)).toBe(false);
    });

    it.each([
      ["U+2028", `SELECT id\u2028FROM "${DATASET_ID}"`],
      ["U+2029", `SELECT id\u2029FROM "${DATASET_ID}"`],
      ["U+FEFF", `\uFEFFSELECT id FROM "${DATASET_ID}"`],
      ["U+3000", `SELECT id\u3000FROM "${DATASET_ID}"`],
      ["a section sign", `SELECT § FROM "${DATASET_ID}"`],
      ["an emoji", `SELECT 😀 FROM "${DATASET_ID}"`],
      [
        "an E string after an accented name",
        `SELECT é, e'a' FROM "${DATASET_ID}"`,
      ],
      ["a final non-breaking space", `SELECT id FROM "${DATASET_ID}"\u00a0`],
      [
        "a non-breaking space after a quote in a block comment",
        `SELECT /* it's */ id\u00a0AS ville FROM "${DATASET_ID}"`,
      ],
      [
        "a non-breaking space after dashes in a block comment",
        `SELECT /* a -- b */ id\u00a0AS ville FROM "${DATASET_ID}"`,
      ],
      [
        "a non-breaking space after a dollar sign in a name",
        `SELECT price$\u00a0AS prix FROM "${DATASET_ID}"`,
      ],
    ])("refuses %s as unsupported syntax", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "unsupported-syntax",
        datasetIds: [],
      });
    });
  });
});
