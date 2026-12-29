import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { prepareOfflineQuestion } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/prepareOfflineQuestion";
import {
  createLocalModel,
  createLocalModelStreamFn,
} from "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentAskOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import type { OfflineSession } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/prepareOfflineQuestion";
import type { LocalLlm } from "@/lib/agent/localModels/LocalLlm";
import type { Agent } from "@earendil-works/pi-agent-core";
import type { TranscriptContext } from "@earendil-works/pi-ai";

/** Rows an offline model sees after each query to check its answer. */
const OFFLINE_PREVIEW_ROW_COUNT = 5;

/** WebLLM model ids for each job in the offline agent. */
export type OfflineDataAgentModels = {
  /** Writes the queries and replies. */
  answer: string;
  /** Takes over after a failed or empty query, when set. */
  escalation?: string;
  /** Sorts messages into data questions and chat, when set. */
  router?: string;
};

/** Options for {@link createOfflineDataAgent}. */
export type CreateOfflineDataAgentOptions = {
  datasets: readonly DataAgentDataset[];
  host: DataAgentHost;
  llm: LocalLlm;
  models: OfflineDataAgentModels;
  contextWindow: number;
  /** Today's date as `YYYY-MM-DD`. */
  today: string;
  /**
   * `plan`: answer with query plans that code turns into SQL. `sql`: write
   * SQL directly. Default `sql`.
   */
  queryStyle?: "sql" | "plan";
  /** Trusted workspace slug used for offline Maps creation links. */
  workspaceSlug?: string;
  /** Called once before a turn searches stored column values on the device. */
  onCheckingValues?: () => void;
};

/** True once a tool has answered since the user's latest message. */
function _hasToolResultSinceUser(context: TranscriptContext): boolean {
  const latestRelevant = context.messages.findLast((message) => {
    return message?.role === "toolResult" || message?.role === "user";
  });
  return latestRelevant?.role === "toolResult";
}

/**
 * Swaps the prompt in the transcript's leading system message. Local models
 * have no prompt cache to keep warm, so each question gets its own prompt
 * (with that question's values) instead of an appended update.
 */
function _replaceSystemPrompt({
  agent,
  systemPrompt,
}: {
  agent: Agent;
  systemPrompt: string;
}): void {
  const [leading, ...rest] = agent.state.messages;
  if (leading?.role !== "system") {
    return;
  }
  agent.state.messages = [{ ...leading, content: systemPrompt }, ...rest];
}

type AskPreparedOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  dataAgent: DataAgent;
  message: string;
  askOptions?: DataAgentAskOptions;
  signal?: AbortSignal;
};

/**
 * Prepares the question, then hands it to the agent. The session takes the
 * turn's page and tray context only at that hand-off, so a turn that failed
 * before the model had its text leaves what the model last heard as it was.
 * Once the agent has the text it is in the transcript, so a model call that
 * then fails does not undo it.
 */
async function _askPrepared({
  options,
  session,
  dataAgent,
  message,
  askOptions,
  signal,
}: AskPreparedOptions): Promise<DataAgentReply> {
  signal?.throwIfAborted();
  const prepared = await prepareOfflineQuestion({
    agentOptions: options,
    session,
    message,
    latestUserText: askOptions?.latestUserText,
    latestIntentText: askOptions?.latestIntentText,
    latestAllowDatasetMention: askOptions?.latestAllowDatasetMention,
    previousUserText: askOptions?.previousUserText,
    priorUserTurns: askOptions?.priorUserTurns,
  });
  signal?.throwIfAborted();
  _replaceSystemPrompt({
    agent: dataAgent.agent,
    systemPrompt: prepared.systemPrompt,
  });
  session.dashboardContext = prepared.dashboardContext;
  session.hasProcessedTurn = true;
  session.wasPreviousTurnMapRequest = prepared.isMapRequest;
  return dataAgent.ask({ message: prepared.messageText, signal });
}

function _createLocalChoice({
  modelId,
  contextWindow,
}: {
  modelId: string;
  contextWindow: number;
}) {
  return {
    model: createLocalModel({ id: modelId, name: modelId, contextWindow }),
    thinkingLevel: "off" as const,
  };
}

function _createOfflineSession(route: OfflineSession["route"]): OfflineSession {
  return {
    route,
    hasDashboardContext: false,
    isMapRequest: false,
    hasProcessedTurn: false,
    wasPreviousTurnMapRequest: false,
    dashboardContext: {
      isPageDashboard: false,
      isAttachedDashboard: false,
      hasDashboardInTurn: false,
    },
  };
}

/**
 * Creates the offline data agent for one conversation.
 *
 * Use it wherever a device-local model answers dataset questions, such as
 * an offline chat turn.
 */
export function createOfflineDataAgent(
  options: Readonly<CreateOfflineDataAgentOptions>,
): DataAgent {
  const route: { current: OfflineMessageRoute } = { current: "data" };
  const session = _createOfflineSession(route);
  const { models, contextWindow } = options;
  const dataAgent = createDataAgent({
    datasets: options.datasets,
    host: options.host,
    promptId: "data-agent-v6",
    policy: {
      primary: _createLocalChoice({ modelId: models.answer, contextWindow }),
      escalation: models.escalation
        ? _createLocalChoice({ modelId: models.escalation, contextWindow })
        : undefined,
    },
    streamFn: createLocalModelStreamFn({
      llm: options.llm,
      isReplyAllowed: (context) => {
        return (
          route.current === "chat" ||
          session.isMapRequest ||
          _hasToolResultSinceUser(context)
        );
      },
    }),
    today: options.today,
    previewRowCount: OFFLINE_PREVIEW_ROW_COUNT,
    queryTools: options.queryStyle ?? "sql",
    shouldOfferDashboardTool: () => {
      return session.hasDashboardContext && !session.isMapRequest;
    },
  });
  return {
    agent: dataAgent.agent,
    ask: async (request) => {
      return _askPrepared({ ...request, options, session, dataAgent });
    },
  };
}
