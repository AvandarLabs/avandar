/**
 * Tests value picker output types, list shapes, and bucketed period fields in
 * `createdCaseTypeToFormValues`.
 */
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import {
  CENSUS_DATASET_ID,
  CENSUS_DATE_COLUMN_ID,
  CENSUS_KEY_COLUMN_ID,
  COLUMNS,
  convertField,
  DATASET_ID,
  findAttribute,
  makeCovidCase,
  makeVisitsPerMonth,
  PK_COLUMN_ID,
  POPULATION_COLUMN_ID,
  STATUS_COLUMN_ID,
  VISIT_DATE_COLUMN_ID,
  WORKSPACE_ID,
} from "@/views/OntologyDesignerApp/createdCaseTypeToFormValues/__tests__/createdCaseTypeToFormValues.fixtures";
import { createdCaseTypeToFormValues } from "@/views/OntologyDesignerApp/createdCaseTypeToFormValues/createdCaseTypeToFormValues";
import type { DatasetColumnId } from "$/models/datasets/DatasetColumn/DatasetColumn.types";

describe("createdCaseTypeToFormValues rules and value shapes", () => {
  it("stores a count over a text column as a whole number", () => {
    const field = convertField({
      columnId: STATUS_COLUMN_ID,
      valuePickerRuleType: "count",
    });

    expect(field?.dataType).toBe("bigint");
  });

  it("stores a sum of whole numbers as a decimal", () => {
    const field = convertField({
      columnId: POPULATION_COLUMN_ID,
      valuePickerRuleType: "sum",
    });

    expect(field?.dataType).toBe("double");
  });

  it("keeps a text column's type when the rule is max", () => {
    const field = convertField({
      columnId: STATUS_COLUMN_ID,
      valuePickerRuleType: "max",
    });

    expect(field?.dataType).toBe("varchar");
  });

  it("falls back to most_frequent and keeps the text type for a sum over a text column", () => {
    const field = convertField({
      columnId: STATUS_COLUMN_ID,
      valuePickerRuleType: "sum",
    });

    expect(field?.mappings.datasetColumn.valuePickerRuleType).toBe(
      "most_frequent",
    );
    expect(field?.dataType).toBe("varchar");
  });

  it("keeps the key column's type for an identifier given a count", () => {
    const field = convertField({
      columnId: PK_COLUMN_ID,
      valuePickerRuleType: "count",
    });

    expect(field?.isIdentifier).toBe(true);
    expect(field?.mappings.datasetColumn.valuePickerRuleType).toBe(
      "most_frequent",
    );
    expect(field?.dataType).toBe("varchar");
  });

  it("makes a field marked every value a list typed as its column", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: {
        ...makeCovidCase(),
        identities: [
          { datasetId: DATASET_ID, primaryKeyColumnId: PK_COLUMN_ID },
          {
            datasetId: CENSUS_DATASET_ID,
            primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            name: "Population",
            kind: "dataset_column",
            datasetId: CENSUS_DATASET_ID,
            columnId: POPULATION_COLUMN_ID,
            valueShape: "list",
            valuePickerRuleType: "sum",
          },
        ],
      },
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });
    const population = formValues.attributes.find((attribute) => {
      return attribute.name === "Population";
    });

    expect(population?.isArray).toBe(true);
    expect(population?.dataType).toBe("bigint");
  });

  it("keeps a join key and the label to one value even when marked every value", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          {
            name: "Case id",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: PK_COLUMN_ID,
            valueShape: "list",
          },
          {
            name: "Case status",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: STATUS_COLUMN_ID,
            isLabel: true,
            valueShape: "list",
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(
      formValues.attributes.map((attribute) => {
        return attribute.isArray;
      }),
    ).toEqual([false, false]);
  });

  it("builds a per-month field as a list with its period, date column, and the rule's output type", () => {
    const values = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          ...makeCovidCase().attributes,
          makeVisitsPerMonth(VISIT_DATE_COLUMN_ID),
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(findAttribute(values, "Visits per month")).toMatchObject({
      isArray: true,
      bucketGrain: "month",
      // The average of whole numbers is a decimal.
      dataType: "double",
      mappings: {
        datasetColumn: {
          valuePickerRuleType: "avg",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      },
    });
  });

  it.each([
    ["is unknown", uuid<DatasetColumnId>()],
    ["belongs to another dataset", CENSUS_DATE_COLUMN_ID],
    ["is not a date", STATUS_COLUMN_ID],
  ])("drops a per-month field whose date column %s", (_reason, columnId) => {
    const values = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          ...makeCovidCase().attributes,
          makeVisitsPerMonth(columnId),
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(findAttribute(values, "Visits per month")).toBeUndefined();
  });

  it("keeps a join key column as one value even when chat asked for a period", () => {
    const values = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          {
            name: "Case id",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: PK_COLUMN_ID,
            valueShape: "bucketed_list",
            valuePickerRuleType: "first",
            bucketGrain: "month",
            bucketColumnId: VISIT_DATE_COLUMN_ID,
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(findAttribute(values, "Case id")).toMatchObject({
      isIdentifier: true,
      isArray: false,
      bucketGrain: undefined,
    });
  });
});
