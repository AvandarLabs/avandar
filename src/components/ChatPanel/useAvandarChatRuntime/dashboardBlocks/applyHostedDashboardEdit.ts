import { parseChatTitle } from "$/agent/dashboardBlocks/DashboardEditFields";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import {
  getPlacementFromPosition,
  type DashboardSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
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

async function _submitViaBridge(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
}) {
  const { editOptions, dashboardId, pendingId, edit } = options;
  const bridge = editOptions.dashboardEditBridge;
  if (!bridge || editOptions.editorRoute?.dashboardId !== dashboardId) {
    return "stale" as const;
  }
  return bridge.submit({
    dashboardId,
    epoch: editOptions.editorRoute.epoch,
    pendingId,
    edit,
    isCurrent: () => {
      return !editOptions.isGenerationStale();
    },
    signal: editOptions.abortSignal,
  });
}

function _logBlockAdded(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  block: NonNullable<ChatResponse.T["dashboardBlock"]>;
  dashboardId: string;
}): void {
  const { editOptions, block, dashboardId } = options;
  const payload = ChatAnalyticsPayloads.fromDashboardBlock({
    block,
    dashboardId,
    editorState: editOptions.dashboardEditorStateRef.current,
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

async function _applyRename(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  const dashboardId = _getValidEditorDashboardId(options);
  if (!dashboardId) {
    return { handled: true };
  }
  const title = parseChatTitle(options.response.dashboardRename?.title);
  if (!title) {
    return {
      handled: true,
      overrideText: dashboardEditCopy({ kind: "rename", outcome: "failed" }),
    };
  }
  const pendingId = options.turnId ?? crypto.randomUUID();
  const edit: DashboardEdit = { kind: "rename", title };
  if (!options.dashboardEditBridge) {
    options.dashboardEditorDispatch.queuePendingEdit?.({
      dashboardId,
      pendingId,
      edit,
    });
    return {
      handled: true,
      overrideText: dashboardEditCopy({
        kind: "rename",
        title,
        outcome: "applied",
      }),
    };
  }
  const outcome = await _submitViaBridge({
    editOptions: options,
    dashboardId,
    pendingId,
    edit,
  });
  return outcome === "stale"
    ? { handled: true, stale: true }
    : {
        handled: true,
        overrideText: dashboardEditCopy({ kind: "rename", title, outcome }),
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
  if (!editOptions.dashboardEditBridge) {
    _logBlockAdded({ editOptions, block, dashboardId });
    editOptions.dashboardEditorDispatch.queuePendingBlock({
      pendingId: turnId,
      block: edit.item,
      dashboardId,
    });
    return { handled: true };
  }
  const outcome = await _submitViaBridge({
    editOptions,
    dashboardId,
    pendingId: turnId,
    edit,
  });
  if (outcome === "stale") {
    return { handled: true, stale: true };
  }
  if (outcome === "applied" || outcome === "fallback") {
    _logBlockAdded({ editOptions, block, dashboardId });
  }
  const shouldOverride =
    outcome !== "applied" || editOptions.response.assistantText.trim() === "";
  return {
    handled: true,
    ...(shouldOverride
      ? { overrideText: dashboardEditCopy({ kind: "insert", outcome }) }
      : {}),
  };
}

async function _applyBlockInsert(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  const block = options.response.dashboardBlock;
  const dashboardId = _getValidEditorDashboardId(options);
  if (!block || !dashboardId) {
    return { handled: false };
  }
  if (block.kind === "DataViz" && !(await options.approveSql(block.sql))) {
    const failed = dashboardEditCopy({ kind: "insert", outcome: "failed" });
    return {
      handled: true,
      stale: options.isGenerationStale(),
      overrideText: failed,
    };
  }
  if (options.isGenerationStale()) {
    return { handled: true, stale: true };
  }
  const turnId = options.turnId ?? crypto.randomUUID();
  const placement = getPlacementFromPosition({
    dashboardId,
    turnId,
    snapshot: options.dashboardSnapshot,
    position: block.position,
  });
  if (placement === "stale") {
    return { handled: true, stale: true };
  }
  if (placement === "open_dashboard") {
    const open = dashboardEditCopy({
      kind: "insert",
      outcome: "open_dashboard",
    });
    return { handled: true, overrideText: open };
  }
  const item = buildPendingDashboardBlock(block);
  return _deliverBlockInsert({
    editOptions: options,
    dashboardId,
    turnId,
    block,
    edit: { kind: "insert", item, placement },
  });
}

/**
 * Applies a hosted dashboard rename or positioned block insertion through
 * `DashboardEditBridge` and returns localized confirmation copy.
 */
export async function applyHostedDashboardEdit(
  options: ApplyHostedDashboardEditOptions,
): Promise<HostedDashboardEditResult> {
  if (options.response.dashboardRename) {
    return _applyRename(options);
  }
  if (options.response.dashboardBlock) {
    return _applyBlockInsert(options);
  }
  return { handled: false };
}
