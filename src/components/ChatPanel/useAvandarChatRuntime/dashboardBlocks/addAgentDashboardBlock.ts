import {
  canEditDashboard,
  loadWorkspaceDashboardCandidates,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { getPlacementFromPosition } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { resolveAgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type {
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type {
  DashboardEdit,
  Placement,
} from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

type AddDashboardBlockRequest = Parameters<
  NonNullable<DataAgentHost["addDashboardBlock"]>
>[0];
type RenameDashboardRequest = Parameters<
  NonNullable<DataAgentHost["renameDashboard"]>
>[0];

type RouteDashboardEditRequest =
  | { kind: "insert"; dashboard: string; block: ChatGeneratedDashboardBlock }
  | { kind: "rename"; dashboard: string; title: string };

type ResolvedPlacement =
  | { kind: "open_dashboard" }
  | { kind: "stale" }
  | { kind: "resolved"; placement: Placement; fallback: boolean };

type DeliverToEditorOptions = Readonly<{
  turn: DataAgentTurnOptions;
  editor: NonNullable<DataAgentTurnOptions["dashboardEditor"]>;
  dashboardId: string;
  request: RouteDashboardEditRequest;
  placement: Placement;
  fallback: boolean;
  isCurrent: () => boolean;
}>;

type RouteDashboardEditOptions = Readonly<{
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  request: RouteDashboardEditRequest;
  isCurrentTurn?: () => boolean;
}>;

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
    ...ChatMentionToken.refsFromText(getLastQuestionFromMessages(turn.apiMessages)),
  ];
  const activeKeys = new Set(activeRefs.map(ChatMentionToken.buildRefKey));
  const activeContexts = [...(gadgetContext?.contexts?.entries() ?? [])]
    .filter(([key]) => activeKeys.has(key))
    .map(([, context]) => context);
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

function _stripPosition(
  block: ChatGeneratedDashboardBlock,
): ChatGeneratedDashboardBlock {
  const { position: _ignoredPosition, ...stored } = block;
  return stored;
}

const _isRelativePosition = (
  position: ChatGeneratedDashboardBlock["position"],
): boolean => {return position !== undefined && typeof position === "object"};

function _getOpenEditorDashboardId(
  editor: DataAgentTurnOptions["dashboardEditor"],
): string | undefined {
  return editor
    ? (editor.route?.dashboardId ?? editor.activeDashboardId)
    : undefined;
}

function _getInsertPlacement(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    block: ChatGeneratedDashboardBlock;
    targetDashboardId: string | undefined;
  }>,
): ResolvedPlacement {
  const { turn, block, targetDashboardId } = options;
  if (_isRelativePosition(block.position) && !targetDashboardId) {
    return { kind: "open_dashboard" };
  }
  const resolved = getPlacementFromPosition({
    dashboardId: targetDashboardId ?? "",
    turnId: turn.turnId ?? turn.dashboardSnapshot?.turnId ?? "",
    position: block.position,
    snapshot: turn.dashboardSnapshot,
  });
  if (resolved === "open_dashboard" || resolved === "stale") {
    return { kind: resolved };
  }
  return {
    kind: "resolved",
    placement: resolved,
    fallback: "fallback" in resolved ? resolved.fallback : false,
  };
}

function _logBlockAdded(options: {
  turn: DataAgentTurnOptions;
  payload: ReturnType<typeof ChatAnalyticsPayloads.fromDashboardBlock>;
}): void {
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: options.turn.workspaceId,
    app: "dashboards",
    payload: options.payload,
  });
}

type SubmitToBridgeOptions = DeliverToEditorOptions & {
  edit: DashboardEdit;
  payload:
    | ReturnType<typeof ChatAnalyticsPayloads.fromDashboardBlock>
    | undefined;
};

async function _submitToBridge(
  options: SubmitToBridgeOptions,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, editor, dashboardId, edit, payload, fallback, isCurrent } =
    options;
  const epoch = editor.route?.epoch ?? 0;
  const pendingId = turn.turnId ?? crypto.randomUUID();
  const outcome = await editor.bridge!.submit({
    dashboardId,
    epoch,
    pendingId,
    edit,
    isCurrent,
    signal: turn.turnCancelSignal ?? turn.abortSignal,
  });
  if (outcome === "applied" || outcome === "fallback") {
    const shouldLog =
      editor.bridge!.claimAnalytics?.({ epoch, pendingId }) ?? true;
    if (payload && shouldLog) {
      const receipt = editor.bridge!.getReceipt?.({ epoch, pendingId });
      _logBlockAdded({
        turn,
        payload:
          receipt?.blockCountAfter !== undefined
            ? { ...payload, blockCountAfter: receipt.blockCountAfter }
            : payload,
      });
    }
    return {
      kind: "added_to_editor",
      ...(fallback || outcome === "fallback" ? { fallback: true } : {}),
    };
  }
  return { kind: outcome };
}

async function _deliverToEditor(
  options: DeliverToEditorOptions,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, editor, dashboardId, request, placement, fallback } = options;
  const storedBlock =
    request.kind === "insert" ? _stripPosition(request.block) : undefined;
  const payload = storedBlock
    ? ChatAnalyticsPayloads.fromDashboardBlock({
        block: storedBlock,
        dashboardId,
        editorState: editor.getState(),
      })
    : undefined;
  const edit: DashboardEdit =
    request.kind === "rename"
      ? { kind: "rename", title: request.title }
      : { kind: "insert", item: buildPendingDashboardBlock(storedBlock!), placement };
  if (editor.bridge) {
    return _submitToBridge({ ...options, edit, payload });
  }
  const pendingId = turn.turnId ?? crypto.randomUUID();
  const isBottom =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (editor.dispatch.queuePendingEdit) {
    editor.dispatch.queuePendingEdit({ pendingId, edit, dashboardId });
  } else if (isBottom && storedBlock) {
    editor.dispatch.queuePendingBlock({
      pendingId,
      block: edit.item,
      dashboardId,
    });
  } else {
    return { kind: "unavailable" };
  }
  if (payload) {
    _logBlockAdded({ turn, payload });
  }
  return { kind: "added_to_editor", ...(fallback ? { fallback: true } : {}) };
}

function _pushCard(options: {
  cards: AgentDashboardBlockData[];
  candidates: readonly AgentDashboardCandidate[];
  request: RouteDashboardEditRequest;
  placement: Placement;
}): DataAgentDashboardBlockOutcome {
  const { cards, candidates, request, placement } = options;
  if (request.kind === "rename") {
    cards.push(
      AgentDashboardBlock.createEdit({
        proposal: { kind: "rename", title: request.title },
        candidates,
      }),
    );
    return { kind: "card_shown" };
  }
  const isRelative = _isRelativePosition(request.block.position);
  cards.push(
    AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block: _stripPosition(request.block),
        placement,
        ...(isRelative && candidates[0]
          ? { anchorDashboardId: candidates[0].id }
          : {}),
      },
      candidates,
    }),
  );
  return { kind: "card_shown" };
}

async function _resolveTargetSafe(options: {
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
      ...(turn.dashboardAliases ? {
        resolveDashboardAlias: (normalizedAlias: string) => {
          return turn.dashboardAliases?.activeByAlias.get(normalizedAlias);
        },
      } : {}),
    });
  } catch {
    return undefined;
  }
}

function _getPlacementForTarget(options: {
  turn: DataAgentTurnOptions;
  request: RouteDashboardEditRequest;
  target: Awaited<ReturnType<typeof resolveAgentDashboardTarget>>;
}): ResolvedPlacement {
  const { turn, request, target } = options;
  if (request.kind !== "insert") {
    return {
      kind: "resolved",
      placement: { edge: "bottom", fallback: false },
      fallback: false,
    };
  }
  const targetDashboardId =
    target.kind === "editor"
      ? target.dashboardId
      : target.kind === "card" && target.candidates.length === 1
        ? target.candidates[0]?.id
        : undefined;
  return _getInsertPlacement({ turn, block: request.block, targetDashboardId });
}

function _isTurnStillCurrent(options: RouteDashboardEditOptions): boolean {
  const { turn, isCurrentTurn } = options;
  return (
    (isCurrentTurn?.() ?? true) &&
    !turn.isStale?.() &&
    !turn.abortSignal?.aborted &&
    !turn.turnCancelSignal?.aborted
  );
}

async function _routeDashboardEdit(
  options: RouteDashboardEditOptions,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, cards, request } = options;
  const isCurrent = (): boolean => {
    return _isTurnStillCurrent(options);
  };
  if (!isCurrent()) {
    return { kind: "stale" };
  }
  const target = await _resolveTargetSafe({
    turn,
    requested: request.dashboard,
  });
  if (!target || !isCurrent()) {
    return { kind: !target ? "unavailable" : "stale" };
  }
  const resolved = _getPlacementForTarget({ turn, request, target });
  if (resolved.kind !== "resolved") {
    return { kind: resolved.kind };
  }
  if (target.kind === "editor" && turn.dashboardEditor) {
    return _deliverToEditor({
      turn,
      editor: turn.dashboardEditor,
      dashboardId: target.dashboardId,
      request,
      placement: resolved.placement,
      fallback: resolved.fallback,
      isCurrent,
    });
  }
  if (target.kind === "card") {
    return _pushCard({
      cards,
      candidates: target.candidates,
      request,
      placement: resolved.placement,
    });
  }
  return target.kind === "editor" ? { kind: "no_current" } : target;
}

type PublicDashboardEditOptions<T> = Readonly<{
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  request: T;
  isCurrentTurn?: () => boolean;
}>;

/** Finds the target dashboard and delivers or shows a card for the edit. */
export function addAgentDashboardBlock(
  options: PublicDashboardEditOptions<AddDashboardBlockRequest>,
): Promise<DataAgentDashboardBlockOutcome> {
  return _routeDashboardEdit({
    ...options,
    request: { kind: "insert", ...options.request },
  });
}

/** Finds the target dashboard and renames the draft or shows a card. */
export function renameAgentDashboard(
  options: PublicDashboardEditOptions<RenameDashboardRequest>,
): Promise<DataAgentDashboardBlockOutcome> {
  return _routeDashboardEdit({
    ...options,
    request: { kind: "rename", ...options.request },
  });
}
