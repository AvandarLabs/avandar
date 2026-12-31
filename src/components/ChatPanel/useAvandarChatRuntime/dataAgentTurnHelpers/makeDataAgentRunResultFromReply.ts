import { matchLiteral } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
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

type AgentReply = Awaited<
  ReturnType<DataAgentConversation["dataAgent"]["ask"]>
>;

/** Why a saved map did not reach a dashboard, in the user's language. */
function _mapFailureTextOf(
  options: Readonly<{
    reply: AgentReply;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): string | undefined {
  const { reply, turn } = options;
  if (reply.failure === "map_network_error" || reply.state?.mapNetworkError) {
    return i18n._(
      msg`Could not verify access to this map right now. Check your connection and try again.`,
    );
  }
  if (reply.failure === "map_no_current") {
    return i18n._(
      msg`Open a dashboard or name which dashboard you want to add this map to.`,
    );
  }
  if (reply.failure === "map_target_unavailable") {
    return i18n._(
      msg`Could not find an editable dashboard to add this map to. Open a dashboard or name one you can edit.`,
    );
  }
  if (reply.failure === "map_unavailable" || reply.state?.mapUnavailable) {
    return turn.isOffline
      ? i18n._(
          msg`Saved maps cannot be added while offline. Reconnect to discover or add saved maps.`,
        )
      : i18n._(msg`That map is no longer available in this workspace.`);
  }
  return undefined;
}

/**
 * What a saved map's turn tells the user. Undefined for a map that landed
 * somewhere other than where it was asked to go: every kind of block shares
 * the copy that says so.
 */
function _mapReplyTextOf(
  options: Readonly<{
    reply: AgentReply;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): string | undefined {
  const { reply } = options;
  const mapPlacement = reply.state?.dashboardBlock?.mapPlacement;
  if (!mapPlacement) {
    return _mapFailureTextOf(options);
  }
  if (mapPlacement === "card_shown") {
    return i18n._(
      msg`Ready to add the map to your dashboard. Confirm the card below to save it.`,
    );
  }
  const outcome = reply.state?.dashboardAction?.outcome;
  return outcome?.kind === "added_to_editor" && outcome.fallback
    ? undefined
    : i18n._(
        msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`,
      );
}

function _dashboardActionCopyOptions(
  reply: AgentReply,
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
          "map_unavailable",
          "network_error",
        ),
      },
      () => {
        return undefined;
      },
    )
    .exhaustive();
}

function _replyTextOf(options: {
  reply: AgentReply;
  turn: Readonly<DataAgentTurnOptions>;
}): AgentReplyText {
  const { reply, turn } = options;
  const mapReplyText = _mapReplyTextOf(options);
  if (mapReplyText !== undefined) {
    return { text: mapReplyText };
  }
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
  reply: AgentReply;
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
