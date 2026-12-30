import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { lookUpEditTarget } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/lookUpEditTarget";
import { getPlacementFromPosition } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  AgentDashboardCandidate,
  AgentDashboardTarget,
} from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentDashboardRenameOutcome,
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

type RouteDashboardEditRequest = {
  dashboard: string;
  /** Aborts when the agent run that asked for the edit is stopped. */
  signal?: AbortSignal;
} & (
  | { kind: "insert"; block: ChatGeneratedDashboardBlock }
  | { kind: "rename"; title: string }
);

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

type PublicDashboardEditOptions<T> = {
  turn: DataAgentTurnOptions;
  cards: AgentDashboardBlockData[];
  request: T;
  isCurrentTurn?: () => boolean;
};

type RouteDashboardEditOptions =
  PublicDashboardEditOptions<RouteDashboardEditRequest>;

function _stripPosition(
  block: ChatGeneratedDashboardBlock,
): ChatGeneratedDashboardBlock {
  const { position: _ignoredPosition, ...stored } = block;
  return stored;
}

function _isRelativePosition(
  position: ChatGeneratedDashboardBlock["position"],
): boolean {
  return position !== undefined && typeof position === "object";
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
  return resolved === "open_dashboard" || resolved === "stale"
    ? { kind: resolved }
    : {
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
  const { turn, editor, dashboardId, request, edit } = options;
  const { payload, fallback, isCurrent } = options;
  const epoch = editor.route?.epoch ?? 0;
  const pendingId = turn.turnId ?? crypto.randomUUID();
  const outcome = await editor.bridge!.submit({
    dashboardId,
    epoch,
    pendingId,
    edit,
    isCurrent,
    signal: turn.turnCancelSignal ?? request.signal ?? turn.abortSignal,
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
      : {
          kind: "insert",
          item: buildPendingDashboardBlock({ block: storedBlock! }),
          placement,
        };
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

function _getPlacementForTarget(options: {
  turn: DataAgentTurnOptions;
  request: RouteDashboardEditRequest;
  target: AgentDashboardTarget;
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
  const { turn, request, isCurrentTurn } = options;
  return (
    (isCurrentTurn?.() ?? true) &&
    !turn.isStale?.() &&
    !request.signal?.aborted &&
    !turn.abortSignal?.aborted &&
    !turn.turnCancelSignal?.aborted
  );
}

function _throwIfRunStopped(options: RouteDashboardEditOptions): void {
  options.request.signal?.throwIfAborted();
  options.turn.abortSignal?.throwIfAborted();
}

/** Puts the edit in the open editor, or shows a card to confirm it. */
function _deliverToTarget(
  options: Readonly<{
    route: RouteDashboardEditOptions;
    target: AgentDashboardTarget;
    isCurrent: () => boolean;
  }>,
): DataAgentDashboardBlockOutcome | Promise<DataAgentDashboardBlockOutcome> {
  const { target, isCurrent } = options;
  const { turn, cards, request } = options.route;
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

/** The saved map a request places, or undefined for any other request. */
function _getMapId(request: RouteDashboardEditRequest): string | undefined {
  return request.kind === "insert" && request.block.kind === "Map"
    ? request.block.mapId
    : undefined;
}

async function _routeDashboardEdit(
  options: RouteDashboardEditOptions,
): Promise<DataAgentDashboardBlockOutcome> {
  const { turn, request } = options;
  const isCurrent = (): boolean => {
    return _isTurnStillCurrent(options);
  };
  _throwIfRunStopped(options);
  if (!isCurrent()) {
    return { kind: "stale" };
  }
  const lookup = await lookUpEditTarget({
    turn,
    requested: request.dashboard,
    mapId: _getMapId(request),
  });
  _throwIfRunStopped(options);
  if (!isCurrent()) {
    return { kind: "stale" };
  }
  return lookup.kind === "failed"
    ? lookup.outcome
    : _deliverToTarget({ route: options, target: lookup.target, isCurrent });
}

/**
 * Finds the target dashboard and delivers or shows a card for the block, or
 * rejects with the abort reason when the run was stopped. Called by
 * `createConversationAgentHost`.
 */
export function addAgentDashboardBlock(
  options: Readonly<PublicDashboardEditOptions<AddDashboardBlockRequest>>,
): Promise<DataAgentDashboardBlockOutcome> {
  return _routeDashboardEdit({
    ...options,
    request: { kind: "insert", ...options.request },
  });
}

/**
 * Finds the target dashboard and renames the draft or shows a card, or
 * rejects with the abort reason when the run was stopped. Called by
 * `createConversationAgentHost`.
 */
export async function renameAgentDashboard(
  options: Readonly<PublicDashboardEditOptions<RenameDashboardRequest>>,
): Promise<DataAgentDashboardRenameOutcome> {
  const outcome = await _routeDashboardEdit({
    ...options,
    request: { kind: "rename", ...options.request },
  });
  // Only placing a saved map can find that the map is gone.
  return outcome.kind === "map_unavailable" ? { kind: "unavailable" } : outcome;
}
