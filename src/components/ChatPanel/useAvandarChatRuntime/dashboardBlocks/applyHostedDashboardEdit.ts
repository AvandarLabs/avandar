import { parseChatTitle } from "$/agent/dashboardBlocks/DashboardEditFields";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  dashboardEditCopy,
  dashboardEditModelText,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import {
  getPlacementFromPosition,
  type DashboardSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { hideEarlierDashboardRefs } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RetryContextSource } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type {
  DashboardEditBridge,
  DashboardEditDeliveryOutcome,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { MutableRefObject } from "react";

/** Result of applying a hosted dashboard rename or block insert. */
export type HostedDashboardEditResult = {
  readonly handled: boolean;
  readonly stale?: boolean;
  readonly overrideText?: string;
  readonly modelText?: string;
  readonly retrySource?: RetryContextSource;
};

/** Inputs for applying a hosted dashboard edit response. */
export type ApplyHostedDashboardEditOptions = Readonly<{
  response: ChatResponse.T;
  currentPageContext: ChatPageContext.T;
  workspaceId: Workspace.Id;
  turnId?: string;
  editorRoute?: { dashboardId?: string; epoch: number };
  abortSignal?: AbortSignal;
  dashboardSnapshot?: DashboardSnapshot;
  isGenerationStale: () => boolean;
  approveSql: (sql: string) => Promise<boolean>;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  dashboardEditorDispatch: ReturnType<
    typeof DashboardEditorStateManager.useDispatch
  >;
  dashboardEditBridge?: DashboardEditBridge;
}>;

function _isTurnCanceled(options: ApplyHostedDashboardEditOptions): boolean {
  return options.isGenerationStale() || Boolean(options.abortSignal?.aborted);
}

type DeliverHostedEditResult = {
  outcome: DashboardEditDeliveryOutcome | "failed";
  blockCountAfter?: number;
  shouldLogAnalytics?: boolean;
};

type DeliverToBridgeOptions = {
  editOptions: ApplyHostedDashboardEditOptions;
  bridge: DashboardEditBridge;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
};

async function _deliverToBridge(
  options: DeliverToBridgeOptions,
): Promise<DeliverHostedEditResult> {
  const { editOptions, bridge, dashboardId, pendingId, edit } = options;
  if (editOptions.editorRoute?.dashboardId !== dashboardId) {
    return { outcome: "stale" };
  }
  const { epoch } = editOptions.editorRoute;
  const outcome = await bridge.submit({
    dashboardId,
    epoch,
    pendingId,
    edit,
    isCurrent: () => {
      return !editOptions.isGenerationStale();
    },
    signal: editOptions.abortSignal,
  });
  const receipt = bridge.getReceipt?.({ epoch, pendingId });
  const isApplied = outcome === "applied" || outcome === "fallback";
  const shouldLogAnalytics =
    isApplied && (bridge.claimAnalytics?.({ epoch, pendingId }) ?? true);
  return {
    outcome,
    blockCountAfter: receipt?.blockCountAfter,
    shouldLogAnalytics,
  };
}

async function _deliverHostedEdit(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
}): Promise<DeliverHostedEditResult> {
  const { editOptions, dashboardId, pendingId, edit } = options;
  if (editOptions.dashboardEditBridge) {
    return _deliverToBridge({
      ...options,
      bridge: editOptions.dashboardEditBridge,
    });
  }
  const dispatch = editOptions.dashboardEditorDispatch;
  if (dispatch.queuePendingEdit) {
    dispatch.queuePendingEdit({ dashboardId, pendingId, edit });
    return { outcome: edit.kind === "insert" && "edge" in edit.placement && edit.placement.fallback ? "fallback" : "applied" };
  }
  const isBottom =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (!isBottom) {
    return { outcome: "failed" };
  }
  dispatch.queuePendingBlock({ pendingId, block: edit.item, dashboardId });
  return { outcome: edit.placement.fallback ? "fallback" : "applied" };
}

function _logBlockAdded(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
  dashboardId: string;
  blockCountAfter?: number;
}): void {
  const { editOptions, block, dashboardId, blockCountAfter } = options;
  const payload = ChatAnalyticsPayloads.fromDashboardBlock({
    block,
    dashboardId,
    editorState: editOptions.dashboardEditorStateRef.current,
    blockCountAfter,
  });
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: editOptions.workspaceId,
    app: "dashboards",
    payload,
  });
}

function _getValidEditorDashboardId(
  options: ApplyHostedDashboardEditOptions,
): string | undefined {
  const dashboardId = options.currentPageContext.dashboardId;
  if (
    options.currentPageContext.app !== "dashboards" ||
    !shouldQueueDashboardBlock(dashboardId) ||
    !dashboardId
  ) {
    return undefined;
  }
  return dashboardId;
}

function _unavailableResult(options: {
  kind: "rename" | "insert";
  title?: string;
  blockKind?: string;
}): HostedDashboardEditResult {
  const action = options.blockKind
    ? `${options.kind}:unavailable:${options.blockKind}`
    : `${options.kind}:unavailable`;
  return {
    handled: true,
    overrideText: dashboardEditCopy({
      kind: options.kind,
      title: options.title,
      outcome: "unavailable",
    }),
    ...(options.kind === "rename" ? {
      modelText: dashboardEditModelText({ kind: "rename", outcome: "unavailable" }),
    } : {}),
    retrySource: { dashboardAction: action },
  };
}

async function _applyRename(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  const dashboardId = _getValidEditorDashboardId(options);
  if (!dashboardId) {
    return _unavailableResult({ kind: "rename" });
  }
  const title = parseChatTitle(options.response.dashboardRename?.title);
  if (!title || hideEarlierDashboardRefs(title) !== title || title.includes("[earlier dashboard]")) {
    return {
      handled: true,
      overrideText: dashboardEditCopy({ kind: "rename", outcome: "failed" }),
      modelText: dashboardEditModelText({ kind: "rename", outcome: "failed" }),
      retrySource: { dashboardAction: "rename:failed" },
    };
  }
  const pendingId = options.turnId ?? crypto.randomUUID();
  const { outcome } = await _deliverHostedEdit({
    editOptions: options,
    dashboardId,
    pendingId,
    edit: { kind: "rename", title },
  });
  if (outcome === "stale") {
    return _isTurnCanceled(options)
      ? { handled: true, stale: true }
      : _unavailableResult({ kind: "rename", title });
  }
  return {
    handled: true,
    overrideText: dashboardEditCopy({ kind: "rename", title, outcome }),
    modelText: dashboardEditModelText({ kind: "rename", title, outcome }),
    retrySource: { dashboardAction: `rename:${outcome}` },
  };
}

function _buildInsertRetrySource(options: {
  blockKind: string;
  placement: Extract<DashboardEdit, { kind: "insert" }>["placement"];
  outcome: Exclude<DashboardEditDeliveryOutcome, "stale"> | "failed";
}): RetryContextSource {
  const { blockKind, placement, outcome } = options;
  const label = "edge" in placement ? placement.edge : "relative";
  return {
    ...(outcome === "applied" && label === "bottom"
      ? { dashboardBlock: { kind: blockKind } }
      : {}),
    dashboardAction: `insert:${outcome}:${label}:${blockKind}`,
  };
}

type DeliverBlockInsertOptions = {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  turnId: string;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
  edit: Extract<DashboardEdit, { kind: "insert" }>;
};

async function _deliverBlockInsert(
  options: DeliverBlockInsertOptions,
): Promise<HostedDashboardEditResult> {
  const { editOptions, dashboardId, turnId, block, edit } = options;
  const { outcome, blockCountAfter, shouldLogAnalytics } =
    await _deliverHostedEdit({
      editOptions,
      dashboardId,
      pendingId: turnId,
      edit,
    });
  if (outcome === "stale") {
    return _isTurnCanceled(editOptions)
      ? { handled: true, stale: true }
      : _unavailableResult({ kind: "insert", blockKind: block.kind });
  }
  if (
    (outcome === "applied" || outcome === "fallback") &&
    shouldLogAnalytics !== false
  ) {
    _logBlockAdded({ editOptions, block, dashboardId, blockCountAfter });
  }
  return {
    handled: true,
    overrideText: dashboardEditCopy({ kind: "insert", outcome }),
    retrySource: _buildInsertRetrySource({
      blockKind: block.kind,
      placement: edit.placement,
      outcome,
    }),
  };
}

type ResolveBlockPlacementResult =
  | {
      kind: "ready";
      placement: Extract<DashboardEdit, { kind: "insert" }>["placement"];
    }
  | { kind: "result"; result: HostedDashboardEditResult };

function _placementErrorResult(options: {
  placement: "stale" | "open_dashboard";
  blockKind: string;
}): HostedDashboardEditResult {
  if (options.placement === "stale") {
    return _unavailableResult({ kind: "insert", blockKind: options.blockKind });
  }
  return {
    handled: true,
    overrideText: dashboardEditCopy({
      kind: "insert",
      outcome: "open_dashboard",
    }),
    retrySource: {
      dashboardAction: `insert:open_dashboard:${options.blockKind}`,
    },
  };
}

async function _resolveBlockPlacement(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  turnId: string;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
}): Promise<ResolveBlockPlacementResult> {
  const { editOptions, dashboardId, turnId, block } = options;
  if (block.kind === "DataViz" && !(await editOptions.approveSql(block.sql))) {
    return {
      kind: "result",
      result: _isTurnCanceled(editOptions)
        ? { handled: true, stale: true }
        : {
            handled: true,
            overrideText: dashboardEditCopy({
              kind: "insert",
              outcome: "failed",
            }),
            retrySource: { dashboardAction: `insert:declined:${block.kind}` },
          },
    };
  }
  if (_isTurnCanceled(editOptions)) {
    return { kind: "result", result: { handled: true, stale: true } };
  }
  const placement = getPlacementFromPosition({
    dashboardId,
    turnId,
    snapshot: editOptions.dashboardSnapshot,
    position: block.position,
  });
  if (placement === "stale" || placement === "open_dashboard") {
    return {
      kind: "result",
      result: _placementErrorResult({ placement, blockKind: block.kind }),
    };
  }
  return { kind: "ready", placement };
}

async function _applyBlockInsert(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  const block = options.response.dashboardBlock;
  if (!block) {
    return { handled: false };
  }
  const dashboardId = _getValidEditorDashboardId(options);
  if (!dashboardId) {
    return options.currentPageContext.app === "data-explorer"
      ? { handled: false }
      : _unavailableResult({ kind: "insert", blockKind: block.kind });
  }
  const turnId = options.turnId ?? crypto.randomUUID();
  const resolved = await _resolveBlockPlacement({
    editOptions: options,
    dashboardId,
    turnId,
    block,
  });
  if (resolved.kind === "result") {
    return resolved.result;
  }
  const item = buildPendingDashboardBlock(block);
  return _deliverBlockInsert({
    editOptions: options,
    dashboardId,
    turnId,
    block,
    edit: { kind: "insert", item, placement: resolved.placement },
  });
}

/**
 * Applies a hosted dashboard rename or positioned block insertion through
 * `DashboardEditBridge` and returns localized confirmation copy.
 */
export async function applyHostedDashboardEdit(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  if (options.response.dashboardEditRejected) {
    const { kind, reason } = options.response.dashboardEditRejected;
    return reason === "unavailable"
      ? _unavailableResult({ kind })
      : {
          handled: true,
          overrideText: dashboardEditCopy({ kind, outcome: "failed" }),
          ...(kind === "rename" ? {
            modelText: dashboardEditModelText({ kind, outcome: "failed" }),
          } : {}),
          retrySource: { dashboardAction: `${kind}:failed` },
        };
  }
  if (options.response.dashboardRename) {
    return _applyRename(options);
  }
  if (options.response.dashboardBlock) {
    return _applyBlockInsert(options);
  }
  return { handled: false };
}
