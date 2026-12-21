import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { makeDashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { hideEarlierPlaceholders } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentLocalDashboardData } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type AttachDashboardInventoryOptions = Readonly<{
  conversation: DataAgentConversation;
  pageContext: AgentPageContext | undefined;
  localDashboard: AgentLocalDashboardData | undefined;
  isNewConversation: boolean | undefined;
  turn: Readonly<DataAgentTurnOptions>;
  blocks: AgentContextBlocks;
  nameOf: (ref: Gadget.Ref) => string;
  rebuildBlocks: (pageContext: AgentPageContext) => AgentContextBlocks;
}>;

/**
 * Builds the turn's device-local dashboard snapshot against the final
 * model-facing question and attaches the bounded structural inventory.
 */
export function attachDashboardInventory(
  options: AttachDashboardInventoryOptions,
): { blocks: AgentContextBlocks; hasFreshInventory: boolean } {
  const { conversation, pageContext, localDashboard, turn, blocks, nameOf } =
    options;
  if (
    !localDashboard ||
    !pageContext?.dashboard ||
    pageContext.dashboard.id !== localDashboard.dashboardId
  ) {
    if (conversation.turnRef) {
      conversation.turnRef.current.dashboardSnapshot = undefined;
    }
    return { blocks, hasFreshInventory: false };
  }
  const rawQuestion = getLastQuestionFromMessages(turn.apiMessages);
  const cleanedQuestion = options.isNewConversation
    ? hideEarlierPlaceholders(rawQuestion)
    : rawQuestion;
  const modelQuestion = ChatMentionToken.toModelText(cleanedQuestion, nameOf);
  const turnId = turn.turnId ?? crypto.randomUUID();
  const snapshot = makeDashboardSnapshot({
    dashboardId: localDashboard.dashboardId,
    turnId,
    data: localDashboard.data,
    question: modelQuestion,
    allocateToken: conversation.allocateDashboardToken,
  });
  if (conversation.turnRef) {
    conversation.turnRef.current.turnId = turnId;
    conversation.turnRef.current.dashboardSnapshot = snapshot;
  }
  return {
    blocks: options.rebuildBlocks({
      ...pageContext,
      dashboard: { ...pageContext.dashboard, inventory: snapshot.inventory },
    }),
    hasFreshInventory: true,
  };
}
