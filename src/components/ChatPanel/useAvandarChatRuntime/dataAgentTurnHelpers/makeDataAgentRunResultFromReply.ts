import { matchLiteral } from "@avandar/utils";
import { match, P } from "ts-pattern";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { dashboardEditCopy } from "@/components/ChatPanel/copy/dashboardEditCopy";
import { makeModelTextFromDashboardEditOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditMaskHelpers";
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
  return match(outcome)
    .returnType<Parameters<typeof dashboardEditCopy>[0] | undefined>()
    .with({ kind: "added_to_editor" }, ({ fallback }) => {
      return {
        kind,
        title,
        outcome: fallback ? "fallback" : "applied",
      };
    })
    .with({ kind: "card_shown" }, () => {
      return { kind, title, outcome: "pending" };
    })
    .with({ kind: "unchanged" }, () => {
      return { kind, title, outcome: "unchanged" };
    })
    .with({ kind: "stale" }, () => {
      return { kind, title, outcome: "failed" };
    })
    .with(
      {
        kind: P.union(
          "open_dashboard",
          "no_current",
          "not_found",
          "unavailable",
          "invalid",
        ),
      },
      () => {
        return undefined;
      },
    )
    .exhaustive();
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
        outcome: matchLiteral(reply.state.lastQuery.outcome.kind, {
          rows: "skipped",
          empty: "skipped_empty",
          failed: "skipped_failed",
        } as const),
      }),
    };
  }
  return copyOptions
    ? {
        text: dashboardEditCopy(copyOptions),
        ...(copyOptions.kind === "rename"
          ? { modelText: makeModelTextFromDashboardEditOutcome(copyOptions) }
          : {}),
      }
    : { text: reply.text };
}

type DataAgentRunResultOptions = {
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
export function makeDataAgentRunResultFromReply(
  options: Readonly<DataAgentRunResultOptions>,
): ChatModelRunResult {
  return _toRunResult({ ...options, reply: _replyTextOf(options) });
}
