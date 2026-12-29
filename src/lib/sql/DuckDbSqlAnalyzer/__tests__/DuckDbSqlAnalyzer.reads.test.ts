/** Tests dataset dependency extraction from SQL table references. */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";
const JOINED_DATASET_ID = "33333333-3333-4333-8333-333333333333";
const LITERAL_ID = "44444444-4444-4444-8444-444444444444";
const CONCEPT_ID = "9a8b7c6d-2222-4333-8444-f6e5d4c3b2a1";

describe("DuckDbSqlAnalyzer: reads and queries", () => {
  it("extracts UUID tables while ignoring UUID string literals", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}" WHERE id = '${LITERAL_ID}'`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("ignores a UUID-shaped CTE alias", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `WITH "${LITERAL_ID}" AS (SELECT * FROM "${DATASET_ID}")
         SELECT * FROM "${LITERAL_ID}"`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("supports DuckDB EXCLUDE, QUALIFY, and PIVOT syntax", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * EXCLUDE (secret) FROM "${DATASET_ID}"
         QUALIFY row_number() OVER () = 1`,
      ),
    ).toEqual([DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `PIVOT "${JOINED_DATASET_ID}" ON category USING sum(value)`,
      ),
    ).toEqual([JOINED_DATASET_ID]);
  });

  it("deduplicates table references in first-seen order", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}"
         JOIN "${JOINED_DATASET_ID}" ON true
         JOIN "${DATASET_ID}" AS repeated ON true`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID]);
  });

  it("extracts every table in a comma-separated FROM clause", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}", "${JOINED_DATASET_ID}"`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM (SELECT * FROM "${DATASET_ID}"), "${JOINED_DATASET_ID}"`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}", "${JOINED_DATASET_ID}" JOIN "${LITERAL_ID}" ON true`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID, LITERAL_ID]);
  });

  it("extracts constant query_table and recursive query sources", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM query_table('${DATASET_ID}')`,
      ),
    ).toEqual([DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM query('SELECT * FROM "${DATASET_ID}" JOIN "${JOINED_DATASET_ID}" ON true')`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID]);
  });

  it("extracts three-part and SUMMARIZE table references", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SUMMARIZE memory.main."${DATASET_ID}"`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("scopes CTE aliases without suppressing qualified real tables", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `WITH "${LITERAL_ID}"(value) AS MATERIALIZED (
           SELECT * FROM "${DATASET_ID}"
         ), "${JOINED_DATASET_ID}"(value) AS NOT MATERIALIZED (
           SELECT * FROM memory.main."${JOINED_DATASET_ID}"
         )
         SELECT * FROM "${LITERAL_ID}"
         JOIN "${JOINED_DATASET_ID}" ON true
         UNION ALL SELECT * FROM memory.main."${LITERAL_ID}"`,
      ),
    ).toEqual([DATASET_ID, JOINED_DATASET_ID, LITERAL_ID]);
  });

  it("rejects dynamic table and query sources without returning partial IDs", () => {
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}", query_table(dataset_name)`,
      );
    }).toThrow(/dynamic/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM query('SELECT * FROM "' || dataset_name)`,
      );
    }).toThrow(/dynamic/i);
  });

  it("does not read the FROM inside EXTRACT, TRIM, SUBSTRING, or OVERLAY as a table", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT date_trunc('month', "date") AS month, SUM("deaths")
         FROM "${DATASET_ID}"
         WHERE EXTRACT(year FROM "date") = 2022
         GROUP BY 1`,
      ),
    ).toEqual([DATASET_ID]);
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT extract(MONTH FROM "date"), TRIM(BOTH ' ' FROM "county"),
           SUBSTRING("county" FROM 1 FOR 3),
           OVERLAY("county" PLACING 'x' FROM 2 FOR 1)
         FROM "${DATASET_ID}"`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("still analyzes a subquery nested inside EXTRACT", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT EXTRACT(year FROM (SELECT max("date") FROM "${JOINED_DATASET_ID}"))
         FROM "${DATASET_ID}"`,
      ),
    ).toEqual([JOINED_DATASET_ID, DATASET_ID]);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT EXTRACT(year FROM (SELECT max("date") FROM read_csv('x.csv')))
         FROM "${DATASET_ID}"`,
      );
    }).toThrow(/uninspectable-source/);
  });

  it("treats json_each like unnest when exploding a UUID table's JSON", () => {
    expect(
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM "${DATASET_ID}", json_each('{"features":[]}')`,
      ),
    ).toEqual([DATASET_ID]);
  });

  it("rejects mutating statements and uninspectable table functions", () => {
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `CREATE TABLE "${LITERAL_ID}" AS SELECT * FROM "${DATASET_ID}"`,
      );
    }).toThrow(/mutating/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM dataset_macro('${DATASET_ID}')`,
      );
    }).toThrow(/inspect/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        `SELECT * FROM read_parquet('${DATASET_ID}.parquet')`,
      );
    }).toThrow(/inspect/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        "SELECT * FROM workspace_alias",
      );
    }).toThrow(/inspect/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(
        "SELECT * FROM query_table('workspace_alias')",
      );
    }).toThrow(/inspect/i);
  });

  it("rejects empty and unrecognized statements", () => {
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences("");
    }).toThrow(/invalid/i);
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences("arbitrary words");
    }).toThrow(/invalid/i);
  });

  it("retains every known source before a nested dynamic boundary", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM query('SELECT * FROM "${DATASET_ID}", query_table(dataset_name)')`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "dynamic-query",
      datasetIds: [DATASET_ID],
    });
  });

  it("distinguishes mutation targets from read sources", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `CREATE TABLE "${LITERAL_ID}" AS SELECT * FROM "${DATASET_ID}"`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [DATASET_ID],
      mutatedDatasetIds: [LITERAL_ID],
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `DELETE FROM "${JOINED_DATASET_ID}"`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [JOINED_DATASET_ID],
      mutatedDatasetIds: [JOINED_DATASET_ID],
    });
  });

  // `generateIndividuals` stages rows with CREATE TABLE AS SELECT. The
  // read-only entry point refuses mutating SQL, so the session has to ask
  // for the datasets the statement *reads* rather than for a SELECT list.
  it("returns the datasets a CREATE TABLE AS SELECT reads", () => {
    const stagingSql =
      `DROP TABLE IF EXISTS "ava_staging_individuals_${CONCEPT_ID}";\n` +
      `CREATE TABLE "ava_staging_individuals_${CONCEPT_ID}" AS ` +
      `SELECT * FROM "${DATASET_ID}"`;

    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(stagingSql);
    }).toThrow(/mutating/i);
    expect(DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(stagingSql)).toEqual([
      DATASET_ID,
    ]);
  });

  it("tracks COPY relations according to transfer direction", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `COPY '${DATASET_ID}' TO '${DATASET_ID}.temp' (FORMAT 'parquet', COMPRESSION 'ZSTD')`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [DATASET_ID],
      mutatedDatasetIds: [],
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `COPY '${DATASET_ID}' FROM 'dataset.parquet'`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [],
      mutatedDatasetIds: [DATASET_ID],
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `COPY (SELECT * FROM "${DATASET_ID}" JOIN "${JOINED_DATASET_ID}" ON true) TO 'dataset.parquet'`,
      ),
    ).toEqual({
      kind: "mutating",
      readDatasetIds: [DATASET_ID, JOINED_DATASET_ID],
      mutatedDatasetIds: [],
    });
  });

  it("rejects non-UUID single-quoted COPY relations", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        "COPY 'workspace_alias' TO 'dataset.parquet'",
      ),
    ).toMatchObject({ kind: "unsafe" });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        "COPY 'workspace_alias' FROM 'dataset.parquet'",
      ),
    ).toMatchObject({ kind: "unsafe" });
  });

  it("rejects non-UUID unquoted COPY FROM relations", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        "COPY workspace_alias FROM 'dataset.parquet'",
      ),
    ).toMatchObject({ kind: "unsafe" });
  });

  it("rejects non-UUID double-quoted COPY FROM relations", () => {
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `COPY "workspace_alias" FROM 'dataset.parquet'`,
      ),
    ).toMatchObject({ kind: "unsafe" });
  });

  it("rejects private location lookup names as uninspectable-source for SELECT, COPY, and nested reads", () => {
    const lookupTable = `ava_geo_${DATASET_ID}`;
    const selectSql = `SELECT * FROM "${lookupTable}"`;
    const nestedQuerySql = `SELECT * FROM query('SELECT * FROM "${lookupTable}"')`;
    const uninspectableStatements = [
      selectSql,
      `COPY "${lookupTable}" TO 'lookup.parquet'`,
      `COPY "${lookupTable}" FROM 'lookup.parquet'`,
      `COPY (SELECT * FROM "${lookupTable}") TO 'lookup.parquet'`,
      nestedQuerySql,
      `SELECT * FROM query_table('${lookupTable}')`,
    ];

    uninspectableStatements.forEach((sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });
    expect(
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
        `SELECT * FROM "${DATASET_ID}" WHERE id IN (SELECT address_key FROM "${lookupTable}")`,
      ),
    ).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [DATASET_ID],
    });
    expect(() => {
      DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(selectSql);
    }).toThrow(/uninspectable-source/);
    expect(() => {
      DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(nestedQuerySql);
    }).toThrow(/uninspectable-source/);
  });

  it.each([
    "where",
    "qualify",
    "limit",
    "order",
    "group",
    "having",
    "window",
    "union",
  ])(
    "keeps scanning comma-joined sources after a dot-qualified r.%s inside JOIN ON",
    (memberName) => {
      const lookupTable = `ava_geo_${DATASET_ID}`;
      const sql = `SELECT * FROM (SELECT 1 AS "${memberName}") r JOIN range(1) t ON r.${memberName} = 1, "${lookupTable}"`;

      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    },
  );

  it("refuses private location lookup names inside self-shadowing and recursive CTEs, including dot-qualified r.union", () => {
    const lookupTable = `ava_geo_${DATASET_ID}`;
    const cteStatements = [
      `WITH "${lookupTable}" AS (SELECT * FROM "${lookupTable}") SELECT * FROM "${lookupTable}"`,
      `WITH RECURSIVE "${lookupTable}" AS (SELECT * FROM "${lookupTable}" UNION ALL SELECT * FROM "${lookupTable}") SELECT * FROM "${lookupTable}"`,
      `WITH RECURSIVE "${lookupTable}" AS (SELECT r.union, t.* FROM (SELECT 1 AS "union") r, "${lookupTable}" t) SELECT * FROM "${lookupTable}"`,
    ];

    cteStatements.forEach((sql) => {
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "uninspectable-source",
        datasetIds: [],
      });
    });
  });
});
