/**
 * Executed tests for `buildConceptViewSql`: grain, determinism, list columns,
 * NULL handling, joins, and SQL analyzer verdicts.
 */
import { describe, expect, it } from "vitest";
import { buildConceptViewSql } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import {
  AGE,
  CONCEPT_VIEW,
  DATASET_A,
  DATASET_B,
  DEFAULT_WORLD,
  NICKNAME,
  normalizeConceptRow,
  NOTE,
  NOTES,
  queryConceptView,
  REGION,
  seedDefaultConceptWorld,
  SPINE,
  TAGS,
  withConceptView,
} from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/__tests__/buildConceptViewSql.fixtures";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { withDuckDb } from "../../../../../../../tests/integration/queries/executedDuckDb";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

describe("buildConceptViewSql", () => {
  it("emits exactly one row per individual regardless of contributions", async () => {
    const rows = await queryConceptView([AGE, REGION]);

    const ids = rows.map((row) => {
      return row.external_id;
    });

    expect(ids).toEqual(["p1", "p2", "p3"]);
  });

  it("keeps an individual no dataset contributes to, with NULL attributes", async () => {
    const rows = await queryConceptView([AGE, REGION]);

    expect(rows[2]).toEqual({
      external_id: "p3",
      status: "Suspected",
      age: null,
      region: null,
    });
  });

  it("resolves `first` deterministically when a key has several rows", async () => {
    const rows = await queryConceptView([AGE]);

    expect(rows[0]).toEqual({
      external_id: "p1",
      status: "Suspected",
      age: 41,
    });
  });

  it("returns the same `first` value across ten consecutive runs", async () => {
    const results = await Array.from({ length: 10 }).reduce<Promise<unknown[]>>(
      async (previousResultsPromise) => {
        const previousResults = await previousResultsPromise;
        const rows = await queryConceptView([AGE]);
        return [...previousResults, rows[0]?.age];
      },
      Promise.resolve([]),
    );

    const expected = Array.from({ length: 10 }, () => {
      return 41;
    });

    expect(results).toEqual(expected);
  });

  it("breaks a `most_frequent` tie by value rather than arbitrarily", async () => {
    const rows = await queryConceptView([REGION]);

    expect(rows[1]).toEqual({
      external_id: "p2",
      status: "Confirmed",
      region: "East",
    });
  });

  it("collects array attributes in row order and empties to a list", async () => {
    const rows = await queryConceptView([TAGS]);

    expect(rows[0]).toEqual({
      external_id: "p1",
      status: "Suspected",
      tags: ["blue", "green"],
    });
    expect(rows[1]).toEqual({
      external_id: "p2",
      status: "Confirmed",
      tags: ["red"],
    });
    expect(rows[2]).toEqual({
      external_id: "p3",
      status: "Suspected",
      tags: [],
    });
  });

  it("emits an unmapped attribute as a typed NULL column", async () => {
    const rows = await queryConceptView([NOTE]);

    expect(rows[0]).toEqual({
      external_id: "p1",
      status: "Suspected",
      note: null,
    });
  });

  it("emits an unmapped list attribute as an empty typed list", async () => {
    const rows = await queryConceptView([NOTES]);

    expect(
      rows.map((row) => {
        return row.notes;
      }),
    ).toEqual([[], [], []]);
  });

  it("types an unmapped list attribute as a list of its type", async () => {
    const columnTypes = await withConceptView({
      world: DEFAULT_WORLD,
      attributeColumns: [NOTES],
      run: async (connection) => {
        const reader = await connection.runAndReadAll(
          `SELECT DISTINCT typeof("notes") AS column_type FROM "${DEFAULT_WORLD.viewName}"`,
        );
        return reader.getRowObjects();
      },
    });

    expect(columnTypes).toEqual([{ column_type: "VARCHAR[]" }]);
  });

  it("emits SQL the analyzer can only accept as trusted internal SQL", () => {
    const viewSql = buildConceptViewSql({
      viewName: CONCEPT_VIEW,
      spineTableName: SPINE,
      attributeColumns: [AGE, REGION, TAGS, NOTE],
    });

    expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(viewSql)).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [DATASET_A, DATASET_B],
    });
  });

  it("emits columns in a stable order whatever order they arrive in", () => {
    const forward = buildConceptViewSql({
      viewName: CONCEPT_VIEW,
      spineTableName: SPINE,
      attributeColumns: [AGE, REGION, NOTE],
    });
    const reversed = buildConceptViewSql({
      viewName: CONCEPT_VIEW,
      spineTableName: SPINE,
      attributeColumns: [NOTE, REGION, AGE],
    });

    expect(forward).toBe(reversed);
  });

  it("joins to a dataset, then filters, groups, and sorts", async () => {
    const rows = await withDuckDb(async (connection) => {
      await seedDefaultConceptWorld(connection);
      await connection.run(
        buildConceptViewSql({
          viewName: CONCEPT_VIEW,
          spineTableName: SPINE,
          attributeColumns: [AGE, REGION],
        }),
      );
      const reader = await connection.runAndReadAll(`
        SELECT c.region, COUNT(*) AS row_count
        FROM "${CONCEPT_VIEW}" c
        JOIN "${DATASET_B}" d
          ON CAST(c.external_id AS VARCHAR) = CAST(d.hh_id AS VARCHAR)
        WHERE c.region IS NOT NULL
        GROUP BY c.region
        ORDER BY row_count DESC, c.region
      `);
      return reader.getRowObjects().map(normalizeConceptRow);
    });

    expect(rows).toEqual([
      { region: "East", row_count: 2 },
      { region: "North", row_count: 1 },
    ]);
  });

  it("exposes each record's status as the status column", async () => {
    const rows = await queryConceptView([]);

    expect(rows).toEqual([
      { external_id: "p1", status: "Suspected" },
      { external_id: "p2", status: "Confirmed" },
      { external_id: "p3", status: "Suspected" },
    ]);
  });

  it("keeps the spine's status when an attribute column is named status", async () => {
    const rows = await queryConceptView([
      {
        kind: "unmapped",
        attributeId: "attr-status" as ConceptAttribute.Id,
        attributeName: "status",
        duckDbDataType: "VARCHAR",
        valueShape: "single",
      },
    ]);

    expect(rows[1]).toEqual({ external_id: "p2", status: "Confirmed" });
  });

  it("reads the first non-NULL value rather than a leading NULL", async () => {
    const rows = await queryConceptView([NICKNAME]);

    expect(rows[0]).toEqual({
      external_id: "p1",
      status: "Suspected",
      nickname: "Ada",
    });
  });

  it("ignores NULL under most_frequent even when it is the most common cell", async () => {
    const rows = await queryConceptView([
      { ...NICKNAME, valuePickerRuleType: "most_frequent" },
    ]);

    expect(rows[1]).toEqual({
      external_id: "p2",
      status: "Confirmed",
      nickname: "Bo",
    });
  });

  it("leaves NULL values out of a list column", async () => {
    const rows = await queryConceptView([
      { ...NICKNAME, attributeName: "nicknames", valueShape: "list" },
    ]);

    expect(
      rows.map((row) => {
        return row.nicknames;
      }),
    ).toEqual([["Ada"], ["Bo"], []]);
  });
});
