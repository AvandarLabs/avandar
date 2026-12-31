import { Agent } from "@earendil-works/pi-agent-core";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  RENAME_DASHBOARD_TOOL,
} from "$/agent/dataAgent/dashboardAgentTools";
import { DATA_AGENT_PROMPT_ID } from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createDataAgentToolList } from "@/lib/agent/dataAgent/createDataAgent/createDataAgentToolList";
import {
  getDataAgentReplyFailureFromMessages,
  getDataAgentReplyTextFromMessages,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import {
  beginDataAgentRun,
  createDataAgentRunState,
} from "@/lib/agent/dataAgent/DataAgentRunState";
import type {
  CreateDataAgentOptions,
  DataAgent,
  DataAgentReply,
  DataAgentUsage,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentEvent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";

export {
  getDataAgentReplyFailureFromMessages,
  getDataAgentReplyTextFromMessages,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";

export type {
  CreateDataAgentOptions,
  DataAgent,
  DataAgentModelChoice,
  DataAgentModelPolicy,
  DataAgentReply,
  DataAgentReplyFailure,
  DataAgentUsage,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";

/** Model requests per user message, after which the agent stops. */
const MAX_MODEL_TURNS_PER_ANSWER = 6;

/** How far the current answer has gone, and whether it was stopped. */
type TurnCounter = { turns: number; wasAborted: boolean };

/** Which dashboard edit each dashboard tool makes. */
const DASHBOARD_ACTION_BY_TOOL_NAME: Readonly<
  Partial<Record<string, "rename" | "insert">>
> = {
  [ADD_DASHBOARD_BLOCK_TOOL.name]: "insert",
  [RENAME_DASHBOARD_TOOL.name]: "rename",
};

/** The usage of an answer before any model call. */
const EMPTY_USAGE: DataAgentUsage = {
  calls: 0,
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  reasoningTokens: 0,
  cost: 0,
};

function _addUsage({
  total,
  usage,
}: Readonly<{ total: DataAgentUsage; usage: Usage }>): DataAgentUsage {
  return {
    calls: total.calls + 1,
    inputTokens:
      total.inputTokens + usage.input + usage.cacheRead + usage.cacheWrite,
    cachedInputTokens: total.cachedInputTokens + usage.cacheRead,
    outputTokens: total.outputTokens + usage.output,
    reasoningTokens: total.reasoningTokens + (usage.reasoning ?? 0),
    cost: total.cost + usage.cost.total,
  };
}

/** What the error says when a failed model call gave no message. */
const FALLBACK_ERROR_MESSAGE = "The assistant could not answer.";

function _findLastAssistant(
  messages: Agent["state"]["messages"],
): AssistantMessage | undefined {
  return [...messages].reverse().find((message) => {
    return message.role === "assistant";
  }) as AssistantMessage | undefined;
}

/**
 * Throws when the answer ended on a failed model call. Pi does not reject
 * `prompt` for one: a failed request (for example a fetch that never
 * reached the proxy, or the proxy refusing it) ends the run with an
 * assistant message whose `stopReason` is `error`. A stopped run
 * (`aborted`) is not a failure.
 */
function _throwIfModelCallFailed(options: {
  messages: Agent["state"]["messages"];
  state: DataAgentRunState;
}): void {
  if (options.state.dashboardAction) {
    return;
  }
  const lastAssistant = _findLastAssistant(options.messages);
  if (lastAssistant?.stopReason === "error") {
    throw new Error(lastAssistant.errorMessage || FALLBACK_ERROR_MESSAGE);
  }
}

function _buildReply({
  messages,
  run,
}: Readonly<{
  messages: Agent["state"]["messages"];
  run: Pick<DataAgentReply, "state" | "usage" | "modelIds">;
}>): DataAgentReply {
  return {
    text: getDataAgentReplyTextFromMessages({ messages, state: run.state }),
    failure: getDataAgentReplyFailureFromMessages({
      messages,
      state: run.state,
    }),
    ...run,
  };
}

/**
 * Skips a tool call once a stale edit or a saved map has ended the turn. A
 * skipped dashboard edit is recorded, so the reply can say it was left out.
 */
function _blockAfterTerminalMapOutcome(options: {
  state: DataAgentRunState;
  toolName: string;
}): { block: true; reason: string; terminate: true } | undefined {
  const { state, toolName } = options;
  const hasEndedOnMap =
    state.mapNetworkError ||
    state.mapUnavailable ||
    state.dashboardBlock?.mapPlacement !== undefined;
  if (!state.isStaleRun && !hasEndedOnMap) {
    return undefined;
  }
  state.skippedDashboardAction =
    DASHBOARD_ACTION_BY_TOOL_NAME[toolName] ?? state.skippedDashboardAction;
  return {
    block: true,
    reason: state.isStaleRun
      ? "Turn is stale; skipped remaining tool calls."
      : "Map tool call already ended this turn.",
    terminate: true,
  };
}

/** Counts a finished model turn and says whether the answer is over. */
function _isAnswerOver(
  options: Readonly<{
    state: DataAgentRunState;
    turnCounter: TurnCounter;
    signal: AbortSignal | undefined;
  }>,
): boolean {
  const { state, turnCounter, signal } = options;
  turnCounter.turns += 1;
  // Pi asks the model again after a stopped tool call. A hosted request
  // would fail at once, but a model on the device would answer in full.
  if (signal?.aborted) {
    turnCounter.wasAborted = true;
    return true;
  }
  return (
    state.shouldEndRun ||
    state.hasTerminatedTurn ||
    Boolean(state.dashboardAction) ||
    turnCounter.turns >= MAX_MODEL_TURNS_PER_ANSWER
  );
}

function _createAgent({
  options,
  aliases,
  state,
  turnCounter,
}: Readonly<{
  options: Readonly<CreateDataAgentOptions>;
  aliases: readonly SqlTableAlias.T[];
  state: DataAgentRunState;
  turnCounter: TurnCounter;
}>): Agent {
  const { primary, escalation } = options.policy;
  return new Agent({
    initialState: {
      systemPrompt: buildDataAgentSystemPrompt({
        datasets: options.datasets,
        today: options.today,
        promptId: options.promptId ?? DATA_AGENT_PROMPT_ID,
      }),
      model: primary.model,
      thinkingLevel: primary.thinkingLevel,
      tools: createDataAgentToolList(options, aliases, state),
    },
    streamFn: options.streamFn,
    sessionId: options.sessionId,
    beforeToolCall: ({ toolCall }) => {
      return Promise.resolve(
        _blockAfterTerminalMapOutcome({ state, toolName: toolCall.name }),
      );
    },
    prepareNextTurn: () => {
      return state.needsEscalation && escalation
        ? { model: escalation.model, thinkingLevel: escalation.thinkingLevel }
        : undefined;
    },
    finishTurn: (_turn, signal) => {
      return _isAnswerOver({ state, turnCounter, signal })
        ? { action: "end" }
        : undefined;
    },
  });
}

function _subscribeAgentUsage(agent: Agent): {
  read: () => Pick<DataAgentReply, "usage" | "modelIds">;
  unsubscribe: () => void;
} {
  let usage: DataAgentUsage = EMPTY_USAGE;
  const modelIds: string[] = [];
  const unsubscribe = agent.subscribe((event: AgentEvent) => {
    if (event.type === "message_end" && event.message.role === "assistant") {
      usage = _addUsage({ total: usage, usage: event.message.usage });
      modelIds.push(event.message.model);
    }
  });
  return {
    read: () => {
      return { usage, modelIds };
    },
    unsubscribe,
  };
}

/** Runs one prompt, stopping the agent when `signal` aborts. */
async function _runPrompt({
  agent,
  message,
  signal,
  onAbort,
}: Readonly<{
  agent: Agent;
  message: string;
  signal: AbortSignal | undefined;
  onAbort: () => void;
}>): Promise<void> {
  const abortAgent = (): void => {
    onAbort();
    agent.abort();
  };
  signal?.addEventListener("abort", abortAgent, { once: true });
  try {
    await agent.prompt(message);
  } finally {
    signal?.removeEventListener("abort", abortAgent);
  }
}

type CreateAskOptions = {
  options: Readonly<CreateDataAgentOptions>;
  agent: Agent;
  state: DataAgentRunState;
  turnCounter: TurnCounter;
  aliases: ReturnType<typeof SqlTableAlias.fromSchema>;
};

/** Readies the run state, tools, and primary model for the next message. */
function _startAsk(
  ask: Readonly<
    CreateAskOptions & { message: string; latestQuestion: string | undefined }
  >,
): void {
  const { options, agent, state, turnCounter, aliases } = ask;
  Object.assign(
    state,
    beginDataAgentRun({
      previous: state,
      message: ask.message,
      latestQuestion: ask.latestQuestion,
    }),
  );
  turnCounter.turns = 0;
  turnCounter.wasAborted = false;
  agent.state.tools = createDataAgentToolList(options, aliases, state);
  agent.state.model = options.policy.primary.model;
  agent.state.thinkingLevel = options.policy.primary.thinkingLevel;
}

/**
 * Builds the agent's `ask`. A stopped ask leaves neither its message nor
 * its tool results in the transcript, so the next one starts from the last
 * answer the user kept.
 */
function _createAsk(createOptions: CreateAskOptions): DataAgent["ask"] {
  const { agent, state, turnCounter } = createOptions;
  return async ({ message, askOptions, signal, onQuestionSent }) => {
    signal?.throwIfAborted();
    const transcriptLength = agent.state.messages.length;
    const userTextsLength = state.userTexts.length;
    _startAsk({
      ...createOptions,
      message,
      latestQuestion: askOptions?.latestUserText,
    });
    const usageTracker = _subscribeAgentUsage(agent);
    const onAbort = (): void => {
      turnCounter.wasAborted = true;
    };
    onQuestionSent?.();
    try {
      await _runPrompt({ agent, message, signal, onAbort });
    } finally {
      usageTracker.unsubscribe();
      if (signal?.aborted) {
        agent.state.messages.length = transcriptLength;
        state.userTexts.length = userTextsLength;
      }
    }
    const run = { state, ...usageTracker.read() };
    if (signal?.aborted || turnCounter.wasAborted) {
      return { text: "", ...run };
    }
    _throwIfModelCallFailed({ messages: agent.state.messages, state });
    return _buildReply({ messages: agent.state.messages, run });
  };
}

/**
 * Creates the Pi-based data agent for one conversation: three tools (run a
 * query, look up stored values, ask the user), `add_dashboard_block` when
 * its prompt version serves it, and the installed plugin AI tools, rebuilt
 * on every `ask`, a cache-friendly system prompt, and a model policy that
 * escalates to a stronger model only when a query fails or comes back empty.
 */
export function createDataAgent(
  options: Readonly<CreateDataAgentOptions>,
): DataAgent {
  const state = createDataAgentRunState();
  const turnCounter = { turns: 0, wasAborted: false };
  const aliases = SqlTableAlias.fromSchema({ datasets: options.datasets });
  const agent = _createAgent({ options, aliases, state, turnCounter });
  return {
    agent,
    ask: _createAsk({ options, agent, state, turnCounter, aliases }),
  };
}
