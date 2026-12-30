import { AgentDataPages } from "@/clients/dataPages/AgentDataPages/AgentDataPages";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { AgentDataPageCardStore } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { isLegacyAgentDataPage } from "@/components/ChatPanel/isLegacyAgentDataPage";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDataPageBlock } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/buildPendingDataPageBlock";
import { inspectDocumentForMapCard } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/inspectDocumentForMapCardHelpers";
import { makeMapBlockIdFromCardId } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/makeMapBlockIdFromCardId";
import { makePendingMapBlockFromMapId } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/makePendingMapBlockFromMapId";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentDataPageCardIdentity,
  AgentDataPageCardStatus,
} from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type {
  DataPageEditorAppState,
  DataPageEditorStateManager,
} from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

function _confirmedStatus({
  dataPage,
  isUnsaved,
}: {
  dataPage: AgentDataPageCandidate;
  isUnsaved: boolean;
}): AgentDataPageCardStatus {
  return {
    status: "confirmed",
    dataPageId: dataPage.id,
    dataPageName: dataPage.name,
    isUnsaved,
    isReported: false,
  };
}

type LiveEditorSnapshot = {
  activeDataPageId: string | undefined;
  editorData: DataPageEditorAppState["editorData"];
  hasUnsavedChanges?: boolean;
};

/** The open editor a confirmed card can queue its block into. */
type ConfirmAgentDataPageCardEditor = {
  activeDataPageId: string | undefined;
  editorData: DataPageEditorAppState["editorData"];
  hasUnsavedChanges?: boolean;
  getLiveEditorState?: () => LiveEditorSnapshot;
  dispatch: Pick<
    ReturnType<typeof DataPageEditorStateManager.useDispatch>,
    "queuePendingBlock"
  >;
};

/** What confirming a card needs: the card, its data page, and the editor. */
type ConfirmAgentDataPageCardOptions = {
  card: AgentDataPageBlockData;
  dataPage: AgentDataPageCandidate;
  identity: AgentDataPageCardIdentity;
  editor: ConfirmAgentDataPageCardEditor;
  isCurrent?: () => boolean;
};

/** Logs that a confirmed card's block reached its data page. */
function _logBlockAdded({
  identity,
  payload,
}: {
  identity: AgentDataPageCardIdentity;
  payload: AnalyticsEventPayloads["data_page.block_added_via_chat"];
}): void {
  void AnalyticsClient.logEvent({
    event: "data_page.block_added_via_chat",
    workspaceId: identity.workspaceId as Workspace.Id,
    app: "data_pages",
    payload,
  });
}

function _recordFailure(
  options: Readonly<{
    identity: AgentDataPageCardIdentity;
    cardId: string;
    reason: Extract<AgentDataPageCardStatus, { status: "failed" }>["reason"];
  }>,
): AgentDataPageCardStatus {
  const status: AgentDataPageCardStatus = {
    status: "failed",
    reason: options.reason,
  };
  AgentDataPageCardStore.setStatus(options.identity, options.cardId, status);
  return status;
}

/**
 * Records a confirmed card after queueing its block into the open editor.
 * Called by `confirmAgentDataPageCard` when that editor is showing the
 * card's data page.
 */
function _confirmIntoEditor(
  options: Readonly<ConfirmAgentDataPageCardOptions> & {
    liveEditor?: LiveEditorSnapshot;
    stableMapBlockId?: string;
  },
): AgentDataPageCardStatus {
  const { card, dataPage, identity, editor, liveEditor, stableMapBlockId } =
    options;
  const editorSnapshot = liveEditor ?? editor;
  const payload = ChatAnalyticsPayloads.fromDataPageBlock({
    block: card.block,
    dataPageId: dataPage.id,
    editorState: editorSnapshot,
  });
  const blockItem =
    card.block.kind === "Map" && stableMapBlockId
      ? makePendingMapBlockFromMapId({
          mapId: card.block.mapId,
          blockId: stableMapBlockId,
        })
      : buildPendingDataPageBlock(card.block);
  editor.dispatch.queuePendingBlock({
    pendingId: card.cardId,
    block: blockItem,
    dataPageId: dataPage.id,
  });
  _logBlockAdded({ identity, payload });
  const status = _confirmedStatus({ dataPage, isUnsaved: true });
  AgentDataPageCardStore.setStatus(identity, card.cardId, status);
  return status;
}

async function _checkDataPageEditability(
  options: Readonly<{ workspaceId: string; dataPageId: string }>,
): Promise<"editable" | "unavailable" | "network"> {
  try {
    return (await AgentDataPages.canEditWorkspaceDataPage(options))
      ? "editable"
      : "unavailable";
  } catch {
    return "network";
  }
}

async function _verifyOpenEditorMapAccess(
  options: Readonly<ConfirmAgentDataPageCardOptions>,
): Promise<AgentDataPageCardStatus | undefined> {
  const { card, dataPage, identity, isCurrent } = options;
  if (card.block.kind !== "Map") {
    return undefined;
  }
  const [mapResult, editability] = await Promise.all([
    readChatMap({
      workspaceId: identity.workspaceId,
      mapId: card.block.mapId,
    }),
    _checkDataPageEditability({
      workspaceId: identity.workspaceId,
      dataPageId: dataPage.id,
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
  options: Readonly<ConfirmAgentDataPageCardOptions>,
): Promise<AgentDataPageCardStatus> {
  const { card, dataPage, identity, editor } = options;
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
  if (liveEditor.activeDataPageId !== dataPage.id) {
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
      dataPage,
      isUnsaved: Boolean(liveEditor.hasUnsavedChanges),
    });
    AgentDataPageCardStore.setStatus(identity, card.cardId, status);
    return status;
  }
  return _confirmIntoEditor({ ...options, liveEditor, stableMapBlockId });
}

async function _confirmLegacyPage(
  options: Readonly<ConfirmAgentDataPageCardOptions>,
): Promise<AgentDataPageCardStatus> {
  const { card, dataPage, identity, isCurrent } = options;
  const result = await AgentDataPages.appendBlockToDataPage({
    workspaceId: identity.workspaceId as Workspace.Id,
    dataPageId: dataPage.id,
    block: card.block,
    ...(card.block.kind === "Map" ? { cardId: card.cardId } : {}),
    ...(isCurrent ? { isCurrent } : {}),
  });
  if (result.kind === "saved") {
    _logBlockAdded({
      identity,
      payload: ChatAnalyticsPayloads.fromDataPageBlock({
        block: card.block,
        dataPageId: dataPage.id,
      }),
    });
  }
  const status: AgentDataPageCardStatus =
    result.kind === "saved"
      ? _confirmedStatus({ dataPage, isUnsaved: false })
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
  AgentDataPageCardStore.setStatus(identity, card.cardId, status);
  return status;
}

/**
 * Confirms a data page card and returns the card status the chat thread
 * shows next. Called by `AgentDataPagePendingActions`.
 */
export async function confirmAgentDataPageCard(
  options: Readonly<ConfirmAgentDataPageCardOptions>,
): Promise<AgentDataPageCardStatus> {
  const { card, dataPage, identity, editor, isCurrent } = options;
  if (isCurrent && !isCurrent()) {
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  if (editor.activeDataPageId === dataPage.id) {
    return _confirmMapIntoOpenEditor(options);
  }
  // A saved card can outlive the page format it was offered for.
  const legacy = await isLegacyAgentDataPage({
    workspaceId: identity.workspaceId,
    dataPageId: dataPage.id,
  }).catch(() => {
    return undefined;
  });
  if (isCurrent && !isCurrent()) {
    return _recordFailure({ identity, cardId: card.cardId, reason: "stale" });
  }
  if (!legacy) {
    return _recordFailure({
      identity,
      cardId: card.cardId,
      reason: legacy === undefined ? "network" : "unavailable",
    });
  }
  return _confirmLegacyPage(options);
}
