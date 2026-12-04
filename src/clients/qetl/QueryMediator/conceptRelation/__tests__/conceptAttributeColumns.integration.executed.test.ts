/**
 * Executed tests for `makeConceptAttributeColumnsFromMetadata`: core mapping
 * resolution, grain preservation, value rules, and validation failures.
 */
import { describe, expect, it } from "vitest";
import {
  AGE,
  AGE_MAPPING,
  buildAttribute,
  buildMapping,
  buildMetadata,
  CONCEPT_VIEW,
  DATASET_A,
  DATASET_B,
  FULL_CONCEPT,
  HOUSEHOLD_ID,
  HOUSEHOLD_ID_MAPPING,
  normalizeDuckDbRow,
  NOTE,
  PERSON_ID,
  PERSON_ID_MAPPING,
  queryConceptMetadata,
  seedConceptAttributeWorld,
  SPINE,
  TAGS,
  TAGS_MAPPING,
} from "@/clients/qetl/QueryMediator/conceptRelation/__tests__/conceptAttributeColumns.fixtures";
import { buildConceptViewSql } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import { makeConceptAttributeColumnsFromMetadata } from "@/clients/qetl/QueryMediator/conceptRelation/makeConceptAttributeColumnsFromMetadata";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";

describe("makeConceptAttributeColumnsFromMetadata", () => {
  it("reads every attribute against its own dataset and key column", async () => {
    const rows = await queryConceptMetadata(FULL_CONCEPT);

    expect(rows).toEqual([
      {
        external_id: "101",
        status: "Active",
        age: 41,
        hh_id: "101",
        note: null,
        person_id: 101,
        region: "North",
        tags: ["blue", "green"],
      },
      {
        external_id: "102",
        status: "Active",
        age: 50,
        hh_id: "102",
        note: null,
        person_id: 102,
        region: "East",
        tags: ["red"],
      },
      {
        external_id: "103",
        status: "Inactive",
        age: null,
        hh_id: null,
        note: null,
        person_id: null,
        region: null,
        tags: [],
      },
    ]);
  });

  it("matches a non-numeric external id against a numeric key column", async () => {
    const { attributeColumns } =
      makeConceptAttributeColumnsFromMetadata(FULL_CONCEPT);

    const rows = await withDuckDb(async (connection) => {
      await seedConceptAttributeWorld(connection);
      await connection.run(`
        CREATE OR REPLACE TABLE "${SPINE}" AS
          SELECT
            CAST(external_id AS VARCHAR) AS external_id,
            CAST(status AS VARCHAR) AS status
          FROM (VALUES ('101', 'Active'), ('x-9', 'Active'))
            AS t(external_id, status);
      `);
      await connection.run(
        buildConceptViewSql({
          viewName: CONCEPT_VIEW,
          spineTableName: SPINE,
          attributeColumns,
        }),
      );
      const reader = await connection.runAndReadAll(
        `SELECT external_id, age FROM "${CONCEPT_VIEW}" ORDER BY external_id`,
      );
      return reader.getRowObjects().map(normalizeDuckDbRow);
    });

    expect(rows).toEqual([
      { external_id: "101", age: 41 },
      { external_id: "x-9", age: null },
    ]);
  });

  it("keeps one row per individual when two datasets contribute to it", async () => {
    const { attributeColumns } =
      makeConceptAttributeColumnsFromMetadata(FULL_CONCEPT);

    const isGrainIntact = await withDuckDb(async (connection) => {
      await seedConceptAttributeWorld(connection);
      await connection.run(
        buildConceptViewSql({
          viewName: CONCEPT_VIEW,
          spineTableName: SPINE,
          attributeColumns,
        }),
      );
      const reader = await connection.runAndReadAll(
        `SELECT COUNT(*) = COUNT(DISTINCT "external_id") AS is_intact
         FROM "${CONCEPT_VIEW}"`,
      );
      return reader.getRowObjects()[0]?.is_intact;
    });

    expect(isGrainIntact).toBe(true);
  });

  it("refuses a dataset with no identifier attribute mapped into it", () => {
    const metadata = buildMetadata({
      attributes: [HOUSEHOLD_ID, AGE],
      mappings: [HOUSEHOLD_ID_MAPPING, AGE_MAPPING],
    });

    expect(() => {
      return makeConceptAttributeColumnsFromMetadata(metadata);
    }).toThrow(/no identifier attribute mapped into it/);
  });

  it("refuses a mapping whose dataset column no longer exists", () => {
    const metadata = buildMetadata({
      attributes: [PERSON_ID, AGE],
      mappings: [PERSON_ID_MAPPING],
    });
    metadata.mappings.push(AGE_MAPPING.mapping);

    expect(() => {
      return makeConceptAttributeColumnsFromMetadata(metadata);
    }).toThrow(/does not exist/);
  });

  it("refuses a single-value attribute whose mapping names no value rule", () => {
    const metadata = buildMetadata({
      attributes: [PERSON_ID, AGE],
      mappings: [
        PERSON_ID_MAPPING,
        {
          ...AGE_MAPPING,
          mapping: { ...AGE_MAPPING.mapping, valuePickerRuleType: undefined },
        },
      ],
    });

    expect(() => {
      return makeConceptAttributeColumnsFromMetadata(metadata);
    }).toThrow(/'age'.*names no value rule/);
  });

  it("drops the stored rule of a list attribute from its column", () => {
    const metadata = buildMetadata({
      attributes: [PERSON_ID, TAGS],
      mappings: [
        PERSON_ID_MAPPING,
        {
          ...TAGS_MAPPING,
          mapping: { ...TAGS_MAPPING.mapping, valuePickerRuleType: "sum" },
        },
      ],
    });

    const tags = makeConceptAttributeColumnsFromMetadata(
      metadata,
    ).attributeColumns.find((column) => {
      return column.attributeName === "tags";
    });

    expect(tags).toMatchObject({ kind: "dataset_column", valueShape: "list" });
    expect(tags).not.toHaveProperty("valuePickerRuleType");
  });

  it("reports the contributing datasets, sorted and de-duplicated", () => {
    const columns = makeConceptAttributeColumnsFromMetadata(FULL_CONCEPT);

    expect(columns.contributingDatasetIds).toEqual([DATASET_A, DATASET_B]);
  });

  it("emits a manual-entry attribute as a column that reads no dataset", () => {
    const columns = makeConceptAttributeColumnsFromMetadata(
      buildMetadata({ attributes: [NOTE], mappings: [] }),
    );

    expect(columns.attributeColumns).toEqual([
      {
        kind: "unmapped",
        attributeId: NOTE.id,
        attributeName: "note",
        duckDbDataType: "VARCHAR",
        valueShape: "single",
      },
    ]);
    expect(columns.contributingDatasetIds).toEqual([]);
  });

  it("refuses a sum over a text column", () => {
    const total = buildAttribute({ name: "total", dataType: "double" });
    const metadata = buildMetadata({
      attributes: [PERSON_ID, total],
      mappings: [
        PERSON_ID_MAPPING,
        buildMapping({
          attributeName: "total",
          datasetId: DATASET_A,
          columnName: "tag",
          ruleType: "sum",
          columnDataType: "varchar",
        }),
      ],
    });

    expect(() => {
      return makeConceptAttributeColumnsFromMetadata(metadata);
    }).toThrow(
      /Concept attribute 'total' .* applies 'sum' to dataset column 'tag', whose type 'varchar' does not allow it/,
    );
  });

  it("reads a list field whose mapping stores a rule its column type does not allow", async () => {
    const metadata = buildMetadata({
      attributes: [PERSON_ID, TAGS],
      mappings: [
        PERSON_ID_MAPPING,
        buildMapping({
          attributeName: "tags",
          datasetId: DATASET_A,
          columnName: "tag",
          ruleType: "sum",
          columnDataType: "varchar",
        }),
      ],
    });

    const rows = await queryConceptMetadata(metadata);

    expect(
      rows.map((row) => {
        return row.tags;
      }),
    ).toEqual([["blue", "green"], ["red"], []]);
  });
});
