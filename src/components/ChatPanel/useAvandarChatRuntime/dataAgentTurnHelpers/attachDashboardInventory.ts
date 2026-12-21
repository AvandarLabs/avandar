import { formatDashboardCardLine } from "$/agent/dashboardBlocks/dashboardCardLine";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { makeDashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { isPersonalDataText } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { hideEarlierPlaceholders } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import { isRestoredDashboardTitle } from "@/lib/agent/dataAgent/pagePrivacy/restoredDashboardNames";
import type { DashboardInventory } from "$/agent/dashboardBlocks/DashboardInventory";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentLocalDashboardData } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
  HostedDashboardAliasRegistry,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";

type BuildDashboardInventoryOptions = Readonly<{
  conversation: DataAgentConversation;
  pageContext: AgentPageContext | undefined;
  localDashboard?: AgentLocalDashboardData;
  isNewConversation?: boolean;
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

function _getAliasRegistry(
  conversation: DataAgentConversation,
): HostedDashboardAliasRegistry {
  let registry = conversation.dashboardAliases;
  if (!registry) {
    registry = {
      byId: new Map(),
      byAlias: new Map(),
      byName: new Map(),
      nextIndex: 1,
    };
    conversation.dashboardAliases = registry;
  }
  if (conversation.turnRef) {
    conversation.turnRef.current.dashboardAliases = registry;
  }
  return registry;
}

function _allocateOpaqueAlias(options: {
  registry: HostedDashboardAliasRegistry;
  dashboardId?: string;
  name: string;
}): string {
  const { registry, dashboardId, name } = options;
  const trimmed = name.trim();
  const existing =
    (dashboardId ? registry.byId.get(dashboardId) : undefined) ??
    registry.byName.get(trimmed);
  if (existing) {
    if (dashboardId) {
      registry.byId.set(dashboardId, existing);
      registry.byAlias.set(existing.toLowerCase(), dashboardId);
    }
    if (trimmed) {
      registry.byName.set(trimmed, existing);
    }
    return existing;
  }
  const alias = `Dashboard #${registry.nextIndex}`;
  registry.nextIndex += 1;
  if (dashboardId) {
    registry.byId.set(dashboardId, alias);
    registry.byAlias.set(alias.toLowerCase(), dashboardId);
  }
  if (trimmed) {
    registry.byName.set(trimmed, alias);
  }
  return alias;
}

function _isUnsafeHostedDashboardName(options: {
  name: string;
  masked: string;
  mask: (text: string) => string;
}): boolean {
  const { name, masked, mask } = options;
  const spacedMasked = masked.replaceAll("_", " ");
  return (
    isRestoredDashboardTitle(name) ||
    isPersonalDataText(masked) ||
    isPersonalDataText(spacedMasked) ||
    mask(spacedMasked) !== spacedMasked
  );
}

/** Formats one hosted dashboard name, returning an opaque alias if unsafe. */
export type FormatHostedDashboardName = (input: {
  dashboardId?: string;
  name: string;
}) => string;

/**
 * Creates a unified hosted dashboard-name formatter and text masker backed by
 * per-conversation opaque aliases (`Dashboard #1`, `Dashboard #2`, ...).
 */
export function createHostedDashboardNameMasker(options: {
  conversation: DataAgentConversation;
  mask: (text: string) => string;
}): {
  formatDashboardName: FormatHostedDashboardName;
  maskTextWithAliases: (text: string) => string;
} {
  const registry = _getAliasRegistry(options.conversation);
  const formatDashboardName = (input: {
    dashboardId?: string;
    name: string;
  }): string => {
    const masked = options.mask(input.name);
    if (
      !_isUnsafeHostedDashboardName({
        name: input.name,
        masked,
        mask: options.mask,
      })
    ) {
      return masked;
    }
    return _allocateOpaqueAlias({
      registry,
      dashboardId: input.dashboardId,
      name: input.name,
    });
  };
  const maskTextWithAliases = (text: string): string => {
    let result = text;
    const entries = [...registry.byName.entries()].sort((a, b) => {
      return b[0].length - a[0].length;
    });
    entries.forEach(([rawName, alias]) => {
      if (rawName && result.includes(rawName)) {
        result = result.replaceAll(rawName, alias);
      }
    });
    return options.mask(result);
  };
  return { formatDashboardName, maskTextWithAliases };
}

function _cardIdentityOf(
  turn: Readonly<DataAgentTurnOptions>,
): AgentDashboardCardIdentity | undefined {
  const userId = turn.currentUser?.id;
  return userId && turn.sessionId
    ? { workspaceId: turn.workspaceId, userId, sessionId: turn.sessionId }
    : undefined;
}

function _formatOneCardLine(options: {
  status: ReturnType<typeof AgentDashboardCardStore.listUnreported>[number]["status"];
  isHosted: boolean;
  mask: (text: string) => string;
  formatDashboardName?: FormatHostedDashboardName;
}): string {
  const { status, isHosted, mask, formatDashboardName } = options;
  const maskName = (name: string): string => {
    return isHosted && formatDashboardName
      ? formatDashboardName({
          dashboardId:
            status.status === "confirmed" ? status.dashboardId : undefined,
          name,
        })
      : mask(name);
  };
  const line =
    status.status === "confirmed"
      ? {
          kind: "confirmed" as const,
          dashboardName: status.dashboardName,
          isUnsaved: status.isUnsaved,
          operation: status.operation,
          fallback: status.fallback,
          unchanged: status.unchanged,
        }
      : { kind: "cancelled" as const, operation: status.operation };
  return formatDashboardCardLine(line, maskName);
}

/** Builds model-facing dashboard card lines and the `onReplied` marker. */
export function buildDashboardCardInputs(
  options: Readonly<{
    turn: Readonly<DataAgentTurnOptions>;
    isHosted: boolean;
    mask: (text: string) => string;
    formatDashboardName?: FormatHostedDashboardName;
  }>,
): Pick<AgentTurnInputs, "dashboardCardLines" | "onReplied"> {
  const identity = _cardIdentityOf(options.turn);
  const unreported = identity
    ? AgentDashboardCardStore.listUnreported(identity)
    : [];
  if (!identity || unreported.length === 0) {
    return { dashboardCardLines: [] };
  }
  return {
    dashboardCardLines: unreported.map((item) => {
      return _formatOneCardLine({ ...options, status: item.status });
    }),
    onReplied: () => {
      AgentDashboardCardStore.markReported(
        identity,
        unreported.map((item) => {
          return item.cardId;
        }),
      );
    },
  };
}
