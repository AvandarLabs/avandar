import { propEq } from "@avandar/utils";
import {
  canEditDashboard,
  saveDashboardEdit,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import {
  deliverConfirmedDashboardEdit,
  type ConfirmCardEditorHandle,
  type EditorDeliveryResult,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/deliverConfirmedDashboardEdit";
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
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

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
  editor: ConfirmCardEditorHandle;
};

function _getProposal(
  card: AgentDashboardBlockData,
): AgentDashboardEditProposal {
  return card.proposal
    ? card.proposal
    : {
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
  const stableId = `${proposal.block.kind}-${cardId}-${dashboardId}`;
  return {
    kind: "insert",
    item: buildPendingDashboardBlock({ block: proposal.block, id: stableId }),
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

type ConfirmedStatusOptions = {
  dashboard: AgentDashboardCandidate;
  proposal: AgentDashboardEditProposal;
  isUnsaved: boolean;
  fallback?: boolean;
  unchanged?: boolean;
};

function _confirmedStatus(
  options: ConfirmedStatusOptions,
): AgentDashboardCardStatus {
  const { dashboard, proposal, isUnsaved, fallback, unchanged } = options;
  return {
    status: "confirmed",
    dashboardId: dashboard.id,
    dashboardName: proposal.kind === "rename" ? proposal.title : dashboard.name,
    isUnsaved,
    isReported: false,
    ...(proposal.kind === "rename" ? { operation: "rename" as const } : {}),
    ...(fallback ? { fallback: true } : {}),
    ...(unchanged ? { unchanged: true } : {}),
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

function _logConfirmedInsert(options: {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  delivery: EditorDeliveryResult;
}): void {
  const { proposal, delivery } = options;
  if (
    proposal.kind !== "insert" ||
    delivery.shouldLogAnalytics === false ||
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

type ConfirmTargetOptions = {
  confirmOptions: Readonly<ConfirmAgentDashboardCardOptions>;
  proposal: AgentDashboardEditProposal;
  edit: DashboardEdit;
  expectedEpoch?: number;
};

async function _confirmIntoEditor(
  options: ConfirmTargetOptions,
): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit, expectedEpoch } = options;
  const { card, dashboard, identity } = confirmOptions;
  const delivery = await deliverConfirmedDashboardEdit({
    card,
    dashboard,
    editor: confirmOptions.editor,
    isCurrent: confirmOptions.isCurrent,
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
  const isUnchanged = delivery.outcome === "unchanged";
  const isDirty = Boolean(
    confirmOptions.editor.bridge?.isDirty?.() ?? confirmOptions.editor.isDirty,
  );
  return _recordStatus({
    identity,
    cardId: card.cardId,
    status: _confirmedStatus({
      dashboard,
      proposal,
      isUnsaved: isUnchanged ? isDirty : true,
      fallback: delivery.outcome === "fallback",
      unchanged: isUnchanged,
    }),
  });
}

async function _persistEditToSavedDashboard(
  options: ConfirmTargetOptions,
): Promise<AgentDashboardCardStatus> {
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
    unchanged: result.kind === "unchanged",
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

async function _confirmOpenEditorWithPermission(
  options: ConfirmTargetOptions,
): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal, edit, expectedEpoch } = options;
  const { card, dashboard, identity } = confirmOptions;
  const editorPermission = await _checkEditorPermission(dashboard.id);
  const failure =
    confirmOptions.isCurrent && !confirmOptions.isCurrent()
      ? ("stale" as const)
      : editorPermission !== "allowed"
        ? editorPermission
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
  const isCandidate = card.candidates.some(propEq("id", dashboard.id));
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
