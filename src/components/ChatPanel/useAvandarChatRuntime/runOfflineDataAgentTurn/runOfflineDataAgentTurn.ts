import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { createAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import {
  askConversationDataAgent,
  buildConversationKey,
  getScopedConversations,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { readDataAgentTurnContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/readDataAgentTurnContext";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { OFFLINE_CHAT_CONTEXT_WINDOW_SIZE } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/offlineChatContextWindow";
import { OfflineChatEngineStore } from "@/stores/OfflineChatEngineStore/OfflineChatEngineStore";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Default offline conversation map for callers without an adapter scope. */
const offlineConversationsByChat = new Map<string, DataAgentConversation>();
const offlineConversationsByScope = new WeakMap<
  object,
  Map<string, DataAgentConversation>
>();

function _createOfflineConversation({
  turnRef,
  datasets,
  workspaceSlug,
}: {
  turnRef: AgentConversationState["turnRef"];
  datasets: readonly DataAgentDataset[];
  workspaceSlug?: string;
}): DataAgentConversation {
  return createAgentConversation({
    turnRef,
    datasets,
    createDataAgent: (host) => {
      return createOfflineDataAgent({
        datasets,
        host: {
          ...host,
          // The model runs on this device, so values never cross a boundary
          // and there is nothing to ask consent for.
          approveValuesForModel: async () => {
            return true;
          },
        },
        llm: {
          complete: (request) => {
            return OfflineChatEngineStore.complete({
              ...request,
              onLoadingChange:
                turnRef.current.progress?.setLoadingOfflineAssistant,
            });
          },
        },
        models: LocalChatModel.OFFLINE_BUNDLE,
        contextWindow: OFFLINE_CHAT_CONTEXT_WINDOW_SIZE,
        today: new Date().toISOString().slice(0, 10),
        workspaceSlug,
        onCheckingValues: () => {
          turnRef.current.progress?.report("checking-values");
        },
      });
    },
  });
}

function _getOfflineConversations(
  scope: object | undefined,
): Map<string, DataAgentConversation> {
  return getScopedConversations({
    byScope: offlineConversationsByScope,
    fallback: offlineConversationsByChat,
    scope,
  });
}

/**
 * Answers a chat message on any page with the offline data agent: the same
 * Pi agent and conversation host as `runDataAgentTurn`, with every model
 * call answered by the offline models in this browser. The page, the tray,
 * and the message's mentions start the turn with real names. Results go to
 * the Data Explorer on that page and to the chat elsewhere. Nothing the
 * user asks or any of their data leaves the device.
 */
export async function runOfflineDataAgentTurn(
  options: Readonly<DataAgentTurnOptions>,
  page?: Readonly<AgentPageInputs>,
): Promise<ChatModelRunResult> {
  options.abortSignal?.throwIfAborted();
  if (options.isStale?.()) {
    return { content: [] };
  }
  const conversations = _getOfflineConversations(options.conversationScope);
  const existing = conversations.get(buildConversationKey(options));
  const { datasets, pageContext } = await readDataAgentTurnContext({
    workspaceId: options.workspaceId,
    userId: options.currentUser?.id,
    existingDatasets: existing?.datasets,
    page,
    signal: options.abortSignal,
    progress: options.progress,
  });
  return askConversationDataAgent({
    conversations,
    turn: { ...options, isOffline: true, pageContext },
    onConversationReady: (conversation) => {
      if (options.titleMaskRef) {
        options.titleMaskRef.current = conversation.sqlVault.maskText;
      }
    },
    buildTurnInputs: (conversation) => {
      return buildAgentTurnInputs({
        conversation,
        // Another first turn may have created the conversation from its own
        // dataset list, and table aliases are positions in that list.
        datasets: conversation.datasets,
        pageContext,
        turn: options,
        privacy: "device",
      });
    },
    createConversation: (turnRef) => {
      return _createOfflineConversation({
        turnRef,
        datasets,
        workspaceSlug: options.workspaceSlug,
      });
    },
  });
}
