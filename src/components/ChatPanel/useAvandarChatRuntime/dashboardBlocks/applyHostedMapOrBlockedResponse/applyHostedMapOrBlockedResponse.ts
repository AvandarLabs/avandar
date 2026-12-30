import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { HostedDashboardEditResult } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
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
  /** Puts the response's map into the dashboard editor, unsaved. */
  placeBlock: () => Promise<HostedDashboardEditResult>;
  /** Receives what a retry of this turn tells the model about it. */
  onTurnApplied?: (retrySource: RetryContextSource) => void;
};

/** Ends the turn with one line of text and no open question card. */
function _makeTextResult(options: {
  turn: MapTurnContext;
  text: string;
  retrySource?: RetryContextSource;
}): ChatModelRunResult {
  const { turn, text, retrySource = { assistantText: text } } = options;
  turn.chatPanelDispatch.setPendingClarification(undefined);
  turn.onTurnApplied?.(retrySource);
  return { content: [{ type: "text", text }] };
}

function _mapUnavailableResult(turn: MapTurnContext): ChatModelRunResult {
  return _makeTextResult({
    turn,
    text: i18n._(msg`That map is no longer available in this workspace.`),
  });
}

function _mapNetworkErrorResult(turn: MapTurnContext): ChatModelRunResult {
  return _makeTextResult({
    turn,
    text: i18n._(
      msg`Could not verify access to this map right now. Check your connection and try again.`,
    ),
  });
}

function _dashboardOnlyResult(turn: MapTurnContext): ChatModelRunResult {
  return _makeTextResult({
    turn,
    text: turn.copyRef.current.dashboardOnlyBlock,
  });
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

async function _placeVerifiedMap(options: {
  turn: MapTurnContext;
  mapResult: Awaited<ReturnType<typeof readChatMap>>;
  editability: "editable" | "denied" | "network_error";
}): Promise<ChatModelRunResult> {
  const { turn, mapResult, editability } = options;
  if (!_isLiveDashboardTargetCurrent(turn) || editability === "denied") {
    return _dashboardOnlyResult(turn);
  }
  if (mapResult.kind === "network_error" || editability === "network_error") {
    return _mapNetworkErrorResult(turn);
  }
  if (mapResult.kind !== "ready") {
    return _mapUnavailableResult(turn);
  }
  const placed = await turn.placeBlock();
  return placed.stale || turn.isGenerationStale()
    ? { content: [] }
    : _makeTextResult({
        turn,
        text: placed.overrideText ?? "",
        retrySource: placed.retrySource,
      });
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
    return _dashboardOnlyResult(turn);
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
  return _placeVerifiedMap({ turn, mapResult, editability });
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
    return _dashboardOnlyResult(turn);
  }
  if (turn.response.mapUnavailable) {
    return _mapUnavailableResult(turn);
  }
  const mapBlock = turn.response.dashboardBlock;
  if (mapBlock?.kind === "Map") {
    return _applyMapBlock({ turn, block: mapBlock });
  }
  return undefined;
}
