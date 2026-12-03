/**
 * Pins needed-column attribution for statements that name two or more
 * datasets, read through `getNeededColumnsFromQuery`.
 */

import { describe, expect, it } from "vitest";
import {
  A_TABLE,
  AGE_COLUMN,
  B_DATASET_ID,
  B_TABLE,
  BOTH_DATASETS_ALL,
  CONCEPT_PLAN,
  CONCEPT_TABLE,
  DATASET_ID,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/__tests__/neededColumns.fixtures";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

const C_DATASET_ID = "dddddddd-4444-4444-8444-dddddddddddd" as Dataset.Id;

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
