import { formatDashboardCardLine } from "$/agent/dashboardBlocks/dashboardCardLine";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import { makeDashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import {
  hideEarlierDashboardRefs,
  hideEarlierPlaceholders,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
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
    ? hideEarlierDashboardRefs(hideEarlierPlaceholders(rawQuestion))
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

function _escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _buildRenameHistoryMasks(): Array<{
  pattern: RegExp;
  replacement: string;
}> {
  const title = "__dashboard_title__";
  const localized = (["applied", "unchanged", "pending"] as const).map(
    (outcome) => {
      return dashboardEditCopy({ kind: "rename", title, outcome });
    },
  );
  const english = [
    `Renamed this dashboard to "${title}". Remember to Save your changes.`,
    `This dashboard is already named "${title}".`,
    `Ready to rename the dashboard to "${title}". Confirm below to save.`,
    `Renamed this dashboard to "${title}".`,
    `Ready to rename the dashboard to "${title}".`,
  ];
  return [...new Set([...localized, ...english])].flatMap((template) => {
    const parts = template.split(title);
    return parts.length > 1
      ? [
          {
            pattern: new RegExp(
              parts.map(_escapePattern).join("[\\s\\S]*?"),
              "gi",
            ),
            replacement: template.replaceAll(title, "[dashboard]"),
          },
        ]
      : [];
  });
}

function _getAliasRegistry(
  conversation: DataAgentConversation,
): HostedDashboardAliasRegistry {
  let registry = conversation.dashboardAliases;
  if (!registry) {
    registry = {
      byId: new Map(),
      activeByAlias: new Map(),
      nameById: new Map(),
      maskedNames: new Map(),
      nextIndex: 1,
    };
    conversation.dashboardAliases = registry;
  }
  registry.nameById ??= new Map();
  registry.activeByAlias.clear();
  if (conversation.turnRef) {
    conversation.turnRef.current.dashboardAliases = registry;
  }
  return registry;
}

function _allocateOpaqueAlias(options: {
  registry: HostedDashboardAliasRegistry;
  dashboardId?: string;
  name: string;
  activate: boolean;
}): string {
  const { registry, dashboardId, name, activate } = options;
  const trimmed = name.trim();
  if (!dashboardId) {
    if (trimmed) {
      registry.maskedNames.set(trimmed, "[dashboard]");
    }
    return "[dashboard]";
  }
  let alias = registry.byId.get(dashboardId);
  if (!alias) {
    alias = `[dashboard ${registry.nextIndex}]`;
    registry.nextIndex += 1;
    registry.byId.set(dashboardId, alias);
  }
  if (activate) {
    registry.activeByAlias.set(alias.toLowerCase(), dashboardId);
    registry.nameById.set(dashboardId, name);
  }
  if (trimmed) {
    registry.maskedNames.set(trimmed, alias);
  }
  return alias;
}

/** Formats one hosted dashboard name as a scoped opaque `[dashboard N]` ref. */
export type FormatHostedDashboardName = (input: {
  dashboardId?: string;
  name: string;
}) => string;

/** Expands active dashboard references only at device-local text boundaries. */
export function resolveDashboardAliasText(
  options: Readonly<{
    registry: HostedDashboardAliasRegistry | undefined;
    text: string;
  }>,
): { text: string; unresolved: boolean } {
  const text = options.text.replace(
    /\[\s*dashboard\s+(\d+)\s*\]/gi,
    (reference, index: string) => {
      const dashboardId = options.registry?.activeByAlias.get(
        `[dashboard ${Number(index)}]`,
      );
      const name = dashboardId
        ? options.registry?.nameById.get(dashboardId)
        : undefined;
      return name ?? reference;
    },
  );
  return {
    text,
    unresolved:
      hideEarlierDashboardRefs(text) !== text ||
      text.includes("[earlier dashboard]"),
  };
}

function _createAliasTextMasker(options: {
  registry: HostedDashboardAliasRegistry;
  renameHistoryMasks: ReturnType<typeof _buildRenameHistoryMasks>;
  mask: (text: string) => string;
}): (text: string) => string {
  const { registry, renameHistoryMasks } = options;
  return (text: string): string => {
    let result = renameHistoryMasks.reduce((masked, entry) => {
      return masked.replace(entry.pattern, () => {
        return entry.replacement;
      });
    }, text);
    const entries = [...registry.maskedNames.entries()].sort((a, b) => {
      return b[0].length - a[0].length;
    });
    entries.forEach(([rawName, alias]) => {
      if (rawName && result.includes(rawName)) {
        result = result.replaceAll(rawName, alias);
      }
    });
    return options.mask(result);
  };
}

function _createDashboardNameFormatter(options: {
  registry: HostedDashboardAliasRegistry;
  activate: boolean;
}): FormatHostedDashboardName {
  return (input) => {
    return _allocateOpaqueAlias({
      registry: options.registry,
      dashboardId: input.dashboardId,
      name: input.name,
      activate: options.activate,
    });
  };
}

/**
 * Creates a hosted dashboard-name formatter and text masker backed by
 * monotonic, ID-keyed opaque references (`[dashboard 1]`, ...).
 * Detached tokens expire each turn and are never reassigned.
 */
export function createHostedDashboardNameMasker(options: {
  conversation: DataAgentConversation;
  mask: (text: string) => string;
}): {
  formatDashboardName: FormatHostedDashboardName;
  formatDashboardHistoryName: FormatHostedDashboardName;
  resolveDashboardAliasText: (text: string) => {
    text: string;
    unresolved: boolean;
  };
  maskTextWithAliases: (text: string) => string;
} {
  const registry = _getAliasRegistry(options.conversation);
  // Legacy display-only copy in another locale still relies on name masking.
  // Rename producers store title-less model text, so their stored history is
  // safe independently of the locale a later session uses.
  const renameHistoryMasks = _buildRenameHistoryMasks();
  const formatDashboardName = _createDashboardNameFormatter({
    registry,
    activate: true,
  });
  const formatDashboardHistoryName = _createDashboardNameFormatter({
    registry,
    activate: false,
  });
  const maskTextWithAliases = _createAliasTextMasker({
    registry,
    renameHistoryMasks,
    mask: (text) => {
      return options.mask(text);
    },
  });
  return {
    formatDashboardName,
    formatDashboardHistoryName,
    maskTextWithAliases,
    resolveDashboardAliasText: (text) => {
      return resolveDashboardAliasText({ registry, text });
    },
  };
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
  status: ReturnType<
    typeof AgentDashboardCardStore.listUnreported
  >[number]["status"];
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
