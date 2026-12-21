import {
  canEditDashboard,
  canEditWorkspaceDashboard,
  loadWorkspaceDashboardCandidates,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { resolveAgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type {
  AgentTurnGadgetContext,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";

type AddDashboardBlockRequest = Parameters<
  NonNullable<DataAgentHost["addDashboardBlock"]>
>[0];

/** Every dashboard the turn's mentions and tray name. */
function _contextDashboardsOf(
  gadgetContext: AgentTurnGadgetContext | undefined,
): AgentDashboardCandidate[] {
  return [...(gadgetContext?.contexts?.values() ?? [])].flatMap((context) => {
    return context.kind === "dashboard"
      ? [{ id: context.ref.gadgetId, name: context.name }]
      : [];
  });
}

/**
 * The workspace's dashboards each turn loaded, by the turn's options. A turn
 * is a fresh object, so nothing carries over to the next one.
 */
const workspaceDashboardsByTurn = new WeakMap<
  DataAgentTurnOptions,
  Promise<readonly AgentDashboardCandidate[]>
>();

/**
 * The workspace's dashboards, loaded once per turn however many times the
 * agent names a dashboard. A failed load is not kept, so the next call
 * tries again.
 */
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

/**
 * Queues the block unsaved into the open editor and logs that it reached
 * the dashboard. The payload is built first, so its count reads the
 * editor's content before the block lands.
 */
function _queueIntoEditor(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    editor: NonNullable<DataAgentTurnOptions["dashboardEditor"]>;
    block: ChatGeneratedDashboardBlock;
    dashboardId: string;
  }>,
): void {
  const { editor, block, dashboardId } = options;
  const payload = ChatAnalyticsPayloads.fromDashboardBlock({
    block,
    dashboardId,
    editorState: editor.getState(),
  });
  editor.dispatch.queuePendingBlock({
    pendingId: crypto.randomUUID(),
    block: buildPendingDashboardBlock(block),
    dashboardId,
  });
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: options.turn.workspaceId,
    app: "dashboards",
    payload,
  });
}

async function _canEditTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    dashboardId: string;
    isMap: boolean;
  }>,
): Promise<boolean> {
  return options.isMap
    ? canEditWorkspaceDashboard({
        workspaceId: options.turn.workspaceId,
        dashboardId: options.dashboardId,
      })
    : canEditDashboard(options.dashboardId);
}

async function _verifyMapPlacement(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    mapId: string;
    editorDashboardId: string | undefined;
  }>,
): Promise<DataAgentDashboardBlockOutcome | undefined> {
  const { turn, mapId, editorDashboardId } = options;
  const mapResult = await readChatMap({
    workspaceId: turn.workspaceId,
    mapId,
  });
  if (mapResult.kind !== "ready" || turn.isStale?.()) {
    return { kind: "map_unavailable" };
  }
  if (editorDashboardId !== undefined) {
    const canEdit = await canEditWorkspaceDashboard({
      workspaceId: turn.workspaceId,
      dashboardId: editorDashboardId,
    });
    if (!canEdit || turn.isStale?.()) {
      return { kind: "no_current" };
    }
    const liveEditorId = turn.dashboardEditor?.getState().activeDashboardId;
    if (liveEditorId !== editorDashboardId) {
      return { kind: "no_current" };
    }
  }
  return undefined;
}

async function _preflightMapAccess(
  options: Readonly<{ turn: DataAgentTurnOptions; mapId: string }>,
): Promise<boolean> {
  if (options.turn.isOffline) {
    return false;
  }
  const mapResult = await readChatMap({
    workspaceId: options.turn.workspaceId,
    mapId: options.mapId,
  });
  return mapResult.kind === "ready" && !options.turn.isStale?.();
}

function _applyTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDashboardBlockData[];
    block: ChatGeneratedDashboardBlock;
    target:
      | { kind: "editor"; dashboardId: string }
      | { kind: "card"; candidates: readonly AgentDashboardCandidate[] };
  }>,
): DataAgentDashboardBlockOutcome {
  const { turn, cards, block, target } = options;
  if (target.kind === "editor" && turn.dashboardEditor) {
    _queueIntoEditor({
      turn,
      editor: turn.dashboardEditor,
      block,
      dashboardId: target.dashboardId,
    });
    return { kind: "added_to_editor" };
  }
  if (target.kind === "card") {
    cards.push(
      AgentDashboardBlock.create({ block, candidates: target.candidates }),
    );
    return { kind: "card_shown" };
  }
  return { kind: "no_current" };
}

function _findTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
    isMap: boolean;
  }>,
) {
  const { turn, requested, isMap } = options;
  const pageDashboard = turn.pageContext?.dashboard;
  return resolveAgentDashboardTarget({
    requested,
    openEditorDashboardId: turn.dashboardEditor?.activeDashboardId,
    pageDashboard: pageDashboard
      ? { id: pageDashboard.id, name: pageDashboard.name }
      : undefined,
    contextDashboards: _contextDashboardsOf(turn.gadgetContext),
    loadWorkspaceDashboards: () => {
      return _loadWorkspaceDashboardsOnce(turn);
    },
    canEdit: (dashboardId) => {
      return _canEditTarget({ turn, dashboardId, isMap });
    },
  });
}

/**
 * The browser's `addDashboardBlock`. Finds the dashboard the agent named
 * on this device, then queues the block unsaved into the open editor, or
 * adds a card to this turn's reply. Nothing is saved here: a card saves
 * only when the user confirms it.
 */
export async function addAgentDashboardBlock(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDashboardBlockData[];
    request: AddDashboardBlockRequest;
  }>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, request } = options;
  const isMap = request.block.kind === "Map";
  if (
    isMap &&
    !(await _preflightMapAccess({ turn, mapId: request.block.mapId }))
  ) {
    return { kind: "map_unavailable" };
  }
  const target = await _findTarget({
    turn,
    requested: request.dashboard,
    isMap,
  });
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  if (request.block.kind === "Map") {
    const denial = await _verifyMapPlacement({
      turn,
      mapId: request.block.mapId,
      editorDashboardId:
        target.kind === "editor" ? target.dashboardId : undefined,
    });
    if (denial) {
      return denial;
    }
  }
  return _applyTarget({
    turn,
    cards: options.cards,
    block: request.block,
    target,
  });
}
