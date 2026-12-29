import { prop } from "@avandar/utils";
import {
  DEATHS_DATASET_ID,
  DEATHS_KEY_COLUMN_ID,
  parseWithFields,
  STATE_COLUMN_ID,
} from "@sbfn/chat/PostChatMessages/parsing/__tests__/parseProposeCaseType.fixtures.ts";
import { parseProposeCaseType } from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseType.ts";
import { describe, expect, it } from "vitest";

const WORKFLOW = [
  {
    name: "Suspected",
    description: "Reported but not yet tested.",
    color: "#fab005",
  },
  {
    name: "Confirmed",
    description: "A lab test came back positive.",
    color: "#fa5252",
  },
  {
    name: "Ruled out",
    description: "A lab test came back negative.",
    color: "#637c95",
  },
];

const DEATHS_TOTAL_COLUMN_ID = "3c4d5e6f-aaaa-4bbb-8ccc-ddddeeeeffff";

const CATALOG_COLUMNS = [
  { id: STATE_COLUMN_ID, dataset_id: DEATHS_DATASET_ID, data_type: "varchar" },
  {
    id: DEATHS_TOTAL_COLUMN_ID,
    dataset_id: DEATHS_DATASET_ID,
    data_type: "bigint",
  },
];

function _buildDraftArgsReadingColumn({
  columnId,
  ruleType,
}: {
  columnId: string;
  ruleType: string;
}): string {
  return JSON.stringify({
    name: "County record",
    sourceDatasets: [
      {
        datasetId: DEATHS_DATASET_ID,
        primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
      },
    ],
    attributes: [
      {
        datasetId: DEATHS_DATASET_ID,
        columnId,
        name: "Field",
        isIncluded: true,
        valuePickerRuleType: ruleType,
      },
    ],
    manualEntryAttributes: [],
  });
}

describe("parseProposeCaseType statuses", () => {
  it("keeps proposed statuses in order with the named default", () => {
    const parsed = parseWithFields({
      statuses: WORKFLOW,
      defaultStatusName: "suspected",
    });

    expect(parsed?.statuses).toEqual(WORKFLOW);
    expect(parsed?.defaultStatusName).toBe("Suspected");
  });

  it("makes the first status the default when none is named", () => {
    const parsed = parseWithFields({ statuses: WORKFLOW });

    expect(parsed?.defaultStatusName).toBe("Suspected");
  });

  it("fills missing colors with the palette colors the set does not use", () => {
    const parsed = parseWithFields({
      statuses: [
        { name: "Suspected", description: "", color: "#fab005" },
        { name: "Confirmed", description: "" },
        { name: "Ruled out", description: "" },
      ],
    });

    expect(parsed?.statuses?.map(prop("color"))).toEqual([
      "#fab005",
      "#637c95",
      "#40c057",
    ]);
  });

  it("replaces a color outside the palette with a free palette color", () => {
    const parsed = parseWithFields({
      statuses: [{ name: "Open", description: "", color: "#123456" }],
    });

    expect(parsed?.statuses?.[0]?.color).toBe("#637c95");
  });

  it("drops the status set when two statuses share a name in any case", () => {
    const parsed = parseWithFields({
      statuses: [
        { name: "Confirmed", description: "" },
        { name: " confirmed ", description: "" },
      ],
    });

    expect(parsed?.statuses).toBeUndefined();
    expect(parsed?.defaultStatusName).toBeUndefined();
  });

  it("drops the status set when it has more than 12 statuses", () => {
    const parsed = parseWithFields({
      statuses: Array.from({ length: 13 }, (_, index) => {
        return { name: `Stage ${index}`, description: "" };
      }),
    });

    expect(parsed?.statuses).toBeUndefined();
  });

  it("drops the status set when the default is not one of the statuses", () => {
    const parsed = parseWithFields({
      statuses: WORKFLOW,
      defaultStatusName: "Closed",
    });

    expect(parsed?.statuses).toBeUndefined();
  });

  it("drops the status set when a status has no name", () => {
    const parsed = parseWithFields({
      statuses: [...WORKFLOW, { name: "  ", description: "" }],
    });

    expect(parsed?.statuses).toBeUndefined();
  });

  it("leaves statuses out when the proposal has none", () => {
    const parsed = parseWithFields({});

    expect(parsed).toBeDefined();
    expect(parsed?.statuses).toBeUndefined();
  });
});

describe("parseProposeCaseType reserved attribute names", () => {
  it("renames a dataset attribute named status rather than dropping it", () => {
    const parsed = parseWithFields({
      attributes: [
        {
          datasetId: DEATHS_DATASET_ID,
          columnId: STATE_COLUMN_ID,
          name: "Status",
          isIncluded: true,
          valuePickerRuleType: "most_frequent",
        },
      ],
    });

    expect(parsed?.attributes[0]?.name).toBe("Status (attribute)");
  });

  it("renames a manual-entry attribute named status", () => {
    const parsed = parseWithFields({
      manualEntryAttributes: [{ name: " status ", isIncluded: true }],
    });

    expect(parsed?.manualEntryAttributes[0]?.name).toBe("status (attribute)");
  });
});

describe("parseProposeCaseType value rules", () => {
  it("replaces a sum over a text column with most_frequent", () => {
    const parsed = parseProposeCaseType(
      _buildDraftArgsReadingColumn({
        columnId: STATE_COLUMN_ID,
        ruleType: "sum",
      }),
      { columns: CATALOG_COLUMNS },
    );

    expect(parsed?.attributes[0]?.valuePickerRuleType).toBe("most_frequent");
  });

  it("keeps a sum over a whole-number column", () => {
    const parsed = parseProposeCaseType(
      _buildDraftArgsReadingColumn({
        columnId: DEATHS_TOTAL_COLUMN_ID,
        ruleType: "sum",
      }),
      { columns: CATALOG_COLUMNS },
    );

    expect(parsed?.attributes[0]?.valuePickerRuleType).toBe("sum");
  });

  it("keeps the model's rule for a column the catalog does not list", () => {
    const parsed = parseProposeCaseType(
      _buildDraftArgsReadingColumn({
        columnId: STATE_COLUMN_ID,
        ruleType: "sum",
      }),
      { columns: [] },
    );

    expect(parsed?.attributes[0]?.valuePickerRuleType).toBe("sum");
  });

  it("keeps the model's rule for a column whose type is not an Ava type", () => {
    const parsed = parseProposeCaseType(
      _buildDraftArgsReadingColumn({
        columnId: STATE_COLUMN_ID,
        ruleType: "sum",
      }),
      {
        columns: [
          {
            id: STATE_COLUMN_ID,
            dataset_id: DEATHS_DATASET_ID,
            data_type: "geometry",
          },
        ],
      },
    );

    expect(parsed?.attributes[0]?.valuePickerRuleType).toBe("sum");
  });
});
