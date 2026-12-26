import { parseProposeCaseType } from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseType.ts";
import { describe, expect, it } from "vitest";
import type { ChatProposedCaseAttribute } from "$/types/chat.types.ts";

const VISITS_DATASET_ID = "0f2c9f3e-cccc-4bbb-8ccc-ddddeeeeffff";
const OTHER_DATASET_ID = "0f2c9f3e-dddd-4bbb-8ccc-ddddeeeeffff";
const PATIENT_COLUMN_ID = "1a2b3c4d-cccc-4bbb-8ccc-ddddeeeeffff";
const TEMPERATURE_COLUMN_ID = "2b3c4d5e-cccc-4bbb-8ccc-ddddeeeeffff";
const VISIT_DATE_COLUMN_ID = "3c4d5e6f-cccc-4bbb-8ccc-ddddeeeeffff";
const VISIT_TIME_COLUMN_ID = "4d5e6f70-cccc-4bbb-8ccc-ddddeeeeffff";
const VISIT_NOTE_COLUMN_ID = "5e6f7081-cccc-4bbb-8ccc-ddddeeeeffff";
const OTHER_DATE_COLUMN_ID = "6f708192-cccc-4bbb-8ccc-ddddeeeeffff";

const VISITS_CATALOG = [
  {
    id: PATIENT_COLUMN_ID,
    dataset_id: VISITS_DATASET_ID,
    data_type: "varchar",
  },
  {
    id: TEMPERATURE_COLUMN_ID,
    dataset_id: VISITS_DATASET_ID,
    data_type: "double",
  },
  {
    id: VISIT_DATE_COLUMN_ID,
    dataset_id: VISITS_DATASET_ID,
    data_type: "date",
  },
  {
    id: VISIT_TIME_COLUMN_ID,
    dataset_id: VISITS_DATASET_ID,
    data_type: "time",
  },
  {
    id: VISIT_NOTE_COLUMN_ID,
    dataset_id: VISITS_DATASET_ID,
    data_type: "varchar",
  },
  {
    id: OTHER_DATE_COLUMN_ID,
    dataset_id: OTHER_DATASET_ID,
    data_type: "timestamp",
  },
];

/** A one-dataset proposal whose Temperature attribute takes `temperature`. */
function _buildTemperatureProposal({
  temperature,
  labelColumnId = PATIENT_COLUMN_ID,
}: {
  temperature: Record<string, unknown>;
  labelColumnId?: string;
}): string {
  return JSON.stringify({
    name: "Patient",
    sourceDatasets: [
      { datasetId: VISITS_DATASET_ID, primaryKeyColumnId: PATIENT_COLUMN_ID },
    ],
    labelColumnId,
    attributes: [
      {
        datasetId: VISITS_DATASET_ID,
        columnId: PATIENT_COLUMN_ID,
        name: "Patient",
        isIncluded: true,
        valueShape: "single",
        valuePickerRuleType: "first",
      },
      {
        datasetId: VISITS_DATASET_ID,
        columnId: TEMPERATURE_COLUMN_ID,
        name: "Temperature",
        isIncluded: true,
        valuePickerRuleType: "avg",
        ...temperature,
      },
    ],
    manualEntryAttributes: [],
  });
}

function _parseTemperature({
  argsJson,
  columns = VISITS_CATALOG,
}: {
  argsJson: string;
  columns?: Parameters<typeof parseProposeCaseType>[1]["columns"];
}): ChatProposedCaseAttribute | undefined {
  return parseProposeCaseType(argsJson, { columns })?.attributes.find(
    (attribute) => {
      return attribute.columnId === TEMPERATURE_COLUMN_ID;
    },
  );
}

describe("parseProposeCaseType per-period fields", () => {
  it("keeps a per-month proposal with its period, date column, and rule", () => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: {
          valueShape: "bucketed_list",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      }),
    });

    expect(temperature).toMatchObject({
      valueShape: "bucketed_list",
      bucketGrain: "month",
      bucketColumnId: VISIT_DATE_COLUMN_ID,
      valuePickerRuleType: "avg",
    });
  });

  it("holds a per-period rule to the value column's catalog type", () => {
    const note = parseProposeCaseType(
      _buildTemperatureProposal({
        temperature: {
          columnId: VISIT_NOTE_COLUMN_ID,
          valueShape: "bucketed_list",
          bucketGrain: "week",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
          valuePickerRuleType: "sum",
        },
      }),
      { columns: VISITS_CATALOG },
    )?.attributes.find((attribute) => {
      return attribute.columnId === VISIT_NOTE_COLUMN_ID;
    });

    expect(note).toMatchObject({
      valueShape: "bucketed_list",
      valuePickerRuleType: "most_frequent",
    });
  });

  it.each([
    [
      "an unknown period",
      { bucketGrain: "fortnight", bucketColumnId: VISIT_DATE_COLUMN_ID },
    ],
    ["no date column", { bucketGrain: "month" }],
    [
      "a date column that is not an id",
      { bucketGrain: "month", bucketColumnId: "visit_date" },
    ],
    [
      "a date column the catalog does not list",
      {
        bucketGrain: "month",
        bucketColumnId: "7a8b9cad-cccc-4bbb-8ccc-ddddeeeeffff",
      },
    ],
    [
      "a time column",
      { bucketGrain: "month", bucketColumnId: VISIT_TIME_COLUMN_ID },
    ],
    [
      "a text column",
      { bucketGrain: "month", bucketColumnId: VISIT_NOTE_COLUMN_ID },
    ],
    [
      "a date column of another dataset",
      { bucketGrain: "month", bucketColumnId: OTHER_DATE_COLUMN_ID },
    ],
  ])("reads a per-period proposal with %s as one value", (_label, bucket) => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: { valueShape: "bucketed_list", ...bucket },
      }),
    });

    expect(temperature).toMatchObject({
      valueShape: "single",
      valuePickerRuleType: "avg",
    });
    expect(temperature).not.toHaveProperty("bucketGrain");
    expect(temperature).not.toHaveProperty("bucketColumnId");
  });

  it("reads a per-period proposal against an empty catalog as one value", () => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: {
          valueShape: "bucketed_list",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      }),
      columns: [],
    });

    expect(temperature?.valueShape).toBe("single");
  });

  it("drops a period sent with a field that keeps one value", () => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: {
          valueShape: "single",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      }),
    });

    expect(temperature).not.toHaveProperty("bucketGrain");
    expect(temperature).not.toHaveProperty("bucketColumnId");
  });

  it("drops a period sent with a list field", () => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: {
          valueShape: "list",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      }),
    });

    expect(temperature?.valueShape).toBe("list");
    expect(temperature).not.toHaveProperty("bucketGrain");
  });

  it("keeps the label at one value, without a period", () => {
    const temperature = _parseTemperature({
      argsJson: _buildTemperatureProposal({
        temperature: {
          valueShape: "bucketed_list",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
        labelColumnId: TEMPERATURE_COLUMN_ID,
      }),
    });

    expect(temperature?.valueShape).toBe("single");
    expect(temperature).not.toHaveProperty("bucketGrain");
    expect(temperature).not.toHaveProperty("bucketColumnId");
  });

  it("keeps a join key at one value, without a period", () => {
    const patient = parseProposeCaseType(
      _buildTemperatureProposal({
        temperature: {
          columnId: PATIENT_COLUMN_ID,
          valueShape: "bucketed_list",
          bucketGrain: "month",
          bucketColumnId: VISIT_DATE_COLUMN_ID,
        },
      }),
      { columns: VISITS_CATALOG },
    )?.attributes.filter((attribute) => {
      return attribute.columnId === PATIENT_COLUMN_ID;
    });

    expect(patient?.length).toBe(2);
    patient?.forEach((attribute) => {
      expect(attribute.valueShape).toBe("single");
      expect(attribute).not.toHaveProperty("bucketGrain");
      expect(attribute).not.toHaveProperty("bucketColumnId");
    });
  });
});
