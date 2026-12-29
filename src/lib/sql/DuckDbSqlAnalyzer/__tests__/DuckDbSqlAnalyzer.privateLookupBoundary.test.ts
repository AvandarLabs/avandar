/**
 * Pins fail-closed SQL analysis for expression, set-operator, and CTE-header
 * forms that could otherwise hide private location lookup tables.
 */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";
const JOINED_DATASET_ID = "33333333-3333-4333-8333-333333333333";
const VICTIM_DATASET_ID = "44444444-4444-4444-8444-444444444444";
const LOOKUP_TABLE = `"ava_geo_${DATASET_ID}"`;

describe("DuckDbSqlAnalyzer: private lookup boundary hardening", () => {
  describe("FROM source-list boundaries inside JOIN ON expressions", () => {
    it.each([
      [
        "SELECT with ON conflict = 1",
        `SELECT * FROM (SELECT 1 AS conflict) r JOIN range(1) t ON conflict = 1, ${LOOKUP_TABLE}`,
      ],
      [
        "FROM-first with ON conflict = 1",
        `FROM (SELECT 1 AS conflict) r JOIN range(1) t ON conflict = 1, ${LOOKUP_TABLE} SELECT *`,
      ],
      [
        "INSERT SELECT with ON conflict = 1",
        `INSERT INTO "${JOINED_DATASET_ID}" SELECT 1 FROM (SELECT 1 AS conflict) r JOIN range(1) t ON conflict = 1, ${LOOKUP_TABLE}`,
      ],
      [
        "UNION type cast in JOIN ON",
        `SELECT * FROM range(1) r JOIN range(1) t ON 1::UNION(a INT, b VARCHAR) IS NOT NULL, ${LOOKUP_TABLE}`,
      ],
      [
        "UNION type cast inside list literal in JOIN ON",
        `SELECT * FROM range(1) r JOIN range(1) t ON [1::UNION(a INT, b VARCHAR)] IS NOT NULL, ${LOOKUP_TABLE}`,
      ],
      [
        "bare MERGE with CASE WHEN inside USING subquery",
        `MERGE INTO "${JOINED_DATASET_ID}" USING (SELECT * FROM range(1) r JOIN range(1) t ON CASE WHEN true THEN true END, ${LOOKUP_TABLE}) s ON false WHEN NOT MATCHED THEN INSERT VALUES (1, s.address_key) RETURNING *`,
      ],
      [
        "WITH ... MERGE with CASE WHEN inside USING subquery",
        `WITH c AS (SELECT 1) MERGE INTO "${JOINED_DATASET_ID}" USING (SELECT * FROM range(1) r JOIN range(1) t ON CASE WHEN true THEN true END, ${LOOKUP_TABLE}) s ON false WHEN NOT MATCHED THEN INSERT VALUES (1, s.address_key) RETURNING *`,
      ],
    ])("refuses %s as uninspectable-source", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });

    it("still accepts WITH ... INSERT ... ON CONFLICT DO UPDATE and WITH ... MERGE on dataset tables", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH rows_to_save AS (SELECT * FROM "${JOINED_DATASET_ID}")
           INSERT INTO "${DATASET_ID}" SELECT * FROM rows_to_save
           ON CONFLICT (id) DO UPDATE SET a = 1, b = 2`,
        ),
      ).toEqual({
        kind: "mutating",
        readDatasetIds: [JOINED_DATASET_ID],
        mutatedDatasetIds: [DATASET_ID],
      });
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `WITH c AS (SELECT 1)
           MERGE INTO "${DATASET_ID}" USING "${JOINED_DATASET_ID}" ON true
           WHEN MATCHED THEN UPDATE SET a = 1, b = 2`,
        ),
      ).toEqual({
        kind: "mutating",
        readDatasetIds: [JOINED_DATASET_ID],
        mutatedDatasetIds: [DATASET_ID],
      });
    });
  });

  describe("WITH RECURSIVE set-operator and expression boundaries", () => {
    it.each([
      [
        "AS union column alias",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1 AS union, t.* FROM ${LOOKUP_TABLE} t) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION type cast",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1::UNION(a INT, b VARCHAR) AS u, t.* FROM ${LOOKUP_TABLE} t) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION type cast in list literal",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT [1::UNION(a INT, b VARCHAR)] AS u, t.* FROM ${LOOKUP_TABLE} t) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION BY NAME",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1 AS x UNION BY NAME SELECT * FROM ${LOOKUP_TABLE}) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION ALL BY NAME",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1 AS x UNION ALL BY NAME SELECT * FROM ${LOOKUP_TABLE}) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION DISTINCT BY NAME",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1 AS x UNION DISTINCT BY NAME SELECT * FROM ${LOOKUP_TABLE}) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
      [
        "UNION ALL followed by UNION BY NAME",
        `WITH RECURSIVE ${LOOKUP_TABLE} AS (SELECT 1 AS x UNION ALL SELECT 2 UNION BY NAME SELECT * FROM ${LOOKUP_TABLE}) SELECT * FROM ${LOOKUP_TABLE}`,
      ],
    ])("refuses %s as uninspectable-source", (_description, sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });
  });

  describe("WITH-prefixed mutations and internal table target tightening", () => {
    it.each([
      [
        "WITH delete CTE before UPDATE FROM reject_errors",
        `WITH delete AS (SELECT 1) UPDATE ${LOOKUP_TABLE} SET latitude = latitude FROM reject_errors RETURNING *`,
        [],
      ],
      [
        "WITH delete CTE before UPDATE FROM an owned dataset",
        `WITH delete AS (SELECT 1) UPDATE ${LOOKUP_TABLE} SET latitude = latitude FROM "${JOINED_DATASET_ID}" RETURNING *`,
        [JOINED_DATASET_ID],
      ],
      [
        "WITH delete CTE before INSERT FROM reject_errors",
        `WITH delete AS (SELECT 1) INSERT INTO ${LOOKUP_TABLE} SELECT 'evil', 0, 0, 'manual' FROM reject_errors RETURNING *`,
        [],
      ],
      [
        "multi-CTE header containing a mutating keyword alias before UPDATE",
        `WITH first_cte AS (SELECT 1), delete AS (SELECT 2) UPDATE ${LOOKUP_TABLE} SET latitude = latitude RETURNING *`,
        [],
      ],
      [
        "unrecognized WITH USING KEY header before UPDATE",
        `WITH RECURSIVE delete USING KEY (x) AS (SELECT 1 AS x) UPDATE ${LOOKUP_TABLE} SET latitude = latitude RETURNING *`,
        [],
      ],
      [
        "WITH delete CTE before SELECT",
        `WITH delete AS (SELECT 1) SELECT * FROM "${DATASET_ID}"`,
        [DATASET_ID],
      ],
      [
        "CREATE TABLE reject_errors",
        "CREATE TABLE IF NOT EXISTS reject_errors (x INT)",
        [],
      ],
      [
        "INSERT INTO reject_errors",
        "INSERT INTO reject_errors VALUES (1)",
        [],
      ],
      [
        "CREATE VIEW targeting private lookup with AS TABLE owned dataset",
        `CREATE VIEW ${LOOKUP_TABLE} AS TABLE "${JOINED_DATASET_ID}"`,
        [JOINED_DATASET_ID],
      ],
      [
        "CREATE OR REPLACE TEMP VIEW targeting private lookup with AS TABLE owned dataset",
        `CREATE OR REPLACE TEMP VIEW ${LOOKUP_TABLE} AS TABLE "${JOINED_DATASET_ID}"`,
        [JOINED_DATASET_ID],
      ],
      [
        "CREATE VIEW targeting private lookup with AS WITH ... TABLE",
        `CREATE VIEW ${LOOKUP_TABLE} AS WITH t AS (SELECT 1) TABLE "${JOINED_DATASET_ID}"`,
        [JOINED_DATASET_ID],
      ],
      [
        "CREATE OR REPLACE TEMP VIEW targeting private lookup with UNION ALL TABLE",
        `CREATE OR REPLACE TEMP VIEW ${LOOKUP_TABLE} AS SELECT 1 UNION ALL TABLE "${JOINED_DATASET_ID}"`,
        [JOINED_DATASET_ID],
      ],
      [
        "CREATE OR REPLACE TEMP VIEW targeting private lookup with AS TABLE staging",
        `CREATE OR REPLACE TEMP VIEW ${LOOKUP_TABLE} AS TABLE "ava_staging_individuals_${JOINED_DATASET_ID}"`,
        [],
      ],
      [
        "CREATE VIEW targeting private lookup with AS TABLE staging",
        `CREATE VIEW ${LOOKUP_TABLE} AS TABLE "ava_staging_individuals_${JOINED_DATASET_ID}"`,
        [],
      ],
      [
        "CREATE MACRO with AS TABLE owned dataset",
        `CREATE MACRO sneak() AS TABLE "${JOINED_DATASET_ID}"`,
        [JOINED_DATASET_ID],
      ],
    ])(
      "refuses %s as uninspectable-source",
      (_description, sql, expectedDatasetIds) => {
        expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
          kind: "unsafe",
          reason: "uninspectable-source",
          datasetIds: expectedDatasetIds,
        });
      },
    );

    it("reports the victim dataset in mutatedDatasetIds for CREATE OR REPLACE VIEW AS TABLE", () => {
      expect(
        DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
          `CREATE OR REPLACE VIEW "${VICTIM_DATASET_ID}" AS TABLE "${JOINED_DATASET_ID}"`,
        ),
      ).toEqual({
        kind: "mutating",
        readDatasetIds: [JOINED_DATASET_ID],
        mutatedDatasetIds: [VICTIM_DATASET_ID],
      });
    });
  });
});
