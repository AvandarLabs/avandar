import { Agent } from "@earendil-works/pi-agent-core";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  DATA_AGENT_PROMPT_ID,
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
} from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import {
  getDataAgentReplyFailureFromMessages,
  getDataAgentReplyTextFromMessages,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import { createAskUserTool } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createOfferedDescribeColumnsTools } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/createDescribeColumnsTool";
import { hideWithdrawnLabels } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/hideWithdrawnLabels/hideWithdrawnLabels";
import { createPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createPlanQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/planQueryTool";
import { createRunQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import {
  beginDataAgentRun,
  createDataAgentRunState,
} from "@/lib/agent/dataAgent/DataAgentRunState";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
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
function _throwIfModelCallFailed(messages: Agent["state"]["messages"]): void {
  const lastAssistant = _findLastAssistant(messages);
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

function _getNoPluginAiTools(): readonly PluginAiToolDeclaration[] {
  return [];
}

/** One tool of an agent built with these options. */
type DataAgentTool =
  | ReturnType<typeof createRunQueryTool>
  | ReturnType<typeof createPlanQueryTool>
  | ReturnType<typeof createLookupValuesTool>
  | ReturnType<typeof createAskUserTool>
  | ReturnType<typeof createAddDashboardBlockTool>
  | ReturnType<typeof createOfferedDescribeColumnsTools>[number]
  | ReturnType<typeof createPluginAiTool>;

/** Whether the agent's prompt version serves the dashboard tool. */
function _servesDashboardTool(
  options: Readonly<CreateDataAgentOptions>,
): boolean {
  const promptId = options.promptId ?? DATA_AGENT_PROMPT_ID;
  return DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId].some((tool) => {
    return tool.name === ADD_DASHBOARD_BLOCK_TOOL.name;
  });
}

/**
 * Whether this ask lists the dashboard tool: the prompt version serves it,
 * and the caller has not held it back for this turn.
 */
function _offersDashboardTool(
  options: Readonly<CreateDataAgentOptions>,
): boolean {
  return (
    _servesDashboardTool(options) &&
    (options.shouldOfferDashboardTool?.() ?? true)
  );
}

/**
 * The built-in tools: the query tools for the query style, `ask_user`, and
 * `add_dashboard_block` and `describe_columns` when the prompt version
 * serves them and this ask can use them, so the browser never offers a tool
 * the proxy would refuse.
 */
function _createBuiltInTools({
  options,
  aliases,
  state,
}: Readonly<{
  options: Readonly<CreateDataAgentOptions>;
  aliases: readonly SqlTableAlias.T[];
  state: DataAgentRunState;
}>): DataAgentTool[] {
  const { host, datasets, previewRowCount } = options;
  const queryContext = { host, aliases, state, previewRowCount };
  const promptId = options.promptId ?? DATA_AGENT_PROMPT_ID;
  const askUser = createAskUserTool({ host, state });
  const dashboardTools = _offersDashboardTool(options)
    ? [createAddDashboardBlockTool({ context: queryContext, promptId })]
    : [];
  if (options.queryTools === "plan") {
    return [
      createPlanQueryTool(queryContext, datasets),
      createRunQueryTool(queryContext),
      askUser,
      ...dashboardTools,
    ];
  }
  const lookupContext = { host, aliases, datasets, state };
  return [
    createRunQueryTool(queryContext),
    createLookupValuesTool(lookupContext),
    askUser,
    ...dashboardTools,
    ...createOfferedDescribeColumnsTools({ ...lookupContext, promptId }),
  ];
}

/**
 * The agent's tools: the built-in tools, then one tool per installed plugin
 * AI tool, in the order the proxy lists them. The offline agent (`plan`)
 * gets no plugin tools, and neither does an agent with no way to run them.
 */
export function createDataAgentToolList(
  options: Readonly<CreateDataAgentOptions>,
  aliases: readonly SqlTableAlias.T[],
  state: DataAgentRunState,
): DataAgentTool[] {
  const builtInTools = _createBuiltInTools({ options, aliases, state });
  const { runPluginAiTool, getPluginAiTools = _getNoPluginAiTools } = options;
  if (options.queryTools === "plan" || runPluginAiTool === undefined) {
    return builtInTools;
  }
  const pluginTools = getPluginAiTools().map((declaration) => {
    return createPluginAiTool({ declaration, runPluginAiTool });
  });
  return [...builtInTools, ...pluginTools];
}

function _blockAfterTerminalMapOutcome(
  state: DataAgentRunState,
): { block: true; reason: string; terminate: true } | undefined {
  if (state.isStaleRun) {
    return {
      block: true,
      reason: "Turn is stale; skipped remaining tool calls.",
      terminate: true,
    };
  }
  if (
    state.mapNetworkError ||
    state.mapUnavailable ||
    state.dashboardBlock?.mapPlacement !== undefined
  ) {
    return {
      block: true,
      reason: "Map tool call already ended this turn.",
      terminate: true,
    };
  }
  return undefined;
}

/** Ends the answer once it is complete, stopped, or out of model calls. */
function _finishTurn({
  state,
  turnCounter,
  signal,
}: Readonly<{
  state: DataAgentRunState;
  turnCounter: { turns: number; wasAborted: boolean };
  signal: AbortSignal | undefined;
}>): { action: "end" } | undefined {
  turnCounter.turns += 1;
  if (signal?.aborted) {
    turnCounter.wasAborted = true;
  }
  const shouldEnd =
    state.shouldEndRun || turnCounter.turns >= MAX_MODEL_TURNS_PER_ANSWER;
  // Pi asks the model again after a stopped tool call. A hosted request
  // would fail at once, but a model on the device would answer in full.
  return signal?.aborted || shouldEnd ? { action: "end" } : undefined;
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
  turnCounter: { turns: number; wasAborted: boolean };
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
    transformContext: async (messages) => {
      return hideWithdrawnLabels({
        messages,
        describedColumns: state.describedColumns,
        isColumnShared: options.host.isColumnShared,
      });
    },
    beforeToolCall: () => {
      return Promise.resolve(_blockAfterTerminalMapOutcome(state));
    },
    prepareNextTurn: () => {
      return state.needsEscalation && escalation
        ? { model: escalation.model, thinkingLevel: escalation.thinkingLevel }
        : undefined;
    },
    finishTurn: (_turn, signal) => {
      return _finishTurn({ state, turnCounter, signal });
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

/**
 * Creates the Pi-based data agent for one conversation: three tools (run a
 * query, look up stored values, ask the user), `add_dashboard_block` when
 * its prompt version serves it, `describe_columns` when the host can also
 * run it, and the installed plugin AI tools, rebuilt on every `ask`, a
 * cache-friendly system prompt, and a model policy that escalates to a
 * stronger model only when a query fails or comes back empty. A label list
 * the user stops sharing is left out of every later model request.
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
    ask: async ({ message, signal }) => {
      signal?.throwIfAborted();
      Object.assign(state, beginDataAgentRun(state, message));
      turnCounter.turns = 0;
      turnCounter.wasAborted = false;
      agent.state.tools = createDataAgentToolList(options, aliases, state);
      agent.state.model = options.policy.primary.model;
      agent.state.thinkingLevel = options.policy.primary.thinkingLevel;
      const usageTracker = _subscribeAgentUsage(agent);
      const onAbort = (): void => {
        turnCounter.wasAborted = true;
        agent.abort();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        signal?.throwIfAborted();
        await agent.prompt(message);
      } finally {
        signal?.removeEventListener("abort", onAbort);
        usageTracker.unsubscribe();
      }
      const run = { state, ...usageTracker.read() };
      if (signal?.aborted || turnCounter.wasAborted) {
        return { text: "", ...run };
      }
      _throwIfModelCallFailed(agent.state.messages);
      return _buildReply({ messages: agent.state.messages, run });
    },
  };
}
