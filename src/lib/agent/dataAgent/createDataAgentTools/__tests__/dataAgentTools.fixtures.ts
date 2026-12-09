import { vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/** Dataset ID available to create data agent tools tests. */
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
/** Aliases available to create data agent tools tests. */
export const ALIASES = SqlTableAlias.fromSchema({
  datasets: [{ id: DATASET_ID, name: "deaths.csv" }],
});

/** The deaths dataset with a GENDER column whose code list says 2=Female. */
export function createCodedDatasets(
  direction: "decode" | "encode",
): DataAgentDataset[] {
  return [
    {
      id: DATASET_ID,
      name: "deaths.csv",
      columns: [
        {
          name: "GENDER",
          dataType: direction === "decode" ? "bigint" : "varchar",
          codes: {
            direction,
            pairs: [
              {
                code: "2",
                label: "Female",
                acceptedSpellings: [],
                isMissing: false,
              },
            ],
          },
        },
      ],
    },
  ];
}

/** Creates host. */
export function createHost(
  overrides: Partial<DataAgentHost> = {},
): DataAgentHost {
  return {
    showQuery: vi.fn(),
    readColumnValues: vi.fn(),
    askUser: vi.fn(),
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

/** Text of available to create data agent tools tests. */
export function textOf(result: { content: Array<{ type: string }> }): string {
  return result.content
    .map((block) => {
      return "text" in block ? String(block.text) : "";
    })
    .join("\n");
}
