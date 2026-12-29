import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { dashboardBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlockToExplorerResponse/dashboardBlockToExplorerResponse";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { MutableRefObject } from "react";

type MapTurnContext = {
  response: ChatResponse.T;
  currentPageContext: ChatPageContext.T;
  pageContextRef?: MutableRefObject<ChatPageContext.T>;
  workspaceId: Workspace.Id;
  isGenerationStale: () => boolean;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  chatPanelDispatch: Pick<
    ReturnType<typeof ChatPanelStateManager.useDispatch>,
    "setPendingClarification"
  >;
  queueBlock: (block: NonNullable<ChatResponse.T["dashboardBlock"]>) => void;
};

/** Ends the turn with one sentence and clears any open question card. */
function _finishWithText(
  options: Readonly<{ turn: MapTurnContext; text: string }>,
): ChatModelRunResult {
  options.turn.chatPanelDispatch.setPendingClarification(undefined);
  return { content: [{ type: "text", text: options.text }] };
}

function _isLiveDashboardTargetCurrent(turn: MapTurnContext): boolean {
  const targetDashboardId = turn.currentPageContext.dashboardId;
  if (!shouldQueueDashboardBlock(targetDashboardId)) {
    return false;
  }
  const activeDashboardId =
    turn.dashboardEditorStateRef.current.activeDashboardId;
  if (activeDashboardId !== undefined) {
    return activeDashboardId === targetDashboardId;
  }
  const livePage = turn.pageContextRef?.current ?? turn.currentPageContext;
  return (
    livePage.app === "dashboards" && livePage.dashboardId === targetDashboardId
  );
}

async function _checkMapTargetDashboardEditability(
  options: Readonly<{ workspaceId: string; dashboardId: string }>,
): Promise<"editable" | "denied" | "network_error"> {
  try {
    return (await AgentDashboards.canEditWorkspaceDashboard(options))
      ? "editable"
      : "denied";
  } catch {
    return "network_error";
  }
}

function _makeChatResultFromVerifiedMapOutcome(options: {
  turn: MapTurnContext;
  block: Extract<
    NonNullable<ChatResponse.T["dashboardBlock"]>,
    { kind: "Map" }
  >;
  mapResult: Awaited<ReturnType<typeof readChatMap>>;
  editability: "editable" | "denied" | "network_error";
}): ChatModelRunResult {
  const { turn, block, mapResult, editability } = options;
  const copy = turn.copyRef.current;
  if (!_isLiveDashboardTargetCurrent(turn) || editability === "denied") {
    return _finishWithText({ turn, text: copy.dashboardOnlyBlock });
  }
  if (mapResult.kind === "network_error" || editability === "network_error") {
    return _finishWithText({ turn, text: copy.mapAccessUnverified });
  }
  if (mapResult.kind !== "ready") {
    return _finishWithText({ turn, text: copy.mapUnavailable });
  }
  turn.queueBlock(block);
  return _finishWithText({ turn, text: copy.mapAdded });
}

async function _applyMapBlock(options: {
  turn: MapTurnContext;
  block: Extract<
    NonNullable<ChatResponse.T["dashboardBlock"]>,
    { kind: "Map" }
  >;
}): Promise<ChatModelRunResult> {
  const { turn, block } = options;
  if (!_isLiveDashboardTargetCurrent(turn)) {
    return _finishWithText({
      turn,
      text: turn.copyRef.current.dashboardOnlyBlock,
    });
  }
  const targetDashboardId = turn.currentPageContext.dashboardId!;
  const [mapResult, editability] = await Promise.all([
    readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
    _checkMapTargetDashboardEditability({
      workspaceId: turn.workspaceId,
      dashboardId: targetDashboardId,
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
 * Handles Map dashboard blocks, unavailable-map markers, and Explorer
 * dashboard-only rejections for hosted chat turns. Called by
 * `applyChatModelTurnResponse`.
 */
export async function applyHostedMapOrBlockedResponse(
  options: Readonly<{
    turn: MapTurnContext;
    explorerResponse:
      | ReturnType<typeof dashboardBlockToExplorerResponse>
      | undefined;
  }>,
): Promise<ChatModelRunResult | undefined> {
  const { turn, explorerResponse } = options;
  if (turn.isGenerationStale()) {
    return { content: [] };
  }
  if (explorerResponse?.kind === "dashboard_only") {
    return _finishWithText({
      turn,
      text: turn.copyRef.current.dashboardOnlyBlock,
    });
  }
  if (turn.response.mapUnavailable) {
    return _finishWithText({ turn, text: turn.copyRef.current.mapUnavailable });
  }
  const mapBlock = turn.response.dashboardBlock;
  if (mapBlock?.kind === "Map") {
    return _applyMapBlock({ turn, block: mapBlock });
  }
  return undefined;
}
