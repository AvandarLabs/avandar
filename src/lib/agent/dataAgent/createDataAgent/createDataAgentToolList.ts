import { isDefined, propEq } from "@avandar/utils";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  RENAME_DASHBOARD_TOOL,
} from "$/agent/dataAgent/dashboardAgentTools";
import {
  DATA_AGENT_PROMPT_ID,
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  PLUGIN_TOOL_PROMPT_IDS,
} from "$/agent/dataAgent/dataAgentTools";
import { createAskUserTool } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createPlanQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/planQueryTool";
import { createRenameDashboardTool } from "@/lib/agent/dataAgent/createDataAgentTools/renameDashboardTool/renameDashboardTool";
import { createRunQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { CreateDataAgentOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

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
  | ReturnType<typeof createRenameDashboardTool>
  | ReturnType<typeof createPluginAiTool>;

function _createDashboardTools(options: {
  agentOptions: Readonly<CreateDataAgentOptions>;
  queryContext: QueryToolContext;
}): DataAgentTool[] {
  const { agentOptions, queryContext } = options;
  if (!(agentOptions.shouldOfferDashboardTool?.() ?? true)) {
    return [];
  }
  const promptId = agentOptions.promptId ?? DATA_AGENT_PROMPT_ID;
  const specs = DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId];
  const canAddBlocks = specs.some(
    propEq("name", ADD_DASHBOARD_BLOCK_TOOL.name),
  );
  const addTool = canAddBlocks
    ? createAddDashboardBlockTool({ context: queryContext, promptId })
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
