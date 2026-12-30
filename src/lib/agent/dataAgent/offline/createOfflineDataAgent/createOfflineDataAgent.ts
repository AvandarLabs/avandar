import { MAPLESS_DATA_AGENT_PROMPT_ID } from "$/agent/dataAgent/dataAgentTools";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { askPreparedOfflineQuestion } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/askPreparedOfflineQuestion";
import { hasToolResultSinceUser } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/offlineTranscriptHelpers";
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
import type { OfflineSession } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/offlineSessionHelpers";
import type { LocalLlm } from "@/lib/agent/localModels/LocalLlm";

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
};

type AskPreparedOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  dataAgent: DataAgent;
  message: string;
  askOptions?: DataAgentAskOptions;
  signal?: AbortSignal;
  onQuestionSent?: () => void;
};

/**
 * Prepares the question, then hands it to the agent. The session takes the
 * turn's route, question, page and tray context only at that hand-off, so a
 * turn that failed before the model had its text leaves the session as it was.
 * A non-abort model failure keeps that state. An aborted ask restores the
 * prior session state when its transcript rolls back.
 */
async function _askPrepared({
  options,
  session,
  dataAgent,
  message,
  askOptions,
  signal,
  onQuestionSent,
}: AskPreparedOptions): Promise<DataAgentReply> {
  const prepared = await prepareOfflineQuestion({
    agentOptions: options,
    session,
    message,
    askOptions,
    signal,
  });
  return askPreparedOfflineQuestion({
    session,
    dataAgent,
    prepared,
    signal,
    onQuestionSent,
  });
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

/** The empty session an offline agent starts a conversation with. */
function _createOfflineSession(): OfflineSession {
  return {
    turn: {
      route: "data",
      hasDashboardContext: false,
      isDashboardEditTurn: false,
      isMapRequest: false,
      hasProcessedTurn: false,
      dashboardContext: {
        isPageDashboard: false,
        isAttachedDashboard: false,
        hasDashboardInTurn: false,
      },
      previousMessage: undefined,
    },
  };
}

/**
 * Creates the offline data agent for one conversation: the same agent as the
 * hosted one, with model calls answered on the device. The local model gets
 * extra help, such as dataset profiles and stored values, and sees dashboard
 * tools only on turns that can use them.
 *
 * Use it wherever a conversation runs on a local model, for example an
 * offline chat in the browser or an eval of a local model.
 */
export function createOfflineDataAgent(
  options: Readonly<CreateOfflineDataAgentOptions>,
): DataAgent {
  const session = _createOfflineSession();
  const { models, contextWindow } = options;
  const dataAgent = createDataAgent({
    datasets: options.datasets,
    host: options.host,
    promptId: MAPLESS_DATA_AGENT_PROMPT_ID,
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
          session.turn.route === "chat" ||
          session.turn.isMapRequest ||
          session.turn.isDashboardEditTurn ||
          hasToolResultSinceUser(context)
        );
      },
    }),
    today: options.today,
    previewRowCount: OFFLINE_PREVIEW_ROW_COUNT,
    queryTools: options.queryStyle ?? "sql",
    shouldOfferDashboardTool: () => {
      return session.turn.hasDashboardContext && !session.turn.isMapRequest;
    },
  });
  return {
    agent: dataAgent.agent,
    ask: async (request) => {
      return _askPrepared({ ...request, options, session, dataAgent });
    },
  };
}
