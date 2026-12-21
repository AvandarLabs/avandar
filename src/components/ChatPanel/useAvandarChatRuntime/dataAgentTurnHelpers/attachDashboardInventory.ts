import { REDACTED_DASHBOARD_NAME } from "$/agent/dashboardBlocks/dashboardCardLine";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { makeDashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { isPersonalDataText } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { hideEarlierPlaceholders } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { DashboardInventory } from "$/agent/dashboardBlocks/DashboardInventory";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentLocalDashboardData } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type BuildDashboardInventoryOptions = Readonly<{
  conversation: DataAgentConversation;
  pageContext: AgentPageContext | undefined;
  localDashboard: AgentLocalDashboardData | undefined;
  isNewConversation: boolean | undefined;
  turn: Readonly<DataAgentTurnOptions>;
  nameOf: (ref: Gadget.Ref) => string;
}>;

/**
 * Builds the turn's device-local dashboard snapshot against the final
 * model-facing question and returns the bounded structural inventory (or
 * undefined when no matching local dashboard is present).
 */
export function buildTurnDashboardInventory(
  options: BuildDashboardInventoryOptions,
): DashboardInventory | undefined {
  const { conversation, pageContext, localDashboard, turn, nameOf } = options;
  if (
    !localDashboard ||
    !pageContext?.dashboard ||
    pageContext.dashboard.id !== localDashboard.dashboardId
  ) {
    if (conversation.turnRef) {
      conversation.turnRef.current.dashboardSnapshot = undefined;
    }
    return undefined;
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
  return snapshot.inventory;
}

/**
 * Masks a dashboard name for model-facing card lines, hiding personal
 * values (including underscore-joined tokens) on hosted turns.
 */
export function maskCardDashboardName(options: {
  name: string;
  isHosted: boolean;
  mask: (text: string) => string;
}): string {
  const masked = options.mask(options.name);
  if (!options.isHosted) {
    return masked;
  }
  const spaced = options.name.replaceAll("_", " ");
  const missedByUnderscore =
    masked === options.name && options.mask(spaced) !== spaced;
  if (
    missedByUnderscore ||
    isPersonalDataText(masked) ||
    isPersonalDataText(masked.replaceAll("_", " "))
  ) {
    return REDACTED_DASHBOARD_NAME;
  }
  return masked;
}
