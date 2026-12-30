import { streamProxy } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai/models";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { i18n } from "@lingui/core";
import {
  DATA_AGENT_PROMPT_ID,
  MAPLESS_DATA_AGENT_PROMPT_ID,
} from "$/agent/dataAgent/dataAgentTools";
import { DATA_AGENT_MODEL_ROSTER } from "$/agent/DataAgentModelRoster";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktop } from "$/platform/isDesktop";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { createAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import {
  askConversationDataAgent,
  getScopedConversations,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { prepareDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/prepareDataAgentTurn";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentModelPolicy } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { RunPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { StreamFn } from "@earendil-works/pi-agent-core";

/** The page state the adapter has when a turn starts. */
export type { AgentPageInputs };

/** Default conversation map for direct callers without an adapter scope. */
const conversationsByChat = new Map<string, DataAgentConversation>();
const conversationsByScope = new WeakMap<
  object,
  Map<string, DataAgentConversation>
>();

const models = createModels();
models.setProvider(openrouterProvider());

function _createModelPolicy(): DataAgentModelPolicy {
  const toChoice = (spec: {
    openRouterId: string;
    thinkingLevel: DataAgentModelPolicy["primary"]["thinkingLevel"];
  }) => {
    const model = models.getModel("openrouter", spec.openRouterId);
    if (!model) {
      throw new Error(`Unknown data agent model "${spec.openRouterId}"`);
    }
    return { model, thinkingLevel: spec.thinkingLevel };
  };
  return {
    primary: toChoice(DATA_AGENT_MODEL_ROSTER.primary),
    escalation: toChoice(DATA_AGENT_MODEL_ROSTER.escalation),
  };
}

/**
 * Streams each model request through the `chat` edge function's proxy. The
 * request names the conversation's datasets, so the proxy's prompt gives
 * each one the alias this conversation's host rewrites.
 */
function _createProxyStreamFn(
  options: Readonly<{
    workspaceId: Workspace.Id;
    promptId: DataAgentPromptId;
    datasets: readonly DataAgentDataset[];
  }>,
): StreamFn {
  const conversationDatasetIds = options.datasets.map((dataset) => {
    return dataset.id;
  });
  return async (model, context, streamOptions) => {
    const { data } = await runUntilAborted({
      signal: streamOptions?.signal,
      operation: () => {
        return AvaSupabase.db().auth.getSession();
      },
    });
    // Pi's proxy client forwards only the model, context, and known options.
    const proxyContext = { ...context, conversationDatasetIds };
    return streamProxy(model, proxyContext, {
      ...streamOptions,
      authToken: data.session?.access_token ?? "",
      proxyUrl: `${AvaSupabase.getEdgeFunctionsURL()}/chat/${options.workspaceId}/agent/${options.promptId}`,
    });
  };
}

/**
 * Runs a plugin AI tool against what this conversation's turn has on
 * screen: the Data Explorer's result when the user is on it, else the last
 * chat result any turn of this conversation showed.
 */
async function _runConversationPluginAiTool(options: {
  conversation: AgentConversationState;
  request: Parameters<RunPluginAiTool>[0];
}): ReturnType<RunPluginAiTool> {
  const { conversation, request } = options;
  const { runPluginAiTool } =
    await import("@/lib/plugins/runPluginAiTool/runPluginAiTool");
  const turn = conversation.turnRef.current;
  return runPluginAiTool({
    ...request,
    isDataExplorer: turn.pageContext?.app === "data-explorer",
    chatResults: conversation.resultsByTurn.flat(),
    runQuery: (sql) => {
      return WorkspaceQuerySession.runQuery({
        rawSql: sql,
        workspaceId: turn.workspaceId,
      });
    },
    invoke: async (context, args) => {
      // The handler caller reaches the plugin SDK and `makePluginApi`, so it
      // loads on first use to keep them out of the agent's chunk.
      const { invokePluginAiToolHandler } =
        await import("@/lib/plugins/invokePluginAiToolHandler/invokePluginAiToolHandler");
      return invokePluginAiToolHandler({
        declaration: request.declaration,
        context,
        args,
        workspace: {
          id: turn.workspaceId,
          slug: turn.workspaceSlug ?? "",
          locale: i18n.locale,
        },
      });
    },
  });
}

function _createConversation(options: {
  turnRef: AgentConversationState["turnRef"];
  datasets: readonly DataAgentDataset[];
}): DataAgentConversation {
  const { turnRef, datasets } = options;
  const promptId: DataAgentPromptId = isDesktop()
    ? MAPLESS_DATA_AGENT_PROMPT_ID
    : DATA_AGENT_PROMPT_ID;
  const conversation: DataAgentConversation = createAgentConversation({
    turnRef,
    datasets,
    createDataAgent: (host) => {
      return createDataAgent({
        datasets,
        host,
        policy: _createModelPolicy(),
        streamFn: _createProxyStreamFn({
          workspaceId: turnRef.current.workspaceId,
          promptId,
          datasets,
        }),
        today: new Date().toISOString().slice(0, 10),
        promptId,
        sessionId: crypto.randomUUID(),
        getPluginAiTools: turnRef.current.getPluginAiTools,
        runPluginAiTool: (request) => {
          return _runConversationPluginAiTool({ conversation, request });
        },
      });
    },
  });
  return conversation;
}

/**
 * Answers a chat message on any page with the Pi-based data agent. The
 * agent runs in the browser; only model requests go to the server, through
 * the agent proxy. The current page, the attached gadgets, and what the
 * message's mentions refer to start each turn's message. Personal
 * values in its SQL become placeholders from the conversation's vault,
 * which the host maps back before the agent's SQL runs, and are masked in
 * the page's names and titles too. Datasets
 * load once per conversation: the agent's table aliases are positional, so
 * the page block must name tables from the same list the agent was given.
 */
export async function runDataAgentTurn(
  options: Readonly<DataAgentTurnOptions>,
  page?: Readonly<AgentPageInputs>,
): Promise<ChatModelRunResult> {
  const conversations = getScopedConversations({
    byScope: conversationsByScope,
    fallback: conversationsByChat,
    scope: options.conversationScope,
  });
  const prepared = await prepareDataAgentTurn({
    conversations,
    turn: options,
    page,
  });
  if (!prepared) {
    return { content: [] };
  }
  const { datasets, pageContext, localDashboard, preclaimed } = prepared;
  const turn: DataAgentTurnOptions = { ...options, pageContext };
  return askConversationDataAgent({
    conversations,
    turn,
    preclaimed,
    buildTurnInputs: (conversation, context) => {
      return buildAgentTurnInputs({
        conversation,
        // Another first turn may have created the conversation from its own
        // dataset list, and table aliases are positions in that list.
        datasets: conversation.datasets,
        pageContext,
        localDashboard,
        isNewConversation: context?.isNew,
        turn,
        privacy: "hosted",
      });
    },
    createConversation: (turnRef) => {
      return _createConversation({ turnRef, datasets });
    },
  });
}
