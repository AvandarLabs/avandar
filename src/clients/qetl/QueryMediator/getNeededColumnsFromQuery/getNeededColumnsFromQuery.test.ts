/** Pins needed-column attribution from SQL and from concept plans. */

import { describe, expect, it } from "vitest";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
const B_DATASET_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
const C_DATASET_ID = "dddddddd-4444-4444-8444-dddddddddddd" as Dataset.Id;
const A_TABLE = `"${DATASET_ID}"`;
const B_TABLE = `"${B_DATASET_ID}"`;
const CONCEPT_TABLE = `"concept_${CONCEPT_ID}"`;
const BOTH_DATASETS_ALL = { [DATASET_ID]: "all", [B_DATASET_ID]: "all" };

const AGE_COLUMN: Extract<ConceptAttributeColumn, { kind: "dataset_column" }> =
  {
    kind: "dataset_column",
    attributeId: "attr-age" as ConceptAttribute.Id,
    attributeName: "age",
    selectColumnName: "age_years",
    datasetId: DATASET_ID,
    columnDataType: "bigint",
    primaryKeyColumnName: "person_id",
    valuePickerRuleType: "first",
    valueShape: "single",
  };

const CONCEPT_PLAN: ConceptRelationPlan = {
  ref: { kind: "concept", id: CONCEPT_ID },
  contributingDatasetIds: [DATASET_ID],
  spineRows: [{ externalId: "p1", statusName: "Active" }],
  attributeColumns: [AGE_COLUMN],
};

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

  it("reads columns qualified by a single dataset's AS alias", () => {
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

  describe("multi-dataset statements", () => {
    it("keeps narrow sets when every name is dataset-qualified", () => {
      // Every name is dataset-qualified, so each dataset keeps only the
      // columns its own names read.
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "zone"] });
    });

    it("keeps narrow sets for a fully qualified correlated subquery", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id" FROM ${A_TABLE} WHERE EXISTS (SELECT 1 ` +
            `FROM ${B_TABLE} WHERE ${B_TABLE}."aid" = ${A_TABLE}."id")`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["aid"] });
    });

    it("keeps narrow sets when ORDER BY names a select-list alias", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."zone", SUM(${B_TABLE}."cases") AS total ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ` +
            `ON ${A_TABLE}."id" = ${B_TABLE}."aid" ` +
            `GROUP BY ${A_TABLE}."zone" ORDER BY total DESC`,
        ),
      ).toEqual({
        [DATASET_ID]: ["id", "zone"],
        [B_DATASET_ID]: ["aid", "cases"],
      });
    });

    it("keeps narrow sets when a concept view's columns are qualified by its table name", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone", ${CONCEPT_TABLE}."age" ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id" ` +
            `JOIN ${CONCEPT_TABLE} ` +
            `ON ${CONCEPT_TABLE}."external_id" = ${A_TABLE}."id"`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "zone"] });
    });

    it("widens both datasets when a dataset-qualified struct field is read", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."s"."f", ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a method is called on a dataset-qualified column", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."name".lower(), ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a bare dataset id is read as a whole row", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}, ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("keeps narrow sets when a comma join lists the datasets in FROM", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."y" FROM ${A_TABLE}, ${B_TABLE} ` +
            `WHERE ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "y"] });
    });

    it("widens both datasets when a bare dataset id follows a comma outside FROM", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${B_TABLE}."y", ${A_TABLE} FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a bare column sits beside dataset-qualified ones", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone", "status" ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when both are read through AS aliases", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT a."id", b."zone", ${A_TABLE}."name" FROM ${A_TABLE} AS a ` +
            `JOIN ${B_TABLE} AS b ON a."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when only one is read through an alias", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", b."zone" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} AS b ON ${A_TABLE}."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when they join on a USING column", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."x", ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} USING ("id")`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a subquery reads a bare column", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id" FROM ${A_TABLE} WHERE ${A_TABLE}."id" IN ` +
            `(SELECT "aid" FROM ${B_TABLE} WHERE ${B_TABLE}."zone" = 'x')`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when one is read through a CTE", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `WITH b_rows AS (SELECT "aid", ${B_TABLE}."zone" FROM ${B_TABLE}) ` +
            `SELECT ${A_TABLE}."id", b_rows."zone" FROM ${A_TABLE} ` +
            `JOIN b_rows ON ${A_TABLE}."id" = b_rows."aid"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a table alias is written without AS", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT a."id", ${A_TABLE}."name", ${B_TABLE}."zone" ` +
            `FROM ${A_TABLE} a JOIN ${B_TABLE} b ON a."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("keeps a dataset the SQL does not name at its concept-plan columns", () => {
      const conceptPlanOverC: ConceptRelationPlan = {
        ...CONCEPT_PLAN,
        contributingDatasetIds: [C_DATASET_ID],
        attributeColumns: [{ ...AGE_COLUMN, datasetId: C_DATASET_ID }],
      };

      expect(
        getNeededColumnsFromQuery({
          rawSql:
            `SELECT ${A_TABLE}."id", "status" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
          datasetIds: [DATASET_ID, B_DATASET_ID, C_DATASET_ID],
          conceptRelations: [conceptPlanOverC],
        }),
      ).toEqual({
        ...BOTH_DATASETS_ALL,
        [C_DATASET_ID]: ["age_years", "person_id"],
      });
    });
  });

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
