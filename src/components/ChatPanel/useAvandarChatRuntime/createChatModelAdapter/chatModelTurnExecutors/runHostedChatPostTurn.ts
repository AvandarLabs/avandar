import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { isDesktop } from "$/platform/isDesktop";
import { getLastUserPromptFromMessages } from "$/utils/chat/getLastUserPromptFromMessages";
import { APIClient } from "@/clients/APIClient";
import {
  buildRetryContext,
  chatMessagesKey,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { recoverFromChatFailure } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/chatModelTurnExecutors";
import { maskLegacyDashboardRenameText } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditMaskHelpers";
import { makeDashboardSnapshotFromAvaPageData } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { HostedChatPostTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/chatModelTurnExecutors.types";
import type { DashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import type { ChatModelRunResult } from "@assistant-ui/react";

/**
 * The open dashboard's structure, for a turn asked on that dashboard while
 * the editor shows it. Undefined for every other turn.
 */
function _makeDashboardSnapshot(
  options: Readonly<{
    turn: HostedChatPostTurnOptions;
    dashboardId: string | undefined;
  }>,
): DashboardSnapshot | undefined {
  const { turn, dashboardId } = options;
  const { dashboardEditorState: editorState } = turn;
  if (
    !dashboardId ||
    editorState?.activeDashboardId !== dashboardId ||
    !editorState.editorData
  ) {
    return undefined;
  }
  return makeDashboardSnapshotFromAvaPageData({
    dashboardId,
    turnId: turn.turnId ?? crypto.randomUUID(),
    data: editorState.editorData,
    question: getLastUserPromptFromMessages(turn.hostedChatMessages),
    allocateToken: turn.allocateDashboardToken,
  });
}

function _buildHostedChatPostContext(options: HostedChatPostTurnOptions) {
  const currentMessagesKey = chatMessagesKey(options.hostedChatMessages);
  const cachedTurn = options.adapterOptions.lastTurnRef.current;
  const retryContext =
    cachedTurn && cachedTurn.messagesKey === currentMessagesKey
      ? buildRetryContext(cachedTurn.response)
      : undefined;
  const basePageContext =
    options.sessionKind === "case-design"
      ? ChatPageContext.createCaseManagerViewContext()
      : options.pageContext;
  const dashboardId =
    basePageContext.app === "dashboards"
      ? basePageContext.dashboardId
      : undefined;
  const dashboardSnapshot = _makeDashboardSnapshot({
    turn: options,
    dashboardId,
  });
  const hostedPageContext =
    dashboardSnapshot && dashboardId
      ? ChatPageContext.createDashboardsViewContext({
          dashboardId,
          dashboardInventory: dashboardSnapshot.inventory,
        })
      : basePageContext;
  const supportsDashboardMaps =
    options.sessionKind !== "case-design" && !isDesktop();
  return {
    currentMessagesKey,
    hostedPageContext,
    dashboardSnapshot,
    optionalFields: {
      ...(supportsDashboardMaps ? { supportsDashboardMaps: true } : {}),
      ...(options.consentAcks.length > 0
        ? { consentAcks: [...options.consentAcks] }
        : {}),
      ...(retryContext ? { retryContext } : {}),
    },
  };
}

function _postHostedChatTurn(
  options: Readonly<{
    turn: HostedChatPostTurnOptions;
    context: ReturnType<typeof _buildHostedChatPostContext>;
  }>,
): Promise<ChatResponse.T> {
  const { turn, context } = options;
  return runUntilAborted({
    signal: turn.abortSignal,
    operation: () => {
      return APIClient.post({
        route: "chat/:workspaceId/messages",
        pathParams: { workspaceId: turn.workspaceId },
        body: {
          messages: [...turn.hostedChatMessages],
          context: context.hostedPageContext,
          ...context.optionalFields,
        },
      });
    },
  });
}

/** Posts a turn to the hosted `chat/:workspaceId/messages` endpoint. */
export async function runHostedChatPostTurn(
  options: HostedChatPostTurnOptions,
): Promise<ChatModelRunResult> {
  const { adapterOptions } = options;
  const context = _buildHostedChatPostContext(options);
  try {
    const response = await _postHostedChatTurn({ turn: options, context });
    if (options.abortSignal?.aborted || options.isGenerationStale()) {
      return { content: [] };
    }
    if (adapterOptions.titleMaskRef) {
      adapterOptions.titleMaskRef.current = maskLegacyDashboardRenameText;
    }
    return options.applyResponseIfCurrent({
      response,
      dashboardSnapshot: context.dashboardSnapshot,
      onTurnApplied: (retrySource) => {
        adapterOptions.lastTurnRef.current = {
          messagesKey: context.currentMessagesKey,
          response: retrySource,
        };
      },
    });
  } catch (error) {
    return recoverFromChatFailure({
      error,
      signal: options.abortSignal,
      isGenerationStale: options.isGenerationStale,
      copy: adapterOptions.copyRef.current,
      runOfflineTurn: options.runOfflineTurn,
    });
  }
}
