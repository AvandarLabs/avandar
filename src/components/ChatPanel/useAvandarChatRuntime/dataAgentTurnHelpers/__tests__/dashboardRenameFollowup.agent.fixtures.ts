import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { buildAgentTurnInputs } from "../buildAgentTurnInputs/buildAgentTurnInputs";
import { createAgentConversation } from "../createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "../dataAgentTurnHelpers/dataAgentTurnHelpers";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../dataAgentConversation.types";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Model request and real tool outcome observed by the rename follow-up. */
export type RenameFollowupObservations = { prompt: string; outcome: unknown };

async function _askFollowupTool(options: {
  host: DataAgentHost;
  observations: RenameFollowupObservations;
  text: string;
}): Promise<{
  text: string;
  state: ReturnType<typeof createDataAgentRunState>;
}> {
  const { host, observations, text } = options;
  observations.prompt = text;
  const line =
    text.match(/<dashboard_card>[^\n]*<\/dashboard_card>/)?.[0] ?? "";
  const reference = line.match(/\[dashboard \d+\]/)?.[0] ?? "[dashboard 1]";
  const state = createDataAgentRunState();
  const tool = createAddDashboardBlockTool({
    context: createPartialDoubleForTest<QueryToolContext>({ host, state }),
  });
  observations.outcome = (
    await tool.execute("followup", {
      dashboard: reference,
      block: { kind: "HeadingBlock", text: "Follow-up" },
      summary: "Add heading",
    })
  ).details.outcome;
  return { text: "Done", state };
}

/**
 * Creates a conversation on the production host whose agent tries to add a
 * heading to the dashboard named in the latest card outcome, recording the
 * prompt and the tool outcome. Called by `_initialFollowupConversation` to
 * observe how a follow-up after a rename card targets that dashboard.
 */
export function createRenameFollowupConversation(options: {
  turn: DataAgentTurnOptions;
  observations: RenameFollowupObservations;
}): DataAgentConversation {
  return createAgentConversation({
    turnRef: { current: options.turn },
    datasets: [],
    createDataAgent: (host) => {
      return createPartialDoubleForTest<DataAgent>({
        agent: { abort: vi.fn(), state: { messages: [] } },
        ask: ({ message }: { message: string }) => {
          return _askFollowupTool({
            host,
            observations: options.observations,
            text: message,
          });
        },
      });
    },
  });
}

/** Runs the persisted card follow-up through actual conversation settlement. */
export function askRenameFollowup(options: {
  conversation: DataAgentConversation;
  turn: DataAgentTurnOptions;
}): Promise<ChatModelRunResult> {
  const { conversation, turn } = options;
  return askConversationDataAgent({
    conversations: new Map(),
    turn,
    createConversation: () => {
      return conversation;
    },
    buildTurnInputs: (current, context) => {
      return buildAgentTurnInputs({
        conversation: current,
        turn,
        datasets: [],
        pageContext: turn.pageContext,
        privacy: "hosted",
        isNewConversation: context?.isNew,
      });
    },
  });
}
