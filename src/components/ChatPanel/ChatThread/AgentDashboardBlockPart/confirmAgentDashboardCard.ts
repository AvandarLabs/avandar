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

function _buildEdit(proposal: AgentDashboardEditProposal): DashboardEdit {
  if (proposal.kind === "rename") {
    return { kind: "rename", title: proposal.title };
  }
  return {
    kind: "insert",
    item: buildPendingDashboardBlock(proposal.block),
    placement: proposal.placement,
  };
}

function _recordStatus(options: {
  identity: AgentDashboardCardIdentity;
  cardId: string;
  status: AgentDashboardCardStatus;
}): AgentDashboardCardStatus {
  AgentDashboardCardStore.setStatus(
    options.identity,
    options.cardId,
    options.status,
  );
  return options.status;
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
    dashboardName:
      proposal.kind === "rename" ? proposal.title : dashboard.name,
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
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: options.identity.workspaceId as Workspace.Id,
    app: "dashboards",
    payload: options.payload,
  });
}

function _isEditingDashboard(options: {
  editor: ConfirmAgentDashboardCardOptions["editor"];
  dashboardId: string;
}): boolean {
  const routeId = options.editor.bridge?.getRoute().dashboardId;
  return (
    options.editor.activeDashboardId === options.dashboardId ||
    routeId === options.dashboardId
  );
}

async function _deliverToEditor(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  edit: DashboardEdit;
}): Promise<"applied" | "fallback" | "stale"> {
  const { card, dashboard, editor } = options.confirmOptions;
  const { edit } = options;
  if (editor.bridge && editor.bridge.getRoute().dashboardId === dashboard.id) {
    const outcome = await editor.bridge.submit({
      dashboardId: dashboard.id,
      epoch: editor.bridge.getRoute().epoch,
      pendingId: card.cardId,
      edit,
      isCurrent: () => {
        return true;
      },
    });
    return outcome === "stale"
      ? "stale"
      : outcome === "fallback"
        ? "fallback"
        : "applied";
  }
  const isBottomInsert =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (isBottomInsert) {
    editor.dispatch.queuePendingBlock({
      pendingId: card.cardId,
      block: edit.item,
      dashboardId: dashboard.id,
    });
  } else {
    editor.dispatch.queuePendingEdit?.({
      pendingId: card.cardId,
      edit,
      dashboardId: dashboard.id,
    });
  }
  return "applied";
}

async function _confirmIntoEditor(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  edit: DashboardEdit;
}): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit } = options;
  const { card, dashboard, identity, editor } = confirmOptions;
  const payload =
    proposal.kind === "insert"
      ? ChatAnalyticsPayloads.fromDashboardBlock({
          block: proposal.block,
          dashboardId: dashboard.id,
          editorState: editor,
        })
      : undefined;
  const delivery = await _deliverToEditor({ confirmOptions, edit });
  if (delivery === "stale") {
    return _recordStatus({
      identity,
      cardId: card.cardId,
      status: { status: "failed", reason: "stale" },
    });
  }
  if (payload) {
    _logBlockAdded({ identity, payload });
  }
  return _recordStatus({
    identity,
    cardId: card.cardId,
    status: _confirmedStatus({
      dashboard,
      proposal,
      isUnsaved: true,
      fallback: delivery === "fallback",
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
      return true;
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

/**
 * Confirms an agent dashboard edit card. Routes to the live editor if open
 * (or opened during read); otherwise saves to the dashboard with permission
 * and optimistic-concurrency checks.
 */
export async function confirmAgentDashboardCard(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus> {
  const proposal = _getProposal(options.card);
  const isCandidate = options.card.candidates.some((candidate) => {
    return candidate.id === options.dashboard.id;
  });
  if (!isCandidate) {
    return _recordStatus({
      identity: options.identity,
      cardId: options.card.cardId,
      status: { status: "failed", reason: "unavailable" },
    });
  }
  const edit = _buildEdit(proposal);
  const editing = _isEditingDashboard({
    editor: options.editor,
    dashboardId: options.dashboard.id,
  });
  if (!editing) {
    return _persistEditToSavedDashboard({
      confirmOptions: options,
      proposal,
      edit,
    });
  }
  if (
    typeof canEditDashboard === "function" &&
    !(await canEditDashboard(options.dashboard.id))
  ) {
    return _recordStatus({
      identity: options.identity,
      cardId: options.card.cardId,
      status: { status: "failed", reason: "unavailable" },
    });
  }
  return _confirmIntoEditor({ confirmOptions: options, proposal, edit });
}
