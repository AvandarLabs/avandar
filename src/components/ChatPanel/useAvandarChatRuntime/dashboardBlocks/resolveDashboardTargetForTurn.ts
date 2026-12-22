import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import {
  canEditDashboard,
  loadWorkspaceDashboardCandidates,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import { getPresetDashboardAliases } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dashboardHistoryReferenceHelpers";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { resolveAgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";

const workspaceDashboardsByTurn = new WeakMap<
  DataAgentTurnOptions,
  Promise<readonly AgentDashboardCandidate[]>
>();

function _contextDashboardsOf(
  turn: DataAgentTurnOptions,
): AgentDashboardCandidate[] {
  const gadgetContext = turn.gadgetContext;
  const activeRefs = [
    ...(gadgetContext?.attachedRefs ?? []),
    ...ChatMentionToken.refsFromText(
      getLastQuestionFromMessages(turn.apiMessages),
    ),
  ];
  const activeKeys = new Set(activeRefs.map(ChatMentionToken.buildRefKey));
  const activeContexts = [...(gadgetContext?.contexts?.entries() ?? [])]
    .filter(([key]) => {
      return activeKeys.has(key);
    })
    .map(([, context]) => {
      return context;
    });
  return activeContexts.flatMap((context) => {
    return context.kind === "dashboard"
      ? [{ id: context.ref.gadgetId, name: context.name }]
      : context.kind === "dashboard_tile"
        ? [{ id: context.ref.gadgetId, name: context.dashboardName }]
        : [];
  });
}

function _loadWorkspaceDashboardsOnce(
  turn: DataAgentTurnOptions,
): Promise<readonly AgentDashboardCandidate[]> {
  const existing = workspaceDashboardsByTurn.get(turn);
  if (existing) {
    return existing;
  }
  const loading = loadWorkspaceDashboardCandidates(turn.workspaceId);
  workspaceDashboardsByTurn.set(turn, loading);
  loading.catch(() => {
    workspaceDashboardsByTurn.delete(turn);
  });
  return loading;
}

function _getOpenEditorDashboardId(
  editor: DataAgentTurnOptions["dashboardEditor"],
): string | undefined {
  return editor
    ? (editor.route?.dashboardId ?? editor.activeDashboardId)
    : undefined;
}

function _getInitialShadowedAliases(
  turn: DataAgentTurnOptions,
): ReadonlySet<string> | undefined {
  const registry = turn.dashboardAliases;
  if (!registry || !turn.isInitialConversationAsk) {
    return undefined;
  }
  const latestUser = turn.apiMessages.findLast((message) => {
    return message.role === "user";
  });
  return new Set([
    ...registry.shadowedAliases,
    ...getPresetDashboardAliases(latestUser?.content ?? ""),
  ]);
}

/**
 * Resolves editable targets for `addAgentDashboardBlock` and
 * `renameAgentDashboard` from the current turn only.
 */
export async function resolveDashboardTargetForTurn(options: {
  turn: DataAgentTurnOptions;
  requested: string;
}): Promise<
  Awaited<ReturnType<typeof resolveAgentDashboardTarget>> | undefined
> {
  const { turn, requested } = options;
  const pageDashboard = turn.pageContext?.dashboard;
  try {
    return await resolveAgentDashboardTarget({
      requested,
      openEditorDashboardId: _getOpenEditorDashboardId(turn.dashboardEditor),
      pageDashboard: pageDashboard
        ? { id: pageDashboard.id, name: pageDashboard.name }
        : undefined,
      contextDashboards: _contextDashboardsOf(turn),
      loadWorkspaceDashboards: () => {
        return _loadWorkspaceDashboardsOnce(turn);
      },
      canEdit: canEditDashboard,
      ...(turn.dashboardAliases
        ? {
            shadowedAliases: _getInitialShadowedAliases(turn),
            resolveDashboardAlias: (normalizedAlias: string) => {
              return turn.dashboardAliases?.activeByAlias.get(normalizedAlias);
            },
          }
        : {}),
    });
  } catch {
    return undefined;
  }
}
