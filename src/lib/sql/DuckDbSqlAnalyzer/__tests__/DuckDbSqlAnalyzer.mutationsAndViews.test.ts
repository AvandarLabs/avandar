/** Tests dataset dependency extraction from SQL table references. */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";
const JOINED_DATASET_ID = "33333333-3333-4333-8333-333333333333";
const LITERAL_ID = "44444444-4444-4444-8444-444444444444";
const CONCEPT_ID = "9a8b7c6d-2222-4333-8444-f6e5d4c3b2a1";

describe("DuckDbSqlAnalyzer: mutations, views, and internal tables", () => {
  it("tracks DELETE and MERGE USING sources", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `DELETE FROM "${DATASET_ID}" USING "${JOINED_DATASET_ID}", "${LITERAL_ID}" WHERE true`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [DATASET_ID, JOINED_DATASET_ID, LITERAL_ID],
      mutatedDatasetIds: [DATASET_ID],
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `MERGE INTO "${DATASET_ID}" USING "${JOINED_DATASET_ID}" ON true WHEN MATCHED THEN UPDATE SET value = 1`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [JOINED_DATASET_ID],
      mutatedDatasetIds: [DATASET_ID],
    });
  });

  it("tracks both sides of a table rename", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `ALTER TABLE "${DATASET_ID}" RENAME TO "${JOINED_DATASET_ID}"`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [],
      mutatedDatasetIds: [DATASET_ID, JOINED_DATASET_ID],
    });
  });

  it("rejects unsupported comma-separated mutation targets", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `DROP TABLE "${DATASET_ID}", "${JOINED_DATASET_ID}"`,
      ),
    ).toMatchObject({ kind: "unsafe" });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `TRUNCATE "${DATASET_ID}", "${JOINED_DATASET_ID}"`,
      ),
    ).toMatchObject({ kind: "unsafe" });
  });

  it("returns a prefixed concept table as a concept relation", () => {
    const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
      `SELECT * FROM "concept_${CONCEPT_ID}"`,
    );

    expect(analysis).toEqual({
      kind: "read",
      relations: [{ kind: "concept", id: CONCEPT_ID }],
      internalTableNames: [],
    });
  });

  it("returns a bare uuid table as a dataset relation", () => {
    const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
      `SELECT * FROM "${DATASET_ID}"`,
    );

    expect(analysis).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [],
    });
  });

  it("keeps concept tables out of the dataset-only entry point", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}" JOIN "concept_${CONCEPT_ID}" ON true`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("does not interpret strings or quoted identifiers as keywords", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT 'FROM', "join" FROM "${DATASET_ID}"`,
      ),
    ).toEqual([DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `ALTER TABLE "${DATASET_ID}" ALTER value TYPE VARCHAR USING concat('FROM', "join")`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [],
      mutatedDatasetIds: [DATASET_ID],
    });
  });
  // An `ava_rows_<datasetId>` view reads the dataset's own registered parquet
  // file, so it has to be reported as a read of that dataset. Reporting it as
  // an opaque internal table would let raw SQL reach a dataset the workspace
  // allowlist never authorized, and reporting nothing at all (which is what
  // happened before) refuses the statement outright, which silently disables
  // every `first` value picker.
  it("reads a row-numbered view as a read of the dataset it exposes", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "ava_rows_${DATASET_ID}" dataset`,
      ),
    ).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [],
    });
  });

  // The positive control for the case above: the prefix alone must not make a
  // name inspectable. Only a real dataset id behind it does.
  it("still refuses a row-numbered name that is not a dataset id", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "ava_rows_whatever"`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
  });

  // An `ava_raw_<datasetId>` view reads the same registered file as the
  // dataset's public view, without its conversions, so it is a read of that
  // dataset exactly as an `ava_rows_` view is.
  it("reads a raw-values view as a read of the dataset it exposes", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT "GENDER", count(*) FROM "ava_raw_${DATASET_ID}" GROUP BY 1`,
      ),
    ).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [],
    });
  });

  it("still refuses a raw-values name that is not a dataset id", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "ava_raw_whatever"`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
  });

  // The concept spine is deliberately not a relation name, so a statement that
  // names one cannot be analyzed. That is what forces the concept view's
  // definition to be run as trusted internal SQL, and it is also what stops raw
  // user SQL from reading another workspace's spine out of the shared catalog.
  it("refuses a statement that names a concept spine table", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "concept_${CONCEPT_ID}__individuals"`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
  });
  // Individual generation stages its rows in `ava_staging_individuals_<id>`
  // and reads that table back through `runRawQuery`, so the analyzer accepts
  // it. It reads no dataset of its own, so it contributes no relation. It is
  // reported by name, so a caller that allows only datasets can refuse it.
  it("reads an individuals staging table as an internal table naming no relation", () => {
    const stagingTableName = `ava_staging_individuals_${CONCEPT_ID}`;

    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "${stagingTableName}" LIMIT 1000`,
      ),
    ).toEqual({
      kind: "read",
      relations: [],
      internalTableNames: [stagingTableName],
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `DESCRIBE "${stagingTableName}"`,
      ),
    ).toEqual({
      kind: "read",
      relations: [],
      internalTableNames: [stagingTableName],
    });
  });

  it("reports an internal table beside the datasets a statement reads", () => {
    const stagingTableName = `ava_staging_individuals_${CONCEPT_ID}`;

    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "${DATASET_ID}" JOIN "${stagingTableName}" ON true`,
      ),
    ).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [stagingTableName],
    });
  });

  it("reports the reject tables as internal tables", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM reject_errors`,
      ),
    ).toEqual({
      kind: "read",
      relations: [],
      internalTableNames: ["reject_errors"],
    });
  });

  it("reports an internal table read inside query()", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM query('SELECT * FROM reject_scans')`,
      ),
    ).toEqual({
      kind: "read",
      relations: [],
      internalTableNames: ["reject_scans"],
    });
  });

  // A CTE name, a subquery, and a table function name no table of their own.
  it("reports no internal table for a CTE, a subquery, or a table function", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `WITH recent AS (SELECT * FROM "${DATASET_ID}")
         SELECT * FROM recent JOIN (SELECT 1 AS id FROM range(3)) other ON true`,
      ),
    ).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [],
    });
  });

  it("refuses a staging name whose suffix is not a UUID", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "ava_staging_individuals_secret"`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
  });

  // The staging table is a bare local table, so a qualified name is something
  // else entirely and must not inherit its exemption.
  it("still refuses a qualified name ending in a staging table name", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM other."ava_staging_individuals_${CONCEPT_ID}"`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
  });

  it("refuses DML and DDL mutations targeting uninspectable tables as uninspectable-source", () => {
    const lookupTable = `ava_geo_${DATASET_ID}`;
    const statements = [
      `UPDATE "${lookupTable}" SET latitude = latitude RETURNING *`,
      `ALTER TABLE "${lookupTable}" RENAME TO "reject_errors"`,
      `ALTER TABLE "${DATASET_ID}" RENAME TO "${lookupTable}"`,
      `INSERT INTO "${lookupTable}" VALUES ('evil', 0, 0, 'manual') RETURNING *`,
      `DROP TABLE "${lookupTable}"`,
      `TRUNCATE "${lookupTable}"`,
      `MERGE INTO "${lookupTable}" USING (VALUES (1)) t(x) ON false WHEN NOT MATCHED THEN DO NOTHING`,
      `DROP TABLE other.reject_errors`,
      `DROP TABLE other."ava_staging_individuals_${CONCEPT_ID}"`,
    ];

    statements.forEach((sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });
  });

  it("still allows mutations targeting single-part inspectable internal tables", () => {
    const statements = [
      "DROP TABLE IF EXISTS reject_errors",
      "DROP TABLE IF EXISTS reject_scans",
      `DROP TABLE IF EXISTS "ava_staging_individuals_${CONCEPT_ID}"`,
    ];

    statements.forEach((sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "mutating",
        readDatasetIds: [],
        mutatedDatasetIds: [],
      });
    });
  });
});
