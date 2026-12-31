import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { parseChatTitle } from "$/agent/dashboardBlocks/dashboardEditFieldHelpers";
import { dashboardEditCopy } from "@/components/ChatPanel/copy/dashboardEditCopy";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { makeModelTextFromDashboardEditOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditMaskHelpers";
import {
  getPlacementFromPosition,
  type DashboardSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { hasDashboardRefsToHide } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { deliverHostedEdit } from "./deliverHostedEdit";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type {
  DashboardEditBridge,
  DashboardEditDeliveryOutcome,
  DashboardEditRoute,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { MutableRefObject } from "react";

/** Result of applying a hosted dashboard rename or block insert. */
export type HostedDashboardEditResult = {
  handled: boolean;
  stale?: boolean;
  overrideText?: string;
  modelText?: string;
  retrySource?: RetryContextSource;
};

/** Inputs for applying a hosted dashboard edit response. */
export type ApplyHostedDashboardEditOptions = {
  response: ChatResponse.T;
  currentPageContext: ChatPageContext.T;
  workspaceId: Workspace.Id;
  turnId?: string;
  editorRoute?: DashboardEditRoute;
  abortSignal?: AbortSignal;
  dashboardSnapshot?: DashboardSnapshot;
  isGenerationStale: () => boolean;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  approveSql: (sql: string) => Promise<boolean>;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  dashboardEditorDispatch: ReturnType<
    typeof DashboardEditorStateManager.useDispatch
  >;
  dashboardEditBridge?: DashboardEditBridge;
};

function _isTurnCanceled(options: ApplyHostedDashboardEditOptions): boolean {
  return options.isGenerationStale() || Boolean(options.abortSignal?.aborted);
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
  return options.currentPageContext.app === "dashboards" &&
    shouldQueueDashboardBlock(dashboardId) &&
    dashboardId
    ? dashboardId
    : undefined;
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
    ...(options.kind === "rename"
      ? {
          modelText: makeModelTextFromDashboardEditOutcome({
            kind: "rename",
            outcome: "unavailable",
          }),
        }
      : {}),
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
  if (!title || hasDashboardRefsToHide(title)) {
    return {
      handled: true,
      overrideText: dashboardEditCopy({ kind: "rename", outcome: "failed" }),
      modelText: makeModelTextFromDashboardEditOutcome({
        kind: "rename",
        outcome: "failed",
      }),
      retrySource: { dashboardAction: "rename:failed" },
    };
  }
  const pendingId = options.turnId ?? crypto.randomUUID();
  const { outcome } = await deliverHostedEdit({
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
    modelText: makeModelTextFromDashboardEditOutcome({
      kind: "rename",
      title,
      outcome,
    }),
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

/**
 * What the chat says about an inserted block. A block that landed where it
 * was asked to go is named, and the user is told that it is not saved yet.
 */
function _getInsertText(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
  outcome: Exclude<DashboardEditDeliveryOutcome, "stale"> | "failed";
}): string {
  const { editOptions, block, outcome } = options;
  if (outcome !== "applied") {
    return dashboardEditCopy({ kind: "insert", outcome });
  }
  if (block.kind === "Map") {
    return i18n._(
      msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`,
    );
  }
  const addedText =
    editOptions.copyRef.current.formatDashboardBlockAdded(block);
  return `${addedText} ${i18n._(msg`Remember to Save your changes.`)}`;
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
    await deliverHostedEdit({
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
    overrideText: _getInsertText({ editOptions, block, outcome }),
    retrySource: _buildInsertRetrySource({
      blockKind: block.kind,
      placement: edit.placement,
      outcome,
    }),
  };
}

type BlockPlacementLookup =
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

async function _getBlockPlacement(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  turnId: string;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
}): Promise<BlockPlacementLookup> {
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
  return placement === "stale" || placement === "open_dashboard"
    ? {
        kind: "result",
        result: _placementErrorResult({ placement, blockKind: block.kind }),
      }
    : { kind: "ready", placement };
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
      : {
          ..._unavailableResult({ kind: "insert", blockKind: block.kind }),
          overrideText: options.copyRef.current.dashboardOnlyBlock,
        };
  }
  const turnId = options.turnId ?? crypto.randomUUID();
  const resolved = await _getBlockPlacement({
    editOptions: options,
    dashboardId,
    turnId,
    block,
  });
  if (resolved.kind === "result") {
    return resolved.result;
  }
  const item = buildPendingDashboardBlock({ block });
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
  options: Readonly<ApplyHostedDashboardEditOptions>,
): Promise<HostedDashboardEditResult> {
  if (options.response.dashboardEditRejected) {
    const { kind, reason } = options.response.dashboardEditRejected;
    return reason === "unavailable"
      ? _unavailableResult({ kind })
      : {
          handled: true,
          overrideText: dashboardEditCopy({ kind, outcome: "failed" }),
          ...(kind === "rename"
            ? {
                modelText: makeModelTextFromDashboardEditOutcome({
                  kind,
                  outcome: "failed",
                }),
              }
            : {}),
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
