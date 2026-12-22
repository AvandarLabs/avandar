import { MAX_QUERY_RUNS_PER_ANSWER } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentReplyFailure } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { Agent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";

function _findLastAssistant(
  messages: Agent["state"]["messages"],
): AssistantMessage | undefined {
  return [...messages]
    .reverse()
    .find((message) => {return message.role === "assistant"}) as
    | AssistantMessage
    | undefined;
}

/** Whether the answer ended on a chart whose query cap ran out. */
function _endedOnFailedChart(state: DataAgentRunState): boolean {
  return (
    state.dashboardChartAttempted === true &&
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
  _messages: Agent["state"]["messages"],
  state: DataAgentRunState,
): DataAgentReplyFailure | undefined {
  return _endedOnFailedChart(state) ? "chart_not_built" : undefined;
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
    _endedOnFailedChart(state)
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
    .flatMap((block) => {
      return block.type === "text" ? [block.text] : [];
    })
    .join("\n")
    .trim();
  return text || state.lastQuery?.summary || "";
}
