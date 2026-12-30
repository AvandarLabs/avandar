import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import {
  buildAgentTurnInputs,
  readAgentPageContextWithLocalDashboard,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { createAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import {
  askConversationDataAgent,
  loadDataAgentDatasets,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { makeConversationKeyFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/makeConversationKeyFromTurn";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { OFFLINE_CHAT_CONTEXT_WINDOW_SIZE } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/offlineChatContextWindow";
import { OfflineChatEngineStore } from "@/stores/OfflineChatEngineStore/OfflineChatEngineStore";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** One offline conversation per chat, so follow-ups see earlier turns. */
const offlineConversationsByChat = new Map<string, DataAgentConversation>();

function _createOfflineConversation({
  turnRef,
  datasets,
}: {
  turnRef: AgentConversationState["turnRef"];
  datasets: readonly DataAgentDataset[];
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
        llm: OfflineChatEngineStore,
        models: LocalChatModel.OFFLINE_BUNDLE,
        contextWindow: OFFLINE_CHAT_CONTEXT_WINDOW_SIZE,
        today: new Date().toISOString().slice(0, 10),
      });
    },
  });
}

function _askPreparedTurn(options: {
  turn: DataAgentTurnOptions;
  datasets: readonly DataAgentDataset[];
  pageRead:
    | Awaited<ReturnType<typeof readAgentPageContextWithLocalDashboard>>
    | undefined;
  preclaimed: TurnOwnershipClaim;
}): Promise<ChatModelRunResult> {
  const { turn, datasets, pageRead, preclaimed } = options;
  return askConversationDataAgent({
    conversations: offlineConversationsByChat,
    turn,
    preclaimed,
    onConversationReady: (conversation) => {
      if (turn.titleMaskRef) {
        turn.titleMaskRef.current = conversation.sqlVault.maskText;
      }
    },
    buildTurnInputs: (conversation, context) => {
      return buildAgentTurnInputs({
        conversation,
        datasets,
        pageContext: pageRead?.pageContext,
        localDashboard: pageRead?.localDashboard,
        isNewConversation: context?.isNew,
        turn,
        privacy: "device",
      });
    },
    createConversation: (turnRef) => {
      return Promise.resolve(_createOfflineConversation({ turnRef, datasets }));
    },
  });
}

async function _readOfflineTurnContext(options: {
  turn: Readonly<DataAgentTurnOptions>;
  page?: Readonly<AgentPageInputs>;
}): Promise<{
  datasets: readonly DataAgentDataset[];
  pageRead:
    | Awaited<ReturnType<typeof readAgentPageContextWithLocalDashboard>>
    | undefined;
}> {
  const { turn, page } = options;
  const existing = offlineConversationsByChat.get(
    makeConversationKeyFromTurn(turn),
  );
  const datasets =
    existing?.datasets ?? (await loadDataAgentDatasets(turn.workspaceId));
  const pageRead = page
    ? await readAgentPageContextWithLocalDashboard({
        page,
        datasets,
        workspaceId: turn.workspaceId,
      })
    : undefined;
  return { datasets, pageRead };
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
  const key = makeConversationKeyFromTurn(options);
  const seq = TurnOwnershipTracker.claimConversationTurnOwnership({
    conversations: offlineConversationsByChat,
    key,
    turn: options,
  });
  if (seq === undefined) {
    if (options.abortSignal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    return { content: [] };
  }
  const preclaimed = { key, seq };
  const { datasets, pageRead } = await _readOfflineTurnContext({
    turn: options,
    page,
  });
  const turn = {
    ...options,
    isOffline: true,
    pageContext: pageRead?.pageContext,
  };
  if (
    !options.abortSignal?.aborted &&
    !TurnOwnershipTracker.stillOwnsConversationTurn({
      conversations: offlineConversationsByChat,
      ...preclaimed,
      turn,
    })
  ) {
    return { content: [] };
  }
  return _askPreparedTurn({ turn, datasets, pageRead, preclaimed });
}
