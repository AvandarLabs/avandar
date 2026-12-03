import {
  buildProposalJson,
  CENSUS_DATASET_ID,
  CENSUS_KEY_COLUMN_ID,
  createAttributeRecord,
  DEATHS_DATASET_ID,
  DEATHS_KEY_COLUMN_ID,
  parseWithEmptyCatalog,
  POPULATION_COLUMN_ID,
  STATE_COLUMN_ID,
  SYMPTOMS_COLUMN_ID,
} from "@sbfn/chat/PostChatMessages/parsing/__tests__/parseProposeCaseType.fixtures.ts";
import { describe, expect, it } from "vitest";

describe("parseProposeCaseType", () => {
  it("parses a draft that joins columns from two datasets", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "County COVID record",
        description: "One county's deaths and population",
        allowManualCreation: false,
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
          {
            datasetId: CENSUS_DATASET_ID,
            primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
          },
        ],
        labelColumnId: STATE_COLUMN_ID,
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "State",
            isIncluded: true,
            valuePickerRuleType: "most_frequent",
          },
          {
            datasetId: CENSUS_DATASET_ID,
            columnId: POPULATION_COLUMN_ID,
            name: "Population",
            isIncluded: true,
            valuePickerRuleType: "max",
          },
        ],
        manualEntryAttributes: [],
      }),
    );

    expect(parsed?.sourceDatasets).toEqual([
      {
        datasetId: DEATHS_DATASET_ID,
        primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
      },
      {
        datasetId: CENSUS_DATASET_ID,
        primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
      },
    ]);
    expect(
      parsed?.attributes.map((attribute) => {
        return [attribute.datasetId, attribute.name];
      }),
    ).toEqual([
      [DEATHS_DATASET_ID, "State"],
      [CENSUS_DATASET_ID, "Population"],
    ]);
  });

  it("drops an attribute naming a dataset that is not a source", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "County COVID record",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "State",
          },
          {
            datasetId: CENSUS_DATASET_ID,
            columnId: POPULATION_COLUMN_ID,
            name: "Population",
          },
        ],
      }),
    );

    expect(
      parsed?.attributes.map((attribute) => {
        return attribute.name;
      }),
    ).toEqual(["State"]);
  });

  it("drops a source dataset the model listed twice", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "County COVID record",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: STATE_COLUMN_ID,
          },
        ],
        attributes: [],
      }),
    );

    expect(parsed?.sourceDatasets).toEqual([
      {
        datasetId: DEATHS_DATASET_ID,
        primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
      },
    ]);
  });

  it("reads a proposed list field as keeping every value", () => {
    const parsed = parseWithEmptyCatalog(
      buildProposalJson([
        createAttributeRecord({ columnId: STATE_COLUMN_ID, name: "State" }),
        createAttributeRecord({
          columnId: SYMPTOMS_COLUMN_ID,
          name: "Symptoms",
          valueShape: "list",
        }),
      ]),
    );

    expect(parsed?.attributes[1]?.valueShape).toBe("list");
  });

  it("keeps a list field's value rule so the card can switch it back", () => {
    const parsed = parseWithEmptyCatalog(
      buildProposalJson([
        createAttributeRecord({
          columnId: SYMPTOMS_COLUMN_ID,
          name: "Symptoms",
          valueShape: "list",
        }),
      ]),
    );

    expect(parsed?.attributes[0]).toMatchObject({
      valueShape: "list",
      valuePickerRuleType: "first",
    });
  });

  it("reads a field with no value shape, or an unknown one, as keeping one value", () => {
    const parsed = parseWithEmptyCatalog(
      buildProposalJson([
        createAttributeRecord({ columnId: STATE_COLUMN_ID, name: "State" }),
        createAttributeRecord({
          columnId: SYMPTOMS_COLUMN_ID,
          name: "Symptoms",
          valueShape: "many",
        }),
      ]),
    );

    expect(
      parsed?.attributes.map((attribute) => {
        return attribute.valueShape;
      }),
    ).toEqual(["single", "single"]);
  });

  it("keeps the label column and every join key to one value even when proposed as lists", () => {
    const parsed = parseWithEmptyCatalog(
      buildProposalJson([
        createAttributeRecord({
          columnId: DEATHS_KEY_COLUMN_ID,
          name: "County code",
          valueShape: "list",
        }),
        createAttributeRecord({
          columnId: STATE_COLUMN_ID,
          name: "State",
          valueShape: "list",
        }),
        createAttributeRecord({
          columnId: SYMPTOMS_COLUMN_ID,
          name: "Symptoms",
          valueShape: "list",
        }),
      ]),
    );

    expect(
      parsed?.attributes.map((attribute) => {
        return attribute.valueShape;
      }),
    ).toEqual(["single", "single", "list"]);
  });

  it("includes attributes by default as one value and falls back to most_frequent", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "Doctor",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "Specialty",
          },
        ],
      }),
    );

    expect(parsed?.attributes).toEqual([
      {
        datasetId: DEATHS_DATASET_ID,
        columnId: STATE_COLUMN_ID,
        name: "Specialty",
        isIncluded: true,
        valueShape: "single",
        valuePickerRuleType: "most_frequent",
      },
    ]);
    expect(parsed?.allowManualCreation).toBe(false);
    expect(parsed?.manualEntryAttributes).toEqual([]);
  });

  it("rejects an unknown value picker rule instead of passing it on", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "Doctor",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "Specialty",
            valuePickerRuleType: "median",
          },
        ],
      }),
    );

    expect(parsed?.attributes[0]?.valuePickerRuleType).toBe("most_frequent");
  });

  it("drops attributes whose column id is not a uuid", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "Doctor",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
        ],
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: "specialty",
            name: "Specialty",
          },
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "Region",
          },
        ],
      }),
    );

    const names = parsed?.attributes.map((attribute) => {
      return attribute.name;
    });
    expect(names).toEqual(["Region"]);
  });

  it("drops a label column that is not one of the attributes", () => {
    const parsed = parseWithEmptyCatalog(
      JSON.stringify({
        name: "Doctor",
        sourceDatasets: [
          {
            datasetId: DEATHS_DATASET_ID,
            primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
          },
        ],
        labelColumnId: POPULATION_COLUMN_ID,
        attributes: [
          {
            datasetId: DEATHS_DATASET_ID,
            columnId: STATE_COLUMN_ID,
            name: "Region",
          },
        ],
      }),
    );

    expect(parsed?.labelColumnId).toBeUndefined();
  });

  it("returns undefined without a name or any usable source dataset", () => {
    expect(
      parseWithEmptyCatalog(
        JSON.stringify({
          sourceDatasets: [
            {
              datasetId: DEATHS_DATASET_ID,
              primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
            },
          ],
        }),
      ),
    ).toBeUndefined();
    expect(
      parseWithEmptyCatalog(JSON.stringify({ name: "Doctor" })),
    ).toBeUndefined();
    expect(
      parseWithEmptyCatalog(
        JSON.stringify({
          name: "Doctor",
          sourceDatasets: [{ datasetId: DEATHS_DATASET_ID }],
        }),
      ),
    ).toBeUndefined();
  });

  it("returns undefined for malformed JSON", () => {
    expect(parseWithEmptyCatalog("{not json")).toBeUndefined();
    expect(parseWithEmptyCatalog(undefined)).toBeUndefined();
  });
});
