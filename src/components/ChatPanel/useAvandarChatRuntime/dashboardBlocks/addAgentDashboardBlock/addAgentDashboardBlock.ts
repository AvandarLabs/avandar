import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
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
  const loading = AgentDashboards.loadWorkspaceDashboardCandidates(
    turn.workspaceId,
  );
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
    ? AgentDashboards.canEditWorkspaceDashboard({
        workspaceId: options.turn.workspaceId,
        dashboardId: options.dashboardId,
      })
    : AgentDashboards.canEditDashboard(options.dashboardId);
}

function _throwIfRunStopped(
  options: Readonly<{ turn: DataAgentTurnOptions; signal?: AbortSignal }>,
): void {
  options.signal?.throwIfAborted();
  options.turn.abortSignal?.throwIfAborted();
}

type ApplyTargetOptions = {
  turn: DataAgentTurnOptions;
  signal?: AbortSignal;
  cards: AgentDashboardBlockData[];
  block: ChatGeneratedDashboardBlock;
  target:
    | { kind: "editor"; dashboardId: string }
    | { kind: "card"; candidates: readonly AgentDashboardCandidate[] };
};

function _applyTarget(
  options: Readonly<ApplyTargetOptions>,
): DataAgentDashboardBlockOutcome {
  const { turn, cards, block, target } = options;
  _throwIfRunStopped(options);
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

type AddOpenCurrentMapOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  block: Extract<ChatGeneratedDashboardBlock, { kind: "Map" }>;
  openEditorDashboardId: string;
  signal?: AbortSignal;
};

async function _addOpenCurrentMap(
  options: Readonly<AddOpenCurrentMapOptions>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, block, openEditorDashboardId } = options;
  const loaded = await (async () => {
    try {
      return await Promise.all([
        readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
        AgentDashboards.canEditWorkspaceDashboard({
          workspaceId: turn.workspaceId,
          dashboardId: openEditorDashboardId,
        }),
      ]);
    } catch {
      return undefined;
    }
  })();
  if (!loaded) {
    return turn.isStale?.() ? { kind: "stale" } : { kind: "network_error" };
  }
  const [mapResult, canEdit] = loaded;
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  const mapFailure = _mapFailureOutcome(mapResult);
  if (mapFailure) {
    return mapFailure;
  }
  const liveEditorId = turn.dashboardEditor?.getState().activeDashboardId;
  if (!canEdit || liveEditorId !== openEditorDashboardId) {
    return { kind: "no_current" };
  }
  return _applyTarget({
    ...options,
    target: { kind: "editor", dashboardId: openEditorDashboardId },
  });
}

function _mapFailureOutcome(
  mapResult: Awaited<ReturnType<typeof readChatMap>>,
): DataAgentDashboardBlockOutcome | undefined {
  if (mapResult.kind === "network_error") {
    return { kind: "network_error" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

type AddNamedMapBlockOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  dashboard: string;
  block: Extract<ChatGeneratedDashboardBlock, { kind: "Map" }>;
  signal?: AbortSignal;
};

async function _addNamedMapBlock(
  options: Readonly<AddNamedMapBlockOptions>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, dashboard, block } = options;
  const loaded = await (async () => {
    try {
      return await Promise.all([
        readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
        _findTarget({ turn, requested: dashboard, isMap: true }),
      ]);
    } catch {
      return undefined;
    }
  })();
  if (!loaded) {
    return turn.isStale?.() ? { kind: "stale" } : { kind: "network_error" };
  }
  const [mapResult, target] = loaded;
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  const mapFailure = _mapFailureOutcome(mapResult);
  if (mapFailure) {
    return mapFailure;
  }
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  if (
    target.kind === "editor" &&
    turn.dashboardEditor?.getState().activeDashboardId !== target.dashboardId
  ) {
    return { kind: "no_current" };
  }
  return _applyTarget({ ...options, target });
}

type AddMapBlockOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  dashboard: string;
  block: Extract<ChatGeneratedDashboardBlock, { kind: "Map" }>;
  signal?: AbortSignal;
};

async function _addMapBlock(
  options: Readonly<AddMapBlockOptions>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, cards, dashboard, block } = options;
  if (turn.isOffline) {
    return { kind: "map_unavailable" };
  }
  const openEditorId = turn.dashboardEditor?.activeDashboardId;
  if (dashboard.trim().toLowerCase() === "current" && openEditorId) {
    return _addOpenCurrentMap({
      turn,
      cards,
      block,
      openEditorDashboardId: openEditorId,
      signal: options.signal,
    });
  }
  return _addNamedMapBlock(options);
}

async function _findNonMapTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
  }>,
) {
  try {
    return await _findTarget({
      turn: options.turn,
      requested: options.requested,
      isMap: false,
    });
  } catch (error) {
    if (options.turn.isStale?.()) {
      return { kind: "stale" as const };
    }
    throw error;
  }
}

async function _addNonMapBlock(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDashboardBlockData[];
    request: AddDashboardBlockRequest;
  }>,
): Promise<DataAgentDashboardBlockOutcome> {
  const target = await _findNonMapTarget({
    turn: options.turn,
    requested: options.request.dashboard,
  });
  if (options.turn.isStale?.()) {
    return { kind: "stale" };
  }
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  return _applyTarget({
    turn: options.turn,
    signal: options.request.signal,
    cards: options.cards,
    block: options.request.block,
    target,
  });
}

/**
 * Places one dashboard block for the current agent turn and returns the
 * host outcome, or throws an `AbortError` when the run was stopped. Called
 * by `createConversationAgentHost`.
 */
export async function addAgentDashboardBlock(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDashboardBlockData[];
    request: AddDashboardBlockRequest;
  }>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, request } = options;
  _throwIfRunStopped({ turn, signal: request.signal });
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  if (request.block.kind === "Map") {
    return _addMapBlock({
      turn,
      cards: options.cards,
      dashboard: request.dashboard,
      block: request.block,
      signal: request.signal,
    });
  }
  return _addNonMapBlock(options);
}
