import { isMapDashboardBlockInput } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { ADD_DASHBOARD_BLOCK_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { MAX_QUERY_RUNS_PER_ANSWER } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentReplyFailure } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { Agent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";

function _findLastAssistantIndex(messages: Agent["state"]["messages"]): number {
  return messages.reduce((lastIndex, message, index) => {
    return message.role === "assistant" ? index : lastIndex;
  }, -1);
}

function _findLastAssistant(
  messages: Agent["state"]["messages"],
): AssistantMessage | undefined {
  const index = _findLastAssistantIndex(messages);
  return index >= 0 ? (messages[index] as AssistantMessage) : undefined;
}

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

function _hasFailedMapToolCall({
  messages,
  state,
}: Readonly<{
  messages: Agent["state"]["messages"];
  state: DataAgentRunState;
}>): boolean {
  if (state.mapUnavailable) {
    return true;
  }
  if (state.dashboardBlock) {
    return false;
  }
  const lastAssistantIndex = _findLastAssistantIndex(messages);
  if (lastAssistantIndex < 0) {
    return false;
  }
  const assistant = messages[lastAssistantIndex] as AssistantMessage;
  const mapCallIds = new Set(
    assistant.content.flatMap((block) => {
      if (
        block.type !== "toolCall" ||
        block.name !== ADD_DASHBOARD_BLOCK_TOOL.name
      ) {
        return [];
      }
      const rawBlock = (block.arguments as { block?: unknown })?.block;
      return isMapDashboardBlockInput(rawBlock) ? [block.id] : [];
    }),
  );
  if (mapCallIds.size === 0) {
    return false;
  }
  return messages.slice(lastAssistantIndex + 1).some((message) => {
    return (
      message.role === "toolResult" &&
      mapCallIds.has(message.toolCallId) &&
      message.isError === true
    );
  });
}

/**
 * Why the answer has no text of its own, if it does not: a Map placement
 * failed or was rejected, or a dashboard chart's query cap ran out. Called by
 * `createDataAgent`.
 */
export function getDataAgentReplyFailure(
  messages: Agent["state"]["messages"],
  state: DataAgentRunState,
): DataAgentReplyFailure | undefined {
  if (_hasFailedMapToolCall({ messages, state })) {
    return "map_unavailable";
  }
  return _endedOnFailedChart({
    lastToolNames: _toolNamesOfLastAssistant(messages),
    state,
  })
    ? "chart_not_built"
    : undefined;
}

/**
 * The reply to show after one Pi agent ask. Suppresses pre-tool narration when
 * a query, chart, or Map tool call ended the turn or failed. Called by
 * `createDataAgent`.
 */
export function getDataAgentReplyText(
  messages: Agent["state"]["messages"],
  state: DataAgentRunState,
): string {
  const lastToolNames = _toolNamesOfLastAssistant(messages);
  const endedOnToolCall = lastToolNames.length > 0;
  if (_hasFailedMapToolCall({ messages, state })) {
    return "";
  }
  if (endedOnToolCall && state.dashboardBlock) {
    return state.dashboardBlock.mapPlacement ? "" : state.dashboardBlock.summary;
  }
  if (_endedOnFailedChart({ lastToolNames, state })) {
    return "";
  }
  if (endedOnToolCall && state.lastQuery?.outcome.kind === "rows") {
    return state.lastQuery.summary;
  }
  const text = (_findLastAssistant(messages)?.content ?? [])
    .flatMap((block) => {
      return block.type === "text" ? [block.text] : [];
    })
    .join("\n")
    .trim();
  return text || state.lastQuery?.summary || "";
}
