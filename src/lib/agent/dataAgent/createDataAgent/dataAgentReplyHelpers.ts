import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { ADD_DASHBOARD_BLOCK_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { nameCountedLabels } from "@/lib/agent/dataAgent/columnLabels/nameCountedLabels/nameCountedLabels";
import { MAX_QUERY_RUNS_PER_ANSWER } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentReplyFailure } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { Agent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";

type MapToolClassification =
  | "map_unavailable"
  | "map_network_error"
  | "map_no_current"
  | "map_target_unavailable"
  | "stale"
  | "aborted_map_call";

function _findLastAssistantIndex(messages: Agent["state"]["messages"]): number {
  return messages.reduce((lastIndex, message, index) => {
    return message.role === "assistant" ? index : lastIndex;
  }, -1);
}

function _findLastAssistant(
  messages: Agent["state"]["messages"],
): AssistantMessage | undefined {
  const index = _findLastAssistantIndex(messages);
  const message = index >= 0 ? messages[index] : undefined;
  return message?.role === "assistant" ? message : undefined;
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

function _mapOutcomeToClassification(options: {
  outcome: unknown;
  isError: boolean;
}): MapToolClassification | undefined {
  switch (options.outcome) {
    case "stale":
      return "stale";
    case "network_error":
      return "map_network_error";
    case "map_unavailable":
    case "invalid":
      return "map_unavailable";
    case "no_current":
      return "map_no_current";
    case "not_found":
    case "unavailable":
      return "map_target_unavailable";
    default:
      return options.isError ? "map_unavailable" : undefined;
  }
}

function _collectMapToolCallIds(assistant: AssistantMessage): Set<string> {
  return new Set(
    assistant.content.flatMap((block) => {
      if (
        block.type !== "toolCall" ||
        block.name !== ADD_DASHBOARD_BLOCK_TOOL.name
      ) {
        return [];
      }
      const rawBlock = block.arguments.block;
      return DashboardBlockFields.isMapDashboardBlockInput(rawBlock)
        ? [block.id]
        : [];
    }),
  );
}

function _classifyMapState(
  state: DataAgentRunState,
): MapToolClassification | undefined {
  if (state.isStaleRun) {
    return "stale";
  }
  if (state.mapNetworkError) {
    return "map_network_error";
  }
  return state.mapUnavailable ? "map_unavailable" : undefined;
}

function _getOutcomeFromToolResultDetails(details: unknown): unknown {
  return details !== null &&
    typeof details === "object" &&
    !Array.isArray(details) &&
    "outcome" in details
    ? details.outcome
    : undefined;
}

function _classifyMatchingMapResults(
  matchingResults: Agent["state"]["messages"],
): MapToolClassification | undefined {
  if (matchingResults.length === 0) {
    return "aborted_map_call";
  }
  return matchingResults
    .flatMap((result) => {
      const details = result.role === "toolResult" ? result.details : undefined;
      const classified = _mapOutcomeToClassification({
        outcome: _getOutcomeFromToolResultDetails(details),
        isError: result.role === "toolResult" && result.isError === true,
      });
      return classified ? [classified] : [];
    })
    .at(-1);
}

function _classifyLastMapToolCall({
  messages,
  state,
}: Readonly<{
  messages: Agent["state"]["messages"];
  state: DataAgentRunState;
}>): MapToolClassification | undefined {
  const fromState = _classifyMapState(state);
  if (fromState || state.dashboardBlock) {
    return fromState;
  }
  const lastAssistant = _findLastAssistant(messages);
  if (lastAssistant === undefined) {
    return undefined;
  }
  const lastAssistantIndex = _findLastAssistantIndex(messages);
  const mapCallIds = _collectMapToolCallIds(lastAssistant);
  if (mapCallIds.size === 0) {
    return undefined;
  }
  return _classifyMatchingMapResults(
    messages.slice(lastAssistantIndex + 1).filter((message) => {
      return (
        message.role === "toolResult" && mapCallIds.has(message.toolCallId)
      );
    }),
  );
}

/**
 * Why the answer has no text of its own, if it does not: a Map placement
 * failed, hit a connection error, or ended without an editable target, or a
 * dashboard chart's query cap ran out. Called by `createDataAgent`.
 */
export function getDataAgentReplyFailureFromMessages(
  options: Readonly<{
    messages: Agent["state"]["messages"];
    state: DataAgentRunState;
  }>,
): DataAgentReplyFailure | undefined {
  const { messages, state } = options;
  const mapClassification = _classifyLastMapToolCall({ messages, state });
  if (
    mapClassification === "map_unavailable" ||
    mapClassification === "map_network_error" ||
    mapClassification === "map_no_current" ||
    mapClassification === "map_target_unavailable"
  ) {
    return mapClassification;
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
 * a query, chart, or Map tool call ended the turn or failed. When a query or
 * chart counts only some labels of a shared column, the reply names them all,
 * whether or not the model did. Called by `createDataAgent`.
 */
export function getDataAgentReplyTextFromMessages(
  options: Readonly<{
    messages: Agent["state"]["messages"];
    state: DataAgentRunState;
  }>,
): string {
  const { messages, state } = options;
  const lastToolNames = _toolNamesOfLastAssistant(messages);
  const endedOnToolCall = lastToolNames.length > 0;
  if (_classifyLastMapToolCall({ messages, state }) !== undefined) {
    return "";
  }
  if (endedOnToolCall && state.dashboardBlock) {
    const { mapPlacement, summary, countedColumns = [] } = state.dashboardBlock;
    return mapPlacement
      ? ""
      : nameCountedLabels({ text: summary, columns: countedColumns });
  }
  if (_endedOnFailedChart({ lastToolNames, state })) {
    return "";
  }
  const { summary = "", outcome, countedColumns = [] } = state.lastQuery ?? {};
  if (endedOnToolCall && outcome?.kind === "rows") {
    return nameCountedLabels({ text: summary, columns: countedColumns });
  }
  const text = (_findLastAssistant(messages)?.content ?? [])
    .flatMap((block) => {
      return block.type === "text" ? [block.text] : [];
    })
    .join("\n")
    .trim();
  const reply = text || summary;
  // "Nobody matches" also rests on which labels were counted.
  return outcome?.kind === "empty"
    ? nameCountedLabels({ text: reply, columns: countedColumns })
    : reply;
}
