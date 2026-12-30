import { isDefined, propEq } from "@avandar/utils";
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
import {
  getDataAgentReplyFailure,
  getDataAgentReplyText,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/addDashboardBlockTool";

export {
  getDataAgentReplyFailure,
  getDataAgentReplyText,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import { createAskUserTool } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import { createPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createPlanQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/planQueryTool";
import { createRenameDashboardTool } from "@/lib/agent/dataAgent/createDataAgentTools/renameDashboardTool/renameDashboardTool";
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
  const addSpec = specs.find(propEq("name", ADD_DASHBOARD_BLOCK_TOOL.name));
  const spec =
    addSpec === ADD_DASHBOARD_BLOCK_TOOL
      ? ADD_DASHBOARD_BLOCK_TOOL
      : ADD_DASHBOARD_BLOCK_V7_TOOL;
  const addTool = addSpec
    ? createAddDashboardBlockTool(queryContext, spec)
    : undefined;
  const hasRename = specs.some(propEq("name", RENAME_DASHBOARD_TOOL.name));
  const renameTool = hasRename
    ? createRenameDashboardTool(queryContext)
    : undefined;
  return [addTool, renameTool].filter(isDefined);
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

function _trackUsage(agent: Agent) {
  const run = { usage: EMPTY_USAGE, modelIds: [] as string[] };
  const unsubscribe = agent.subscribe((event: AgentEvent) => {
    if (event.type === "message_end" && event.message.role === "assistant") {
      run.usage = _addUsage({ total: run.usage, usage: event.message.usage });
      run.modelIds.push(event.message.model);
    }
  });
  return { run, unsubscribe };
}

type CreateAskOptions = {
  options: Readonly<CreateDataAgentOptions>;
  agent: Agent;
  state: DataAgentRunState;
  turnCounter: { turns: number };
  aliases: ReturnType<typeof SqlTableAlias.fromSchema>;
};

function _createAsk({
  options,
  agent,
  state,
  turnCounter,
  aliases,
}: CreateAskOptions): DataAgent["ask"] {
  return async (message, askOptions) => {
    if (askOptions?.signal?.aborted) {
      throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    }
    const transcriptLength = agent.state.messages.length;
    const userTextsLength = state.userTexts.length;
    Object.assign(
      state,
      beginDataAgentRun({
        previous: state,
        message,
        latestQuestion: askOptions?.latestQuestion,
      }),
    );
    turnCounter.turns = 0;
    agent.state.tools = createDataAgentToolList(options, aliases, state);
    agent.state.model = options.policy.primary.model;
    agent.state.thinkingLevel = options.policy.primary.thinkingLevel;
    const { run, unsubscribe } = _trackUsage(agent);
    try {
      await agent.prompt(message);
      _throwIfModelCallFailed({ messages: agent.state.messages, state });
      return _buildReply({
        messages: agent.state.messages,
        run: { state, ...run },
      });
    } finally {
      unsubscribe();
      if (askOptions?.signal?.aborted) {
        agent.state.messages.length = transcriptLength;
        state.userTexts.length = userTextsLength;
      }
    }
  };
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
    ask: _createAsk({ options, agent, state, turnCounter, aliases }),
  };
}
