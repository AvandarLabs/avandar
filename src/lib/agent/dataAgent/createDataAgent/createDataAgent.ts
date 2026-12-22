import { Agent } from "@earendil-works/pi-agent-core";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_V7_TOOL,
  DATA_AGENT_PROMPT_ID,
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  PLUGIN_TOOL_PROMPT_IDS,
  RENAME_DASHBOARD_TOOL,
} from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/addDashboardBlockTool";
import { createAskUserTool } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import { createPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createPlanQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/planQueryTool";
import { createRenameDashboardTool } from "@/lib/agent/dataAgent/createDataAgentTools/renameDashboardTool";
import {
  createRunQueryTool,
  MAX_QUERY_RUNS_PER_ANSWER,
} from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import {
  beginDataAgentRun,
  createDataAgentRunState,
} from "@/lib/agent/dataAgent/DataAgentRunState";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type {
  CreateDataAgentOptions,
  DataAgent,
  DataAgentReply,
  DataAgentReplyFailure,
  DataAgentUsage,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentEvent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";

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

/** Whether the answer ended on a chart whose query cap ran out. */
function _endedOnFailedChart({
  lastToolNames,
  state,
}: Readonly<{
  lastToolNames: readonly string[];
  state: DataAgentRunState;
}>): boolean {
  return (
    lastToolNames.includes(ADD_DASHBOARD_BLOCK_TOOL.name) &&
    !state.dashboardBlock &&
    !state.dashboardAction &&
    state.queryRuns >= MAX_QUERY_RUNS_PER_ANSWER
  );
}

function _toolNamesOfLastAssistant(
  messages: Agent["state"]["messages"],
): string[] {
  return (_findLastAssistant(messages)?.content ?? []).flatMap((block) => {
    return block.type === "toolCall" ? [block.name] : [];
  });
}

/**
 * Why the answer has no text of its own, if it does not: its dashboard
 * chart could not be built because the query cap ran out. Read with
 * `getDataAgentReplyText` for every answer, so the code that shows the
 * reply can write the failure's words in the user's language.
 */
export function getDataAgentReplyFailure(
  messages: Agent["state"]["messages"],
  state: DataAgentRunState,
): DataAgentReplyFailure | undefined {
  return _endedOnFailedChart({
    lastToolNames: _toolNamesOfLastAssistant(messages),
    state,
  })
    ? "chart_not_built"
    : undefined;
}

/**
 * The reply to show: empty on deferred cards or failed charts, tool summary on
 * dashboard blocks or query rows, else assistant text.
 */
export function getDataAgentReplyText(
  messages: Agent["state"]["messages"],
  state: DataAgentRunState,
): string {
  const lastToolNames = _toolNamesOfLastAssistant(messages);
  const endedOnToolCall = lastToolNames.length > 0;
  if (
    (endedOnToolCall && state.isWaitingForUser) ||
    _endedOnFailedChart({ lastToolNames, state })
  ) {
    return "";
  }
  if (endedOnToolCall && state.dashboardBlock) {
    return state.dashboardBlock.summary;
  }
  if (endedOnToolCall && state.lastQuery?.outcome.kind === "rows") {
    return state.lastQuery.summary;
  }
  const text = (_findLastAssistant(messages)?.content ?? [])
    .flatMap((block) => {return (block.type === "text" ? [block.text] : [])})
    .join("\n")
    .trim();
  return text || state.lastQuery?.summary || "";
}

function _buildReply({
  messages,
  run,
}: Readonly<{
  messages: Agent["state"]["messages"];
  run: Pick<DataAgentReply, "state" | "usage" | "modelIds">;
}>): DataAgentReply {
  return {
    text: getDataAgentReplyText(messages, run.state),
    failure: getDataAgentReplyFailure(messages, run.state),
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
  | ReturnType<
      typeof createAddDashboardBlockTool<typeof ADD_DASHBOARD_BLOCK_TOOL>
    >
  | ReturnType<
      typeof createAddDashboardBlockTool<typeof ADD_DASHBOARD_BLOCK_V7_TOOL>
    >
  | ReturnType<typeof createRenameDashboardTool>
  | ReturnType<typeof createPluginAiTool>;

function _createDashboardTools(options: {
  agentOptions: Readonly<CreateDataAgentOptions>;
  queryContext: Parameters<typeof createAddDashboardBlockTool>[0];
}): DataAgentTool[] {
  const { agentOptions, queryContext } = options;
  if (!(agentOptions.shouldOfferDashboardTool?.() ?? true)) {
    return [];
  }
  const promptId = agentOptions.promptId ?? DATA_AGENT_PROMPT_ID;
  const specs = DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId];
  const tools: DataAgentTool[] = [];
  const addSpec = specs.find((t) => {
    return t.name === ADD_DASHBOARD_BLOCK_TOOL.name;
  });
  if (addSpec) {
    const spec =
      addSpec === ADD_DASHBOARD_BLOCK_TOOL
        ? ADD_DASHBOARD_BLOCK_TOOL
        : ADD_DASHBOARD_BLOCK_V7_TOOL;
    tools.push(createAddDashboardBlockTool(queryContext, spec));
  }
  const hasRename = specs.some((t) => {
    return t.name === RENAME_DASHBOARD_TOOL.name;
  });
  if (hasRename) {
    tools.push(createRenameDashboardTool(queryContext));
  }
  return tools;
}

/**
 * The built-in tools: the query tools for the query style, `ask_user`, and
 * the dashboard tools served by the prompt version when the caller offers
 * them for this ask, so the browser never offers a tool the proxy would refuse.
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
  const queryContext = {
    host: options.host,
    aliases,
    state,
    previewRowCount: options.previewRowCount,
  };
  const askUser = createAskUserTool({ host: options.host, state });
  const dashboardTools = _createDashboardTools({
    agentOptions: options,
    queryContext,
  });
  const queryTools =
    options.queryTools === "plan"
      ? [
          createPlanQueryTool(queryContext, options.datasets),
          createRunQueryTool(queryContext),
        ]
      : [
          createRunQueryTool(queryContext),
          createLookupValuesTool({
            host: options.host,
            aliases,
            datasets: options.datasets,
            state,
          }),
        ];
  return [...queryTools, askUser, ...dashboardTools];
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
  const promptId = options.promptId ?? DATA_AGENT_PROMPT_ID;
  const { runPluginAiTool, getPluginAiTools = _getNoPluginAiTools } = options;
  if (
    options.queryTools === "plan" ||
    runPluginAiTool === undefined ||
    !PLUGIN_TOOL_PROMPT_IDS.includes(promptId)
  ) {
    return builtInTools;
  }
  const pluginTools = getPluginAiTools().map((declaration) => {
    return createPluginAiTool({ declaration, runPluginAiTool });
  });
  return [...builtInTools, ...pluginTools];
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
  turnCounter: { turns: number };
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
    prepareNextTurn: () => {
      return state.needsEscalation && escalation
        ? { model: escalation.model, thinkingLevel: escalation.thinkingLevel }
        : undefined;
    },
    finishTurn: () => {
      turnCounter.turns += 1;
      const shouldEnd =
        state.hasTerminatedTurn ||
        Boolean(state.dashboardAction) ||
        turnCounter.turns >= MAX_MODEL_TURNS_PER_ANSWER;
      return shouldEnd ? { action: "end" } : undefined;
    },
  });
}

/**
 * Creates the Pi-based data agent for one conversation: three tools (run a
 * query, look up stored values, ask the user), `add_dashboard_block` when
 * its prompt version serves it, and the installed plugin AI tools, rebuilt
 * on every `ask`, a cache-friendly system prompt, and a
 * model policy that escalates to a stronger model only when a
 * query fails or comes back empty. `ask` rejects when a model call fails,
 * so callers can show the error or offer another way to answer.
 */
export function createDataAgent(
  options: Readonly<CreateDataAgentOptions>,
): DataAgent {
  const state = createDataAgentRunState();
  const turnCounter = { turns: 0 };
  const aliases = SqlTableAlias.fromSchema({ datasets: options.datasets });
  const agent = _createAgent({ options, aliases, state, turnCounter });
  return {
    agent,
    ask: async (message, askOptions) => {
      if (askOptions?.signal?.aborted) {
        throw Object.assign(new Error("Aborted"), { name: "AbortError" });
      }
      const transcriptLength = agent.state.messages.length;
      const userTextsLength = state.userTexts.length;
      Object.assign(state, beginDataAgentRun(state, message, askOptions?.latestQuestion));
      turnCounter.turns = 0;
      agent.state.tools = createDataAgentToolList(options, aliases, state);
      agent.state.model = options.policy.primary.model;
      agent.state.thinkingLevel = options.policy.primary.thinkingLevel;
      let usage: DataAgentUsage = EMPTY_USAGE;
      const modelIds: string[] = [];
      const unsubscribe = agent.subscribe((event: AgentEvent) => {
        if (event.type === "message_end" && event.message.role === "assistant") {
          usage = _addUsage({ total: usage, usage: event.message.usage });
          modelIds.push(event.message.model);
        }
      });
      try {
        await agent.prompt(message);
        _throwIfModelCallFailed({ messages: agent.state.messages, state });
        return _buildReply({
          messages: agent.state.messages,
          run: { state, usage, modelIds },
        });
      } finally {
        unsubscribe();
        if (askOptions?.signal?.aborted) {
          agent.state.messages.length = transcriptLength;
          state.userTexts.length = userTextsLength;
        }
      }
    },
  };
}
