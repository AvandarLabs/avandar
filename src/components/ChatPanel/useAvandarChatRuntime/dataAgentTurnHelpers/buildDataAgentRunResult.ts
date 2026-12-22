import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import {
  dashboardEditCopy,
  dashboardEditModelText,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { ChatModelRunResult } from "@assistant-ui/react";

type AgentReplyText = { text: string; modelText?: string };

function _toRunResult(
  options: Readonly<{
    /** The display sentence and any separate title-less model text. */
    reply: AgentReplyText;
    inputs: AgentTurnInputs | undefined;
    results: readonly AgentQueryResultData[];
    dashboardCards: readonly AgentDashboardBlockData[];
  }>,
): ChatModelRunResult {
  const { reply, inputs } = options;
  const modelText = reply.modelText ?? reply.text;
  const shownText = inputs?.unmaskReplyText?.(reply.text) ?? reply.text;
  return {
    content: [
      { type: "text", text: shownText },
      ...options.results.map(AgentQueryResult.toDataPart),
      ...options.dashboardCards.map(AgentDashboardBlock.toDataPart),
    ],
    ...(reply.modelText === undefined && shownText === modelText
      ? {}
      : { metadata: HostedAnswerText.toMetadata(modelText) }),
  };
}

function _dashboardActionCopyOptions(
  reply: Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>,
): Parameters<typeof dashboardEditCopy>[0] | undefined {
  const action = reply.state?.dashboardAction;
  if (!action) {
    return undefined;
  }
  const { kind, outcome, title } = action;
  if (outcome.kind === "added_to_editor") {
    return {
      kind,
      title,
      outcome: outcome.fallback ? "fallback" : "applied",
    };
  }
  if (outcome.kind === "card_shown") {
    return { kind, title, outcome: "pending" };
  }
  if (outcome.kind === "unchanged") {
    return { kind, title, outcome: "unchanged" };
  }
  if (outcome.kind === "stale") {
    return { kind, title, outcome: "failed" };
  }
  return undefined;
}

function _replyTextOf(options: {
  reply: Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>;
  turn: Readonly<DataAgentTurnOptions>;
}): AgentReplyText {
  const { reply, turn } = options;
  if (reply.failure === "chart_not_built") {
    return { text: turn.copy.chartNotBuilt };
  }
  const copyOptions = _dashboardActionCopyOptions(reply);
  if (
    !copyOptions &&
    !reply.state?.isWaitingForUser &&
    reply.state?.skippedDashboardAction &&
    reply.state.lastQuery
  ) {
    return {
      text: dashboardEditCopy({
        kind: reply.state.skippedDashboardAction,
        outcome:
          reply.state.lastQuery.outcome.kind === "rows"
            ? "skipped"
            : reply.state.lastQuery.outcome.kind === "empty"
              ? "skipped_empty"
              : "skipped_failed",
      }),
    };
  }
  return copyOptions
    ? {
        text: dashboardEditCopy(copyOptions),
        ...(copyOptions.kind === "rename"
          ? { modelText: dashboardEditModelText(copyOptions) }
          : {}),
      }
    : { text: reply.text };
}

type BuildDataAgentRunResultOptions = {
  reply: Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>;
  turn: Readonly<DataAgentTurnOptions>;
  inputs: AgentTurnInputs | undefined;
  results: readonly AgentQueryResultData[];
  dashboardCards: readonly AgentDashboardBlockData[];
};

/**
 * Builds reply display content and model-safe metadata for the result returned
 * by `askConversationDataAgent`.
 */
export function buildDataAgentRunResult(
  options: BuildDataAgentRunResultOptions,
): ChatModelRunResult {
  return _toRunResult({ ...options, reply: _replyTextOf(options) });
}
