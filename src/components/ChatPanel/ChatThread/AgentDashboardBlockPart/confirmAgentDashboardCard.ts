import {
  canEditDashboard,
  saveDashboardEdit,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentDashboardCardIdentity,
  AgentDashboardCardStatus,
} from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type {
  AgentDashboardBlockData,
  AgentDashboardEditProposal,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const FAILURE_REASONS = {
  stale: "stale",
  failed: "network",
  unavailable: "unavailable",
} as const;

type ConfirmAgentDashboardCardOptions = {
  card: AgentDashboardBlockData;
  dashboard: AgentDashboardCandidate;
  identity: AgentDashboardCardIdentity;
  /** True while the owning workspace/user/session operation is still valid. */
  isCurrent?: () => boolean;
  editor: {
    activeDashboardId: string | undefined;
    editorData: DashboardEditorAppState["editorData"];
    dispatch: Pick<
      ReturnType<typeof DashboardEditorStateManager.useDispatch>,
      "queuePendingBlock"
    > &
      Partial<
        Pick<
          ReturnType<typeof DashboardEditorStateManager.useDispatch>,
          "queuePendingEdit"
        >
      >;
    bridge?: DashboardEditBridge;
  };
};

function _getProposal(
  card: AgentDashboardBlockData,
): AgentDashboardEditProposal {
  if (card.proposal) {
    return card.proposal;
  }
  return {
    kind: "insert",
    block: card.block!,
    placement: { edge: "bottom", fallback: false },
  };
}

/**
 * Builds the dashboard edit with a deterministic stable item ID per
 * `(cardId, dashboardId)` so retrying after a lost acknowledgement is
 * idempotent and never duplicates the block.
 */
function _buildEdit(options: {
  proposal: AgentDashboardEditProposal;
  cardId: string;
  dashboardId: string;
}): DashboardEdit {
  const { proposal, cardId, dashboardId } = options;
  if (proposal.kind === "rename") {
    return { kind: "rename", title: proposal.title };
  }
  const built = buildPendingDashboardBlock(proposal.block);
  const stableId = `${built.type}-${cardId}-${dashboardId}`;
  return {
    kind: "insert",
    item: {
      ...built,
      props: { ...built.props, id: stableId },
    } as typeof built,
    placement: proposal.placement,
  };
}

function _recordStatus(options: {
  identity: AgentDashboardCardIdentity;
  cardId: string;
  status: AgentDashboardCardStatus;
}): AgentDashboardCardStatus {
  const { identity, cardId, status } = options;
  AgentDashboardCardStore.setStatus(identity, cardId, status);
  return status;
}

function _confirmedStatus(options: {
  dashboard: AgentDashboardCandidate;
  proposal: AgentDashboardEditProposal;
  isUnsaved: boolean;
  fallback?: boolean;
}): AgentDashboardCardStatus {
  const { dashboard, proposal, isUnsaved, fallback } = options;
  return {
    status: "confirmed",
    dashboardId: dashboard.id,
    dashboardName: proposal.kind === "rename" ? proposal.title : dashboard.name,
    isUnsaved,
    isReported: false,
    ...(proposal.kind === "rename" ? { operation: "rename" as const } : {}),
    ...(fallback ? { fallback: true } : {}),
  };
}

function _logBlockAdded(options: {
  identity: AgentDashboardCardIdentity;
  payload: AnalyticsEventPayloads["dashboard.block_added_via_chat"];
}): void {
  const { identity, payload } = options;
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: identity.workspaceId as Workspace.Id,
    app: "dashboards",
    payload,
  });
}

function _isEditingDashboard(options: {
  editor: ConfirmAgentDashboardCardOptions["editor"];
  dashboardId: string;
}): boolean {
  const { editor, dashboardId } = options;
  return editor.bridge
    ? editor.bridge.getRoute().dashboardId === dashboardId
    : editor.activeDashboardId === dashboardId;
}

type EditorDeliveryResult = {
  outcome: "applied" | "fallback" | "unchanged" | "stale";
  blockCountAfter?: number;
};

function _deliverToLegacyDispatch(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  edit: DashboardEdit;
}): EditorDeliveryResult {
  const { card, dashboard, editor } = options.confirmOptions;
  const { edit } = options;
  const pendingId = card.cardId;
  const dashboardId = dashboard.id;
  if (editor.dispatch.queuePendingEdit) {
    editor.dispatch.queuePendingEdit({ pendingId, edit, dashboardId });
    return { outcome: "applied" };
  }
  const isBottom =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (!isBottom) {
    return { outcome: "stale" };
  }
  editor.dispatch.queuePendingBlock({
    pendingId,
    block: edit.item,
    dashboardId,
  });
  return { outcome: "applied" };
}

async function _deliverToEditor(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  edit: DashboardEdit;
  expectedEpoch?: number;
}): Promise<EditorDeliveryResult> {
  const { card, dashboard, editor } = options.confirmOptions;
  const { edit, expectedEpoch } = options;
  if (!editor.bridge) {
    return _deliverToLegacyDispatch({
      confirmOptions: options.confirmOptions,
      edit,
    });
  }
  const isStillCurrent = (): boolean => {
    return options.confirmOptions.isCurrent?.() ?? true;
  };
  if (!isStillCurrent()) {
    return { outcome: "stale" };
  }
  const route = editor.bridge.getRoute();
  const epoch = expectedEpoch ?? route.epoch;
  if (route.dashboardId !== dashboard.id || route.epoch !== epoch) {
    return { outcome: "stale" };
  }
  const outcome = await editor.bridge.submit({
    dashboardId: dashboard.id,
    epoch,
    pendingId: card.cardId,
    edit,
    isCurrent: () => {
      if (!isStillCurrent()) {
        return false;
      }
      const live = editor.bridge!.getRoute();
      return live.dashboardId === dashboard.id && live.epoch === epoch;
    },
  });
  const receipt = editor.bridge.getReceipt?.({ epoch, pendingId: card.cardId });
  return { outcome, blockCountAfter: receipt?.blockCountAfter };
}

function _logConfirmedInsert(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  delivery: EditorDeliveryResult;
}): void {
  const { proposal, delivery } = options;
  if (
    proposal.kind !== "insert" ||
    (delivery.outcome !== "applied" && delivery.outcome !== "fallback")
  ) {
    return;
  }
  const { dashboard, identity, editor } = options.confirmOptions;
  const basePayload = ChatAnalyticsPayloads.fromDashboardBlock({
    block: proposal.block,
    dashboardId: dashboard.id,
    editorState: editor,
  });
  _logBlockAdded({
    identity,
    payload:
      delivery.blockCountAfter !== undefined
        ? { ...basePayload, blockCountAfter: delivery.blockCountAfter }
        : basePayload,
  });
}

async function _confirmIntoEditor(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  edit: DashboardEdit;
  expectedEpoch?: number;
}): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit, expectedEpoch } = options;
  const { card, dashboard, identity } = confirmOptions;
  const delivery = await _deliverToEditor({
    confirmOptions,
    edit,
    expectedEpoch,
  });
  if (delivery.outcome === "stale") {
    return _recordStatus({
      identity,
      cardId: card.cardId,
      status: { status: "failed", reason: "stale" },
    });
  }
  _logConfirmedInsert({ confirmOptions, proposal, delivery });
  return _recordStatus({
    identity,
    cardId: card.cardId,
    status: _confirmedStatus({
      dashboard,
      proposal,
      isUnsaved: delivery.outcome !== "unchanged",
      fallback: delivery.outcome === "fallback",
    }),
  });
}

async function _persistEditToSavedDashboard(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  edit: DashboardEdit;
}): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit } = options;
  const { card, dashboard, identity, editor } = confirmOptions;
  const result = await saveDashboardEdit({
    workspaceId: identity.workspaceId as Workspace.Id,
    dashboardId: dashboard.id,
    edit,
    isCurrent: () => {
      return confirmOptions.isCurrent?.() ?? true;
    },
    isEditing: () => {
      return _isEditingDashboard({ editor, dashboardId: dashboard.id });
    },
  });
  if (result.kind === "editor") {
    return _confirmIntoEditor({ confirmOptions, proposal, edit });
  }
  if (result.kind !== "saved" && result.kind !== "unchanged") {
    return _recordStatus({
      identity,
      cardId: card.cardId,
      status: { status: "failed", reason: FAILURE_REASONS[result.kind] },
    });
  }
  if (result.kind === "saved" && proposal.kind === "insert") {
    const payload = ChatAnalyticsPayloads.fromDashboardBlock({
      block: proposal.block,
      dashboardId: dashboard.id,
    });
    _logBlockAdded({ identity, payload });
  }
  const status = _confirmedStatus({
    dashboard,
    proposal,
    isUnsaved: false,
    fallback: result.fallback,
  });
  return _recordStatus({ identity, cardId: card.cardId, status });
}

async function _checkEditorPermission(
  dashboardId: string,
): Promise<"allowed" | "unavailable" | "network"> {
  if (typeof canEditDashboard !== "function") {
    return "allowed";
  }
  try {
    return (await canEditDashboard(dashboardId)) ? "allowed" : "unavailable";
  } catch {
    return "network";
  }
}

async function _confirmOpenEditorWithPermission(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  edit: DashboardEdit;
  expectedEpoch?: number;
}): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit, expectedEpoch } = options;
  const { card, dashboard, identity } = confirmOptions;
  const perm = await _checkEditorPermission(dashboard.id);
  const failure =
    confirmOptions.isCurrent && !confirmOptions.isCurrent()
      ? ("stale" as const)
      : perm !== "allowed"
        ? perm
        : undefined;
  if (failure) {
    return _recordStatus({
      identity,
      cardId: card.cardId,
      status: { status: "failed", reason: failure },
    });
  }
  return _confirmIntoEditor({ confirmOptions, proposal, edit, expectedEpoch });
}

/**
 * Confirms an agent dashboard edit card. Routes to the live editor if open
 * (or opened during read); otherwise saves to the dashboard with permission
 * and optimistic-concurrency checks.
 */
export async function confirmAgentDashboardCard(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus> {
  const { card, dashboard, identity, editor } = options;
  const proposal = _getProposal(card);
  const isCandidate = card.candidates.some((c) => {
    return c.id === dashboard.id;
  });
  if (!isCandidate) {
    return _recordStatus({
      identity,
      cardId: card.cardId,
      status: { status: "failed", reason: "unavailable" },
    });
  }
  const edit = _buildEdit({
    proposal,
    cardId: card.cardId,
    dashboardId: dashboard.id,
  });
  const initialRoute = editor.bridge?.getRoute();
  if (!_isEditingDashboard({ editor, dashboardId: dashboard.id })) {
    return _persistEditToSavedDashboard({
      confirmOptions: options,
      proposal,
      edit,
    });
  }
  return _confirmOpenEditorWithPermission({
    confirmOptions: options,
    proposal,
    edit,
    expectedEpoch: initialRoute?.epoch,
  });
}
