import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { BAD_REQUEST } from "@sbfn/_shared/httpCodes.ts";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt.ts";
import {
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  PLUGIN_TOOL_PROMPT_IDS,
} from "$/agent/dataAgent/dataAgentTools.ts";
import { makeDataAgentToolsFromPluginAiTools } from "$/agent/dataAgent/makeDataAgentToolsFromPluginAiTools.ts";
import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen.ts";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types.ts";
import type { Context, Message } from "@earendil-works/pi-ai";

const CONVERSATION_ROLES = new Set(["user", "assistant", "toolResult"]);

type ClientMessage = { role?: unknown; content?: unknown; toolName?: unknown };

function _assertKnownTool({
  name,
  toolNames,
}: {
  name: unknown;
  toolNames: ReadonlySet<string>;
}): void {
  if (typeof name !== "string" || !toolNames.has(name)) {
    throw new AvaHTTPError(
      `The data agent has no tool "${String(name)}"`,
      BAD_REQUEST,
    );
  }
}

/** Throws for a tool call or result naming a tool the agent was not given. */
function _assertKnownTools({
  message,
  toolNames,
}: {
  message: ClientMessage;
  toolNames: ReadonlySet<string>;
}): void {
  if (message.role === "toolResult") {
    _assertKnownTool({ name: message.toolName, toolNames });
  }
  if (message.role === "assistant" && Array.isArray(message.content)) {
    (message.content as ClientMessage[]).forEach((block) => {
      const toolCall = block as { type?: unknown; name?: unknown };
      if (toolCall.type === "toolCall") {
        _assertKnownTool({ name: toolCall.name, toolNames });
      }
    });
  }
}

/** The browser's user, assistant, and tool-result messages. */
function _getConversationMessages(
  clientMessages: readonly unknown[],
): ClientMessage[] {
  return clientMessages.filter((message) => {
    const role = (message as ClientMessage).role;
    return typeof role === "string" && CONVERSATION_ROLES.has(role);
  }) as ClientMessage[];
}

/** The inputs that build the proxy context for one agent request. */
type BuildDataAgentProxyContextOptions = {
  clientMessages: readonly unknown[];
  datasets: readonly DataAgentDataset[];
  today: string;
  promptId: DataAgentPromptId;
  pluginTools: readonly PluginAiToolDeclaration[];
  conversationDatasetIds?: readonly string[];
  /** Server-loaded saved map metadata, formatted only for prompts that
   * describe saved maps. */
  dashboardMaps?: DashboardMapContext;
};

/**
 * The request the agent proxy sends to the model: the server's own system
 * prompt (built from the workspace's datasets) and tool list, and only the
 * conversation from the browser. Any system message the browser sends is
 * dropped, so a caller cannot replace the prompt or add tools. A tool call
 * or result is refused unless it names a tool offered now or one a bundled
 * plugin declares. The tools are the built-in tools the prompt version
 * serves (`DATA_AGENT_TOOLS_BY_PROMPT_ID`) followed by `pluginTools`, the
 * plugin tools active in the workspace, which only a prompt version in
 * `PLUGIN_TOOL_PROMPT_IDS` is offered.
 *
 * `conversationDatasetIds` are the datasets the browser's conversation
 * started with, which fix the prompt's table aliases. They only pick from
 * `datasets`, so an id the caller cannot read adds nothing to the prompt.
 * Without them, aliases follow all of `datasets`.
 */
export function buildDataAgentProxyContext(
  options: Readonly<BuildDataAgentProxyContextOptions>,
): Context {
  const pluginTools = PLUGIN_TOOL_PROMPT_IDS.includes(options.promptId)
    ? options.pluginTools
    : [];
  const tools = [
    ...DATA_AGENT_TOOLS_BY_PROMPT_ID[options.promptId],
    ...makeDataAgentToolsFromPluginAiTools(pluginTools),
  ].map((tool) => {
    return {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    };
  });
  // A bundled plugin tool stays allowed in the history after it stops being
  // offered, as when an admin disables its plugin mid-conversation.
  const toolNames = new Set(
    [...tools, ...PLUGIN_AI_TOOLS].map((tool) => {
      return tool.name;
    }),
  );
  const messages = _getConversationMessages(options.clientMessages);
  messages.forEach((message) => {
    _assertKnownTools({ message, toolNames });
  });
  return {
    systemPrompt: buildDataAgentSystemPrompt({
      datasets: options.datasets,
      today: options.today,
      promptId: options.promptId,
      conversationDatasetIds: options.conversationDatasetIds,
      dashboardMaps: options.dashboardMaps,
    }),
    tools,
    messages: messages as Message[],
  };
}
