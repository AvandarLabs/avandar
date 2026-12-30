import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { AgentDataPages } from "@/clients/dataPages/AgentDataPages/AgentDataPages";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { shouldQueueDataPageBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDataPageBlock/shouldQueueDataPageBlock";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { dataPageBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlockToExplorerResponse/dataPageBlockToExplorerResponse";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { MutableRefObject } from "react";

type MapTurnContext = {
  response: ChatResponse.T;
  currentPageContext: ChatPageContext.T;
  pageContextRef?: MutableRefObject<ChatPageContext.T>;
  workspaceId: Workspace.Id;
  isGenerationStale: () => boolean;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  dataPageEditorStateRef: MutableRefObject<DataPageEditorAppState>;
  chatPanelDispatch: Pick<
    ReturnType<typeof ChatPanelStateManager.useDispatch>,
    "setPendingClarification"
  >;
  queueBlock: (block: NonNullable<ChatResponse.T["dataPageBlock"]>) => void;
};

function _mapUnavailableResult(): ChatModelRunResult {
  return {
    content: [
      {
        type: "text",
        text: i18n._(msg`That map is no longer available in this workspace.`),
      },
    ],
  };
}

function _mapNetworkErrorResult(): ChatModelRunResult {
  return {
    content: [
      {
        type: "text",
        text: i18n._(
          msg`Could not verify access to this map right now. Check your connection and try again.`,
        ),
      },
    ],
  };
}

function _dataPageOnlyResult(turn: MapTurnContext): ChatModelRunResult {
  turn.chatPanelDispatch.setPendingClarification(undefined);
  return {
    content: [{ type: "text", text: turn.copyRef.current.dataPageOnlyBlock }],
  };
}

function _isLiveDataPageTargetCurrent(turn: MapTurnContext): boolean {
  const targetDataPageId = turn.currentPageContext.dataPageId;
  if (!shouldQueueDataPageBlock(targetDataPageId)) {
    return false;
  }
  const activeDataPageId =
    turn.dataPageEditorStateRef.current.activeDataPageId;
  if (activeDataPageId !== undefined) {
    return activeDataPageId === targetDataPageId;
  }
  const livePage = turn.pageContextRef?.current ?? turn.currentPageContext;
  return (
    livePage.app === "data_pages" && livePage.dataPageId === targetDataPageId
  );
}

async function _checkMapTargetDataPageEditability(
  options: Readonly<{ workspaceId: string; dataPageId: string }>,
): Promise<"editable" | "denied" | "network_error"> {
  try {
    return (await AgentDataPages.canEditWorkspaceDataPage(options))
      ? "editable"
      : "denied";
  } catch {
    return "network_error";
  }
}

function _makeChatResultFromVerifiedMapOutcome(options: {
  turn: MapTurnContext;
  block: Extract<
    NonNullable<ChatResponse.T["dataPageBlock"]>,
    { kind: "Map" }
  >;
  mapResult: Awaited<ReturnType<typeof readChatMap>>;
  editability: "editable" | "denied" | "network_error";
}): ChatModelRunResult {
  const { turn, block, mapResult, editability } = options;
  if (!_isLiveDataPageTargetCurrent(turn) || editability === "denied") {
    return _dataPageOnlyResult(turn);
  }
  if (mapResult.kind === "network_error" || editability === "network_error") {
    turn.chatPanelDispatch.setPendingClarification(undefined);
    return _mapNetworkErrorResult();
  }
  if (mapResult.kind !== "ready") {
    turn.chatPanelDispatch.setPendingClarification(undefined);
    return _mapUnavailableResult();
  }
  turn.queueBlock(block);
  turn.chatPanelDispatch.setPendingClarification(undefined);
  return {
    content: [
      {
        type: "text",
        text: i18n._(
          msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`,
        ),
      },
    ],
  };
}

async function _applyMapBlock(options: {
  turn: MapTurnContext;
  block: Extract<
    NonNullable<ChatResponse.T["dataPageBlock"]>,
    { kind: "Map" }
  >;
}): Promise<ChatModelRunResult> {
  const { turn, block } = options;
  if (!_isLiveDataPageTargetCurrent(turn)) {
    return _dataPageOnlyResult(turn);
  }
  const targetDataPageId = turn.currentPageContext.dataPageId!;
  const [mapResult, editability] = await Promise.all([
    readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
    _checkMapTargetDataPageEditability({
      workspaceId: turn.workspaceId,
      dataPageId: targetDataPageId,
    }),
  ]);
  if (turn.isGenerationStale()) {
    return { content: [] };
  }
  return _makeChatResultFromVerifiedMapOutcome({
    turn,
    block,
    mapResult,
    editability,
  });
}

/**
 * Handles Map data page blocks, unavailable-map markers, and Explorer
 * data-page-only rejections for hosted chat turns. Called by
 * `applyChatModelTurnResponse`.
 */
export async function applyHostedMapOrBlockedResponse(
  options: Readonly<{
    turn: MapTurnContext;
    explorerResponse:
      | ReturnType<typeof dataPageBlockToExplorerResponse>
      | undefined;
  }>,
): Promise<ChatModelRunResult | undefined> {
  const { turn, explorerResponse } = options;
  if (turn.isGenerationStale()) {
    return { content: [] };
  }
  if (explorerResponse?.kind === "data_page_only") {
    return _dataPageOnlyResult(turn);
  }
  if (turn.response.mapUnavailable) {
    turn.chatPanelDispatch.setPendingClarification(undefined);
    return _mapUnavailableResult();
  }
  const mapBlock = turn.response.dataPageBlock;
  if (mapBlock?.kind === "Map") {
    return _applyMapBlock({ turn, block: mapBlock });
  }
  return undefined;
}
