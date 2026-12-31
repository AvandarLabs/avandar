import { makeSet, propEq } from "@avandar/utils";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { getDashboardAliasesFromPresetAnswer } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dashboardHistoryReferenceHelpers";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { getAgentDashboardTargetFromOptions } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  AgentDashboardCandidate,
  AgentDashboardTarget,
} from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";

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
  const activeKeys = makeSet(activeRefs, {
    hashFn: ChatMentionToken.buildRefKey,
  });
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
  const loading = AgentDashboards.loadWorkspaceDashboardCandidates(
    turn.workspaceId,
  );
  workspaceDashboardsByTurn.set(turn, loading);
  loading.catch(() => {
    workspaceDashboardsByTurn.delete(turn);
  });
  return loading;
}

function _getInitialShadowedAliases(
  turn: DataAgentTurnOptions,
): Set<string> | undefined {
  const registry = turn.dashboardAliases;
  if (!registry || !turn.isInitialConversationAsk) {
    return undefined;
  }
  const latestUser = turn.apiMessages.findLast(propEq("role", "user"));
  return new Set([
    ...registry.shadowedAliases,
    ...getDashboardAliasesFromPresetAnswer(latestUser?.content ?? ""),
  ]);
}

/**
 * Resolves editable targets for `addAgentDashboardBlock` and
 * `renameAgentDashboard` from the current turn only. Rejects when the
 * dashboards or the user's access to them cannot be read.
 */
export async function getDashboardTargetFromTurn(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
    /** A saved map only goes to a dashboard in the map's own workspace. */
    isMap?: boolean;
  }>,
): Promise<AgentDashboardTarget> {
  const { turn, requested, isMap } = options;
  const pageDashboard = turn.pageContext?.dashboard;
  return getAgentDashboardTargetFromOptions({
    requested,
    openEditorDashboardId: turn.dashboardEditor
      ? (turn.dashboardEditor.route?.dashboardId ??
        turn.dashboardEditor.activeDashboardId)
      : undefined,
    pageDashboard: pageDashboard
      ? { id: pageDashboard.id, name: pageDashboard.name }
      : undefined,
    contextDashboards: _contextDashboardsOf(turn),
    loadWorkspaceDashboards: () => {
      return _loadWorkspaceDashboardsOnce(turn);
    },
    canEdit: (dashboardId) => {
      return isMap
        ? AgentDashboards.canEditWorkspaceDashboard({
            workspaceId: turn.workspaceId,
            dashboardId,
          })
        : AgentDashboards.canEditDashboard(dashboardId);
    },
    ...(turn.dashboardAliases
      ? {
          shadowedAliases: _getInitialShadowedAliases(turn),
          getDashboardIdFromAlias: (normalizedAlias: string) => {
            return turn.dashboardAliases?.activeByAlias.get(normalizedAlias);
          },
        }
      : {}),
  });
}
