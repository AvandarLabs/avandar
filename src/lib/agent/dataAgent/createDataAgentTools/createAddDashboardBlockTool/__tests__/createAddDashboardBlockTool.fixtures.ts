import { vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/** The dataset the charts in these tests read, aliased `t0`. */
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const ALIASES = SqlTableAlias.fromSchema({
  datasets: [{ id: DATASET_ID, name: "deaths.csv" }],
});

/** A host whose chart checks pass and whose dashboard edits show a card. */
export function createDashboardBlockHost(
  overrides: Partial<DataAgentHost> = {},
): DataAgentHost {
  return {
    showQuery: vi.fn(),
    readColumnValues: vi.fn(),
    askUser: vi.fn(),
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    checkQuery: vi
      .fn()
      .mockResolvedValue({ kind: "rows", columns: [], rowCount: 3 }),
    addDashboardBlock: vi.fn().mockResolvedValue({ kind: "card_shown" }),
    ...overrides,
  };
}

/** The text a tool result hands back to the model. */
export function getToolResultText(result: {
  content: Array<{ type: string }>;
}): string {
  return result.content
    .map((block) => {
      return "text" in block ? String(block.text) : "";
    })
    .join("\n");
}

type AddOptions = {
  host: DataAgentHost;
  block: Record<string, unknown>;
  state?: ReturnType<typeof createDataAgentRunState>;
  promptId?: DataAgentPromptId;
  summary?: string;
};

/** Runs `add_dashboard_block` once, on a fresh run state unless given one. */
export async function runAddDashboardBlock({
  host,
  block,
  state = createDataAgentRunState(),
  promptId,
  summary = "Added a heading to COVID 2022.",
}: Readonly<AddOptions>): Promise<{
  result: Awaited<
    ReturnType<ReturnType<typeof createAddDashboardBlockTool>["execute"]>
  >;
  state: ReturnType<typeof createDataAgentRunState>;
}> {
  const tool = createAddDashboardBlockTool({
    context: { host, aliases: ALIASES, state },
    promptId,
  });
  const result = await tool.execute("call-1", {
    dashboard: "COVID 2022",
    block,
    summary,
  } as Parameters<typeof tool.execute>[1]);
  return { result, state };
}
