import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { inspectDocumentForMapCard } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers";
import { makeMapBlockIdFromCardId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makeMapBlockIdFromCardId";
import { makePendingMapBlockFromMapId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makePendingMapBlockFromMapId";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentDashboardCardIdentity,
  AgentDashboardCardStatus,
} from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

function _confirmedStatus({
  dashboard,
  isUnsaved,
}: {
  dashboard: AgentDashboardCandidate;
  isUnsaved: boolean;
}): AgentDashboardCardStatus {
  return {
    status: "confirmed",
    dashboardId: dashboard.id,
    dashboardName: dashboard.name,
    isUnsaved,
    isReported: false,
  };
}

type LiveEditorSnapshot = {
  activeDashboardId: string | undefined;
  editorData: DashboardEditorAppState["editorData"];
  hasUnsavedChanges?: boolean;
};

/** The open editor a confirmed card can queue its block into. */
type ConfirmAgentDashboardCardEditor = {
  activeDashboardId: string | undefined;
  editorData: DashboardEditorAppState["editorData"];
  hasUnsavedChanges?: boolean;
  getLiveEditorState?: () => LiveEditorSnapshot;
  dispatch: Pick<
    ReturnType<typeof DashboardEditorStateManager.useDispatch>,
    "queuePendingBlock"
  >;
};

/** What confirming a card needs: the card, its dashboard, and the editor. */
type ConfirmAgentDashboardCardOptions = {
  card: AgentDashboardBlockData;
  dashboard: AgentDashboardCandidate;
  identity: AgentDashboardCardIdentity;
  editor: ConfirmAgentDashboardCardEditor;
  isCurrent?: () => boolean;
};

/** Logs that a confirmed card's block reached its dashboard. */
function _logBlockAdded({
  identity,
  payload,
}: {
  identity: AgentDashboardCardIdentity;
  payload: AnalyticsEventPayloads["dashboard.block_added_via_chat"];
}): void {
  void AnalyticsClient.logEvent({
    event: "dashboard.block_added_via_chat",
    workspaceId: identity.workspaceId as Workspace.Id,
    app: "dashboards",
    payload,
  });
}

function _recordFailure(
  options: Readonly<{
    identity: AgentDashboardCardIdentity;
    cardId: string;
    reason: Extract<AgentDashboardCardStatus, { status: "failed" }>["reason"];
  }>,
): AgentDashboardCardStatus {
  const status: AgentDashboardCardStatus = {
    status: "failed",
    reason: options.reason,
  };
  AgentDashboardCardStore.setStatus(options.identity, options.cardId, status);
  return status;
}

/**
 * Records a confirmed card after queueing its block into the open editor.
 * Called by `confirmAgentDashboardCard` when that editor is showing the
 * card's dashboard.
 */
function _confirmIntoEditor(
  options: Readonly<ConfirmAgentDashboardCardOptions> & {
    liveEditor?: LiveEditorSnapshot;
    stableMapBlockId?: string;
  },
): AgentDashboardCardStatus {
  const { card, dashboard, identity, editor, liveEditor, stableMapBlockId } =
    options;
  const editorSnapshot = liveEditor ?? editor;
  const payload = ChatAnalyticsPayloads.fromDashboardBlock({
    block: card.block,
    dashboardId: dashboard.id,
    editorState: editorSnapshot,
  });
  const blockItem =
    card.block.kind === "Map" && stableMapBlockId
      ? makePendingMapBlockFromMapId({
          mapId: card.block.mapId,
          blockId: stableMapBlockId,
        })
      : buildPendingDashboardBlock(card.block);
  editor.dispatch.queuePendingBlock({
    pendingId: card.cardId,
    block: blockItem,
    dashboardId: dashboard.id,
  });
  _logBlockAdded({ identity, payload });
  const status = _confirmedStatus({ dashboard, isUnsaved: true });
  AgentDashboardCardStore.setStatus(identity, card.cardId, status);
  return status;
}

async function _checkDashboardEditability(
  options: Readonly<{ workspaceId: string; dashboardId: string }>,
): Promise<"editable" | "unavailable" | "network"> {
  try {
    return (await AgentDashboards.canEditWorkspaceDashboard(options))
      ? "editable"
      : "unavailable";
  } catch {
    return "network";
  }
}

async function _verifyOpenEditorMapAccess(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus | undefined> {
  const { card, dashboard, identity, isCurrent } = options;
  if (card.block.kind !== "Map") {
    return undefined;
  }
  const [mapResult, editability] = await Promise.all([
    readChatMap({
      workspaceId: identity.workspaceId,
      mapId: card.block.mapId,
    }),
    _checkDashboardEditability({
      workspaceId: identity.workspaceId,
      dashboardId: dashboard.id,
    }),
  ]);
  if (isCurrent && !isCurrent()) {
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  if (mapResult.kind === "network_error") {
    return _recordFailure({ identity, cardId: card.cardId, reason: "network" });
  }
  if (mapResult.kind !== "ready") {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: "map_unavailable",
    });
  }
  if (editability !== "editable") {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: editability,
    });
  }
  return undefined;
}

async function _confirmMapIntoOpenEditor(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus> {
  const { card, dashboard, identity, editor } = options;
  if (card.block.kind !== "Map") {
    return _confirmIntoEditor(options);
  }
  const stableMapBlockId = makeMapBlockIdFromCardId(card.cardId);
  if (!stableMapBlockId) {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: "unavailable",
    });
  }
  const accessFailure = await _verifyOpenEditorMapAccess(options);
  if (accessFailure) {
    return accessFailure;
  }
  const liveEditor = editor.getLiveEditorState?.() ?? editor;
  if (liveEditor.activeDashboardId !== dashboard.id) {
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  const match = inspectDocumentForMapCard({
    document: liveEditor.editorData,
    blockId: stableMapBlockId,
    mapId: card.block.mapId,
  });
  if (match === "collision") {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: "unavailable",
    });
  }
  if (match === "already_saved") {
    const status = _confirmedStatus({
      dashboard,
      isUnsaved: Boolean(liveEditor.hasUnsavedChanges),
    });
    AgentDashboardCardStore.setStatus(identity, card.cardId, status);
    return status;
  }
  return _confirmIntoEditor({ ...options, liveEditor, stableMapBlockId });
}

/**
 * Confirms a dashboard card and returns the card status the chat thread
 * shows next. Called by `AgentDashboardPendingActions`.
 */
export async function confirmAgentDashboardCard(
  options: Readonly<ConfirmAgentDashboardCardOptions>,
): Promise<AgentDashboardCardStatus> {
  const { card, dashboard, identity, editor, isCurrent } = options;
  if (isCurrent && !isCurrent()) {
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  if (editor.activeDashboardId === dashboard.id) {
    return _confirmMapIntoOpenEditor(options);
  }
  const result = await AgentDashboards.appendBlockToDashboard({
    workspaceId: identity.workspaceId as Workspace.Id,
    dashboardId: dashboard.id,
    block: card.block,
    ...(card.block.kind === "Map" ? { cardId: card.cardId } : {}),
    ...(isCurrent ? { isCurrent } : {}),
  });
  if (result.kind === "saved") {
    _logBlockAdded({
      identity,
      payload: ChatAnalyticsPayloads.fromDashboardBlock({
        block: card.block,
        dashboardId: dashboard.id,
      }),
    });
  }
  const status: AgentDashboardCardStatus =
    result.kind === "saved"
      ? _confirmedStatus({ dashboard, isUnsaved: false })
      : {
          status: "failed",
          reason: (
            {
              stale: "stale",
              failed: "network",
              unavailable: "unavailable",
              map_unavailable: "map_unavailable",
            } as const
          )[result.kind],
        };
  AgentDashboardCardStore.setStatus(identity, card.cardId, status);
  return status;
}
