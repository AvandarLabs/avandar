import { propEq } from "@avandar/utils";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import {
  getEditorAccessFailure,
  getProposedMapId,
  type CardFailureReason,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/cardAccessHelpers";
import {
  getLiveCardEditor,
  isCardEditorDirty,
  isCardEditorOn,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/cardEditorHelpers";
import {
  deliverConfirmedDashboardEdit,
  type ConfirmCardEditorHandle,
  type EditorDeliveryResult,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/deliverConfirmedDashboardEdit";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { inspectDocumentForMapCard } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers";
import { makeMapBlockIdFromCardId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makeMapBlockIdFromCardId";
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
  map_unavailable: "map_unavailable",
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
 * idempotent and never duplicates the block. A map uses the id every map card
 * uses. Undefined when the card id cannot make one.
 */
function _buildEdit(options: {
  proposal: AgentDashboardEditProposal;
  cardId: string;
  dashboardId: string;
}): DashboardEdit | undefined {
  const { proposal, cardId, dashboardId } = options;
  if (proposal.kind === "rename") {
    return { kind: "rename", title: proposal.title };
  }
  const stableId =
    proposal.block.kind === "Map"
      ? makeMapBlockIdFromCardId(cardId)
      : `${proposal.block.kind}-${cardId}-${dashboardId}`;
  return stableId === undefined
    ? undefined
    : {
        kind: "insert",
        item: buildPendingDashboardBlock({
          block: proposal.block,
          id: stableId,
        }),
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

function _recordFailure(options: {
  identity: AgentDashboardCardIdentity;
  cardId: string;
  reason: CardFailureReason;
}): AgentDashboardCardStatus {
  const { identity, cardId, reason } = options;
  const status = { status: "failed", reason } as const;
  return _recordStatus({ identity, cardId, status });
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

function _logSavedInsert(
  options: Readonly<{
    identity: AgentDashboardCardIdentity;
    dashboardId: string;
    proposal: AgentDashboardEditProposal;
  }>,
): void {
  const { identity, dashboardId, proposal } = options;
  if (proposal.kind === "insert") {
    _logBlockAdded({
      identity,
      payload: ChatAnalyticsPayloads.fromDashboardBlock({
        block: proposal.block,
        dashboardId,
      }),
    });
  }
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
    editorState: getLiveCardEditor(editor),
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
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  _logConfirmedInsert({ confirmOptions, proposal, delivery });
  const isUnchanged = delivery.outcome === "unchanged";
  return _recordStatus({
    identity,
    cardId: card.cardId,
    status: _confirmedStatus({
      dashboard,
      proposal,
      isUnsaved: isUnchanged ? isCardEditorDirty(confirmOptions.editor) : true,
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
  const result = await AgentDashboards.saveDashboardEdit({
    workspaceId: identity.workspaceId as Workspace.Id,
    dashboardId: dashboard.id,
    edit,
    isCurrent: () => {
      return confirmOptions.isCurrent?.() ?? true;
    },
    isEditing: () => {
      return isCardEditorOn({ editor, dashboardId: dashboard.id });
    },
  });
  if (result.kind === "editor") {
    return getProposedMapId(proposal) === undefined
      ? _confirmIntoEditor({ confirmOptions, proposal, edit })
      : _confirmOpenEditorWithPermission({
          confirmOptions,
          proposal,
          edit,
          expectedEpoch: editor.bridge?.getRoute().epoch,
        });
  }
  if (result.kind !== "saved" && result.kind !== "unchanged") {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: FAILURE_REASONS[result.kind],
    });
  }
  if (result.kind === "saved") {
    _logSavedInsert({ identity, dashboardId: dashboard.id, proposal });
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

/**
 * Settles a map card without editing when the open editor already uses the
 * card's block id: confirmed when it holds this map, unavailable when another
 * block took the id. Undefined when the map can be placed.
 */
function _settleMapAlreadyInEditor(
  options: ConfirmTargetOptions,
): AgentDashboardCardStatus | undefined {
  const { confirmOptions, proposal, edit } = options;
  const { card, dashboard, identity, editor } = confirmOptions;
  const mapId = getProposedMapId(proposal);
  const live = getLiveCardEditor(editor);
  if (
    mapId === undefined ||
    edit.kind !== "insert" ||
    live.activeDashboardId !== dashboard.id
  ) {
    return undefined;
  }
  const match = inspectDocumentForMapCard({
    document: live.editorData,
    blockId: edit.item.props.id,
    mapId,
  });
  if (match === "absent") {
    return undefined;
  }
  const { cardId } = card;
  if (match === "collision") {
    return _recordFailure({ identity, cardId, reason: "unavailable" });
  }
  const status = _confirmedStatus({
    dashboard,
    proposal,
    isUnsaved: isCardEditorDirty(editor),
    unchanged: true,
  });
  return _recordStatus({ identity, cardId, status });
}

async function _confirmOpenEditorWithPermission(
  options: ConfirmTargetOptions,
): Promise<AgentDashboardCardStatus> {
  const { confirmOptions, proposal } = options;
  const { card, dashboard, identity, isCurrent, editor } = confirmOptions;
  const mapId = getProposedMapId(proposal);
  const accessFailure = await getEditorAccessFailure({
    workspaceId: identity.workspaceId,
    dashboardId: dashboard.id,
    mapId,
  });
  const hasMovedOn =
    (isCurrent && !isCurrent()) ||
    !isCardEditorOn({ editor, dashboardId: dashboard.id });
  const failure = hasMovedOn ? "stale" : accessFailure;
  return failure
    ? _recordFailure({ identity, cardId: card.cardId, reason: failure })
    : (_settleMapAlreadyInEditor(options) ?? _confirmIntoEditor(options));
}

/**
 * Confirms an agent dashboard edit card. Routes to the live editor if open
 * (or opened during read); otherwise saves to the dashboard with permission
 * and optimistic-concurrency checks.
 */
export async function confirmAgentDashboardCard(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus> {
  const { card, dashboard, identity, editor, isCurrent } = options;
  const { cardId } = card;
  if (isCurrent && !isCurrent()) {
    return _recordFailure({ identity, cardId, reason: "stale" });
  }
  const proposal = _getProposal(card);
  const isCandidate = card.candidates.some(propEq("id", dashboard.id));
  const edit = isCandidate
    ? _buildEdit({ proposal, cardId, dashboardId: dashboard.id })
    : undefined;
  if (!edit) {
    return _recordFailure({ identity, cardId, reason: "unavailable" });
  }
  const initialRoute = editor.bridge?.getRoute();
  if (!isCardEditorOn({ editor, dashboardId: dashboard.id })) {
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
