import { splitAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { getDashboardContextFromTurnBlocks } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  classifyOfflineMessage,
  extractLatestOfflineQuestion,
  isDashboardEditRequest,
  namesDashboard,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { profileOfflineDatasets } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import {
  createLocalModel,
  createLocalModelStreamFn,
} from "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn";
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

/** What the offline agent remembers between questions. */
type OfflineSession = {
  route: { current: OfflineMessageRoute };
  /**
   * Whether the latest turn can be about a dashboard: the page or an
   * attached gadget is one, a card line or mention brings one, or the
   * message names one. Adds the dashboard rules to its prompt and the
   * dashboard tools to its tool list.
   */
  hasDashboardContext: boolean;
  /**
   * True when the current turn is a dashboard edit request (rename, title, or
   * block placement) with dashboard context, allowing clarification or
   * layout-limit replies without forcing a SQL query first.
   */
  isDashboardEditTurn: boolean;
  /**
   * What the latest turn's blocks said about the page and the tray, so a
   * later block that says "unchanged" still counts.
   */
  dashboardContext: TurnDashboardContext;
  profiles?: Promise<OfflineDatasetProfile[]>;
  previousMessage?: string;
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

/** What the offline agent hands its model for one question. */
type PreparedQuestion = {
  systemPrompt: string;
  messageText: string;
  /** What the turn's blocks said, to remember once the agent has the turn. */
  dashboardContext: TurnDashboardContext;
};

/** Sorts the user's message into data or chat, and remembers it. */
async function _routeQuestion({
  options,
  session,
  question,
}: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
}): Promise<void> {
  session.route.current = options.models.router
    ? await classifyOfflineMessage(options.llm, {
        modelId: options.models.router,
        message: question,
        previousMessage: session.previousMessage,
        datasetNames: options.datasets.map((dataset) => {
          return dataset.name;
        }),
      })
    : "data";
  session.previousMessage = question;
}

/** Throws an AbortError when the turn signal is already aborted. */
function _throwIfSignalAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) {
    return;
  }
  const error = new Error("Aborted");
  error.name = "AbortError";
  throw error;
}

async function _resolveRouteForTurn(params: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
  isDashboardEditTurn: boolean;
}): Promise<void> {
  if (params.isDashboardEditTurn) {
    params.session.route.current = "data";
    params.session.previousMessage = params.question;
    return;
  }
  await _routeQuestion(params);
}

async function _prepareQuestion(params: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  message: string;
  signal?: AbortSignal;
}): Promise<PreparedQuestion> {
  const { options, session, message, signal } = params;
  _throwIfSignalAborted(signal);
  const { blocks, message: question } = splitAgentTurnText(message);
  const latestQuestion = extractLatestOfflineQuestion(question);
  session.profiles ??= profileOfflineDatasets(options.host, options.datasets);
  const { context, hasDashboardContext } = _readDashboardContext({
    session,
    blocks,
    question: latestQuestion,
  });
  const isDashboardEditTurn =
    hasDashboardContext && isDashboardEditRequest(latestQuestion);
  const routeParams = {
    options,
    session,
    question: latestQuestion,
    isDashboardEditTurn,
  };
  await _resolveRouteForTurn(routeParams);
  _throwIfSignalAborted(signal);
  const profiles = await session.profiles;
  _throwIfSignalAborted(signal);
  session.hasDashboardContext = hasDashboardContext;
  session.isDashboardEditTurn = isDashboardEditTurn;
  const systemPrompt = buildOfflineDataAgentSystemPrompt({
    datasets: options.datasets,
    profiles,
    today: options.today,
    queryStyle: options.queryStyle,
    hasDashboardContext,
  });
  const text =
    session.route.current === "chat"
      ? question
      : await _buildDataQuestionMessage({ options, profiles, question });
  _throwIfSignalAborted(signal);
  const messageText = _withBlocks({ blocks, text });
  return { systemPrompt, messageText, dashboardContext: context };
}

/** The question's message for a data question, with its values as stored. */
async function _buildDataQuestionMessage({
  options,
  profiles,
  question,
}: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  profiles: OfflineDatasetProfile[];
  question: string;
}): Promise<string> {
  const matches = await findQuestionValues(options.host, {
    datasets: options.datasets,
    profiles,
    question,
  });
  return buildOfflineQuestionMessage({
    question,
    matches,
    datasets: options.datasets,
  });
}

type AskPreparedOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  dataAgent: DataAgent;
  message: string;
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
  signal,
}: AskPreparedOptions): Promise<DataAgentReply> {
  const prepared = await _prepareQuestion({
    options,
    session,
    message,
    signal,
  });
  _throwIfSignalAborted(signal);
  _replaceSystemPrompt({
    agent: dataAgent.agent,
    systemPrompt: prepared.systemPrompt,
  });
  session.dashboardContext = prepared.dashboardContext;
  return dataAgent.ask(prepared.messageText, { signal });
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

/**
 * The data agent for offline mode: the same Pi agent, tools, and host as the
 * hosted agent, with its model calls answered on the device. Because the
 * model is local, it may see the data, so each question gets more help than
 * a hosted model would: a profile of every dataset, the question's values as
 * stored, the first rows of each result to check, and a router that makes a
 * data question run a query before the agent replies. Its dashboard tool and
 * rules come only on a turn that can use them, since a small model reads a
 * longer prompt and tool list less well.
 */
function _createInitialSession(
  route: { current: OfflineMessageRoute },
): OfflineSession {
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

/** Creates the offline Pi data agent for one conversation. */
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
          _hasToolResultSinceUser(context)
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
        signal: askOptions?.signal,
      });
    },
  };
}
