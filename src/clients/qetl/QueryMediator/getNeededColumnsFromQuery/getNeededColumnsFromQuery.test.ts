/** Pins needed-column attribution from SQL and from concept plans. */

import { describe, expect, it } from "vitest";
import {
  A_TABLE,
  AGE_COLUMN,
  B_DATASET_ID,
  B_TABLE,
  BOTH_DATASETS_ALL,
  CONCEPT_ID,
  CONCEPT_PLAN,
  CONCEPT_TABLE,
  DATASET_ID,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/__tests__/neededColumns.fixtures";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

/** Needed columns for SQL over datasets A and B, with no concept relations. */
function _getTwoDatasetNeededColumns(
  rawSql: string,
): ReturnType<typeof getNeededColumnsFromQuery> {
  return getNeededColumnsFromQuery({
    rawSql,
    datasetIds: [DATASET_ID, B_DATASET_ID],
    conceptRelations: [],
  });
}

describe("getNeededColumnsFromQuery", () => {
  it("takes identifier plus attribute columns from a concept plan even when the SQL names no dataset", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [CONCEPT_PLAN],
      }),
    ).toEqual({ [DATASET_ID]: ["age_years", "person_id"] });
  });

  it("takes a per-month field's date column from a concept plan", () => {
    const perMonthPlan: ConceptRelationPlan = {
      ...CONCEPT_PLAN,
      attributeColumns: [
        {
          ...AGE_COLUMN,
          attributeName: "temperature per month",
          selectColumnName: "temperature",
          valueShape: "bucketed_list",
          valuePickerRuleType: "avg",
          bucketGrain: "month",
          bucketColumnName: "visit_date",
          isBucketColumnZoned: false,
        },
      ],
    };

    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [perMonthPlan],
      }),
    ).toEqual({ [DATASET_ID]: ["person_id", "temperature", "visit_date"] });
  });

  it("reads an explicit select list from a single-dataset query", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT "status", "case_id" FROM "${DATASET_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["case_id", "status"] });
  });

  it("fails wide to 'all' for SELECT *", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: "all" });
  });

  it("fails wide to 'all' when the SQL is not a readable statement", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: "not sql",
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: "all" });
  });

  it("unions SQL columns with concept columns for the same dataset", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT "status" FROM "${DATASET_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [CONCEPT_PLAN],
      })[DATASET_ID],
    ).toEqual(["age_years", "person_id", "status"]);
  });

  it("reads past a cast's type name rather than treating it as a column", () => {
    // `DOUBLE` sits where a column sits: an unquoted identifier that is not a
    // function call and is not preceded by `AS`. Requesting it projected a
    // column the Parquet does not have, which failed the whole query with a
    // binder error rather than merely widening the fetch.
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT SUM("cases")::DOUBLE AS total FROM "${DATASET_ID}"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["cases"] });
  });

  it("resolves an ORDER BY name to a select-list alias, not to a column", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT "Admin2", SUM("daily_new_cases")::DOUBLE AS total_cases ` +
          `FROM "${DATASET_ID}" GROUP BY "Admin2" ORDER BY total_cases DESC`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["Admin2", "daily_new_cases"] });
  });

  it("keeps a name that is both an alias and a real column reference", () => {
    // The alias shadows a real column of the same name. The bare reference
    // inside `SUM(...)` is the column, so dropping the name on sight would
    // under-project and break the query.
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT SUM("cases") AS "cases" FROM "${DATASET_ID}" ` +
          `ORDER BY "cases" DESC`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["cases"] });
  });

  it("fails wide when an alias is referenced outside ORDER BY", () => {
    // HAVING resolves aliases in DuckDB but not in every dialect this SQL can
    // be written against, so the name is genuinely ambiguous here. Widening
    // costs bytes; guessing wrong costs the query.
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT "a", SUM("b") AS total FROM "${DATASET_ID}" ` +
          `GROUP BY "a" HAVING total > 5`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: "all" });
  });

  it("returns the aliased dataset's columns when a single dataset is read through an AS alias", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT t."id", t."name" FROM ${A_TABLE} AS t`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["id", "name"] });
  });

  it("keeps a single-dataset self-join narrow", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT p."id", c."name" FROM ${A_TABLE} AS p ` +
          `JOIN ${A_TABLE} AS c ON c."pid" = p."id"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["id", "name", "pid"] });
  });

  it("matches SELECT alias case-insensitively in ORDER BY", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT "Admin2", SUM("cases") AS Total FROM "${DATASET_ID}" ` +
          `GROUP BY "Admin2" ORDER BY total DESC`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["Admin2", "cases"] });
  });

  it("matches uppercase UUID table qualifiers for single and multi-dataset queries", () => {
    const upperA = `"${DATASET_ID.toUpperCase()}"`;
    const upperB = `"${B_DATASET_ID.toUpperCase()}"`;
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT ${upperA}."status" FROM ${upperA}`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["status"] });
    expect(
      _getTwoDatasetNeededColumns(
        `SELECT ${upperA}."id", ${upperB}."name" FROM ${upperA} ` +
          `JOIN ${upperB} ON ${upperA}."id" = ${upperB}."id"`,
      ),
    ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "name"] });
  });

  it.each([
    [`ORDER BY ${A_TABLE}.latitude`, ["id", "latitude"]],
    [`ORDER BY ${A_TABLE}.LATITUDE`, ["LATITUDE", "id"]],
    ["t ORDER BY t.latitude", ["id", "latitude", "t"]],
    ["ORDER BY LATITUDE", ["id"]],
    ["ORDER BY latitude", ["id"]],
    [`ORDER BY ${A_TABLE}.street`, ["id", "street"]],
  ])(
    "reads a qualified name as a source column, not as a same-named alias: %s",
    (tail, neededColumns) => {
      expect(
        getNeededColumnsFromQuery({
          rawSql: `SELECT id AS LATITUDE FROM ${A_TABLE} ${tail}`,
          datasetIds: [DATASET_ID],
          conceptRelations: [],
        }),
      ).toEqual({ [DATASET_ID]: neededColumns });
    },
  );

  describe("NATURAL joins", () => {
    it("widens both datasets joined by NATURAL JOIN", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."x", ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `NATURAL JOIN ${B_TABLE}`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens a dataset NATURAL JOINed to a concept view", () => {
      expect(
        getNeededColumnsFromQuery({
          rawSql: `SELECT "x" FROM ${A_TABLE} NATURAL JOIN ${CONCEPT_TABLE}`,
          datasetIds: [DATASET_ID],
          conceptRelations: [],
        }),
      ).toEqual({ [DATASET_ID]: "all" });
    });
  });
});
