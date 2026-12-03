/**
 * Tests identity, label, multi-dataset attribute mapping, and status handling
 * in `createdCaseTypeToFormValues`.
 */
import { describe, expect, it } from "vitest";
import {
  CENSUS_DATASET_ID,
  CENSUS_KEY_COLUMN_ID,
  COLUMNS,
  DATASET_ID,
  makeCovidCase,
  PK_COLUMN_ID,
  POPULATION_COLUMN_ID,
  STATUS_COLUMN_ID,
  WORKSPACE_ID,
} from "@/views/OntologyDesignerApp/createdCaseTypeToFormValues/__tests__/createdCaseTypeToFormValues.fixtures";
import { createdCaseTypeToFormValues } from "@/views/OntologyDesignerApp/createdCaseTypeToFormValues/createdCaseTypeToFormValues";

describe("createdCaseTypeToFormValues mapping and statuses", () => {
  it("adds the identity column as an identifier when it is omitted from attributes", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase(),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const identifier = formValues.attributes.find((attribute) => {
      return attribute.isIdentifier;
    });
    expect(identifier?.name).toBe("case_id");
    expect(identifier?.mappingType).toBe("dataset_column");
    expect(identifier?.mappings.datasetColumn.datasetColumnId).toBe(
      PK_COLUMN_ID,
    );
    expect(identifier?.mappings.datasetColumn.datasetId).toBe(DATASET_ID);
  });

  it("marks the requested label and maps other attributes", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase(),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(formValues.name).toBe("COVID case");
    expect(formValues.description).toBe("A COVID-19 case record");
    const label = formValues.attributes.find((attribute) => {
      return attribute.isLabel;
    });
    expect(label?.name).toBe("Case status");
    expect(label?.mappings.datasetColumn.datasetColumnId).toBe(
      STATUS_COLUMN_ID,
    );
    expect(formValues.labelAttributeId).toBe(label?.id);

    const notes = formValues.attributes.find((attribute) => {
      return attribute.name === "Notes";
    });
    expect(notes?.mappingType).toBe("manual_entry");
  });

  it("honors a requested value picker rule instead of forcing most_frequent", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          {
            name: "Case status",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: STATUS_COLUMN_ID,
            isLabel: true,
            valuePickerRuleType: "max",
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const status = formValues.attributes.find((attribute) => {
      return attribute.name === "Case status";
    });
    expect(status?.mappings.datasetColumn.valuePickerRuleType).toBe("max");
  });

  it("defaults the value picker rule to most_frequent when none is requested", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase(),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const status = formValues.attributes.find((attribute) => {
      return attribute.name === "Case status";
    });
    expect(status?.mappings.datasetColumn.valuePickerRuleType).toBe(
      "most_frequent",
    );
  });

  it("maps attributes from every contributing dataset", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        identities: [
          { datasetId: DATASET_ID, primaryKeyColumnId: PK_COLUMN_ID },
          {
            datasetId: CENSUS_DATASET_ID,
            primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            name: "Case status",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: STATUS_COLUMN_ID,
            isLabel: true,
          },
          {
            name: "Population",
            kind: "dataset_column",
            datasetId: CENSUS_DATASET_ID,
            columnId: POPULATION_COLUMN_ID,
            valuePickerRuleType: "max",
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const population = formValues.attributes.find((attribute) => {
      return attribute.name === "Population";
    });
    expect(population?.mappings.datasetColumn.datasetId).toBe(
      CENSUS_DATASET_ID,
    );
    expect(population?.mappings.datasetColumn.valuePickerRuleType).toBe("max");
  });

  it("gives every contributing dataset its own identifier attribute", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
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
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const identifierDatasetIds = formValues.attributes
      .filter((attribute) => {
        return attribute.isIdentifier;
      })
      .map((attribute) => {
        return attribute.mappings.datasetColumn.datasetId;
      });
    expect(new Set(identifierDatasetIds)).toEqual(
      new Set([DATASET_ID, CENSUS_DATASET_ID]),
    );
  });

  it("flags a join key already mapped as an attribute rather than duplicating it", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        identities: [
          {
            datasetId: CENSUS_DATASET_ID,
            primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            name: "County code",
            kind: "dataset_column",
            datasetId: CENSUS_DATASET_ID,
            columnId: CENSUS_KEY_COLUMN_ID,
          },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    const keyAttributes = formValues.attributes.filter((attribute) => {
      return (
        attribute.mappings.datasetColumn.datasetColumnId ===
        CENSUS_KEY_COLUMN_ID
      );
    });
    expect(keyAttributes).toHaveLength(1);
    expect(keyAttributes[0]?.name).toBe("County code");
    expect(keyAttributes[0]?.isIdentifier).toBe(true);
  });

  it("starts a chat-created case type with the default status set", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase(),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(
      formValues.statuses.map((status) => {
        return status.name;
      }),
    ).toEqual(["Active", "Inactive"]);
    expect(formValues.defaultStatusId).toBe(formValues.statuses[0]?.id);
  });

  it("renames a field called status so it does not collide with the built-in status", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        attributes: [
          {
            name: "Status",
            kind: "dataset_column",
            datasetId: DATASET_ID,
            columnId: STATUS_COLUMN_ID,
            isLabel: true,
          },
          { name: "status", kind: "manual_entry" },
        ],
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(
      formValues.attributes
        .map((attribute) => {
          return attribute.name;
        })
        .filter((name) => {
          return name.toLowerCase().startsWith("status");
        }),
    ).toEqual(["Status (attribute)", "status (attribute)"]);
  });

  it("starts a chat-created case type with the statuses chat proposed", () => {
    const formValues = createdCaseTypeToFormValues({
      caseType: makeCovidCase({
        statuses: [
          { name: "Suspected", description: "", color: "#fab005" },
          { name: "Confirmed", description: "", color: "#fa5252" },
        ],
        defaultStatusName: "Confirmed",
      }),
      workspaceId: WORKSPACE_ID,
      columns: COLUMNS,
    });

    expect(
      formValues.statuses.map((status) => {
        return status.name;
      }),
    ).toEqual(["Suspected", "Confirmed"]);
    expect(formValues.defaultStatusId).toBe(formValues.statuses[1]?.id);
  });
});
