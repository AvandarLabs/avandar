import { splitAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { getDashboardContextFromTurnBlocks } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  getLatestQuestionFromPrompt,
  isDashboardEditRequest,
  namesDashboard,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import {
  loadOfflineProfilesIfNeeded,
  getOfflineRouteFromQuestion,
  throwIfOfflineAborted,
  type OfflineSession,
} from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/offlineSessionHelpers";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import {
  createLocalModel,
  createLocalModelStreamFn,
} from "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn";
import {
  askPreparedOfflineQuestion,
  type PreparedQuestion,
} from "./askPreparedOfflineQuestion";
import { hasToolResultSinceUser } from "./offlineTranscriptHelpers";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import type { OfflineDatasetProfile } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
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
};

/** Puts the turn's leading blocks back in front of the model's text. */
function _withBlocks({
  blocks,
  text,
}: {
  blocks: string;
  text: string;
}): string {
  return blocks ? `${blocks}\n\n${text}` : text;
}

/**
 * What a turn's blocks say about the page and the tray, read against what the
 * model last heard, and whether that makes the turn one that can be about a
 * dashboard. A plain question on a Data Explorer page, with its page block, is
 * not. Nothing is remembered here: the session takes the context only once
 * the model has the turn's text.
 */
function _readDashboardContext({
  session,
  blocks,
  question,
}: {
  session: OfflineSession;
  blocks: string;
  question: string;
}): { context: TurnDashboardContext; hasDashboardContext: boolean } {
  const context = getDashboardContextFromTurnBlocks(
    blocks,
    session.dashboardContext,
  );
  return {
    context,
    hasDashboardContext:
      context.isPageDashboard ||
      context.isAttachedDashboard ||
      context.hasDashboardInTurn ||
      namesDashboard(question),
  };
}

type BuildPreparedQuestionOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  route: OfflineMessageRoute;
  profiles: OfflineDatasetProfile[];
  blocks: string;
  question: string;
  latestQuestion: string;
  context: TurnDashboardContext;
  hasDashboardContext: boolean;
  isDashboardEditTurn: boolean;
  signal?: AbortSignal;
};

async function _buildPreparedQuestion(
  params: BuildPreparedQuestionOptions,
): Promise<PreparedQuestion> {
  const {
    options,
    route,
    profiles,
    blocks,
    question,
    latestQuestion,
    context,
    signal,
  } = params;
  const systemPrompt = buildOfflineDataAgentSystemPrompt({
    datasets: options.datasets,
    profiles,
    today: options.today,
    queryStyle: options.queryStyle,
    hasDashboardContext: params.hasDashboardContext,
  });
  const text =
    route === "chat"
      ? question
      : await _buildDataQuestionMessage({
          options,
          profiles,
          question,
          latestQuestion,
        });
  throwIfOfflineAborted(signal);
  return {
    systemPrompt,
    messageText: _withBlocks({ blocks, text }),
    latestQuestion,
    route,
    previousMessage: latestQuestion,
    hasDashboardContext: params.hasDashboardContext,
    isDashboardEditTurn: params.isDashboardEditTurn,
    dashboardContext: context,
  };
}

type PrepareQuestionOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  message: string;
  latestQuestion?: string;
  signal?: AbortSignal;
};

async function _prepareQuestion(
  params: PrepareQuestionOptions,
): Promise<PreparedQuestion> {
  const { session, message, signal } = params;
  throwIfOfflineAborted(signal);
  const { blocks, message: question } = splitAgentTurnText(message);
  const latestQuestion =
    params.latestQuestion ?? getLatestQuestionFromPrompt(question);
  const profilesPromise = loadOfflineProfilesIfNeeded(params);
  void profilesPromise.catch(() => {
    // Observe rejection during routing. The original await retains the error.
  });
  const { context, hasDashboardContext } = _readDashboardContext({
    session,
    blocks,
    question: latestQuestion,
  });
  const isDashboardEditTurn =
    hasDashboardContext && isDashboardEditRequest(latestQuestion);
  const route = await getOfflineRouteFromQuestion({
    ...params,
    question: latestQuestion,
    isDashboardEditTurn,
  });
  throwIfOfflineAborted(signal);
  const profiles = await profilesPromise;
  throwIfOfflineAborted(signal);
  return _buildPreparedQuestion({
    ...params,
    profiles,
    blocks,
    question,
    latestQuestion,
    context,
    hasDashboardContext,
    isDashboardEditTurn,
    route,
  });
}

/** The question's message for a data question, with its values as stored. */
async function _buildDataQuestionMessage({
  options,
  profiles,
  question,
  latestQuestion,
}: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  profiles: OfflineDatasetProfile[];
  question: string;
  latestQuestion: string;
}): Promise<string> {
  const matches = await findQuestionValues(options.host, {
    datasets: options.datasets,
    profiles,
    question: latestQuestion,
  });
  return buildOfflineQuestionMessage({
    question,
    matches,
    datasets: options.datasets,
  });
}

type AskPreparedOptions = PrepareQuestionOptions & { dataAgent: DataAgent };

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
  latestQuestion,
  signal,
}: AskPreparedOptions): Promise<DataAgentReply> {
  const prepared = await _prepareQuestion({
    options,
    session,
    message,
    latestQuestion,
    signal,
  });
  return askPreparedOfflineQuestion({ session, dataAgent, prepared, signal });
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
function _createInitialSession(route: {
  current: OfflineMessageRoute;
}): OfflineSession {
  return {
    route,
    hasDashboardContext: false,
    isDashboardEditTurn: false,
    dashboardContext: {
      isPageDashboard: false,
      isAttachedDashboard: false,
      hasDashboardInTurn: false,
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
  const route: { current: OfflineMessageRoute } = { current: "data" };
  const session = _createInitialSession(route);
  const { models, contextWindow } = options;
  const dataAgent = createDataAgent({
    datasets: options.datasets,
    host: options.host,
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
          session.isDashboardEditTurn ||
          hasToolResultSinceUser(context)
        );
      },
    }),
    today: options.today,
    previewRowCount: OFFLINE_PREVIEW_ROW_COUNT,
    queryTools: options.queryStyle ?? "sql",
    shouldOfferDashboardTool: () => {
      return session.hasDashboardContext;
    },
  });
  return {
    agent: dataAgent.agent,
    ask: async (message, askOptions) => {
      return _askPrepared({
        options,
        session,
        dataAgent,
        message,
        ...askOptions,
      });
    },
  };
}
