import { prop } from "@avandar/utils";
import { reviewGeneratedSqlAssumptions } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { ChatRetryContext } from "$/types/chat.types";
import type { OfflineChatPipelineCopy } from "$/types/offlineChat.types";

/** Translated strings the chat adapter interpolates into assistant turns. */
export type ChatRuntimeCopy = OfflineChatPipelineCopy & {
  messageNotSent: string;
  offlineModelRequired: string;
  sqlApprovalRequired: string;
  sqlSignInRequired: string;
  /** The applied SQL's query returned rows. */
  sqlResultsReady: string;
  /** The applied SQL's query succeeded with no rows. */
  sqlResultsEmpty: string;
  /** The applied SQL's query failed. */
  sqlQueryFailed: string;
  /** The SQL was applied but no query outcome was observed. */
  sqlQueryApplied: string;
  /**
   * The model offered a block, such as a heading, that only a dashboard can
   * hold, while the user is in the Data Explorer.
   */
  dashboardOnlyBlock: string;
  /** Localized reply confirming a dashboard block added by a chat turn. */
  formatDashboardBlockAdded: (
    block: NonNullable<ChatResponse.T["dashboardBlock"]>,
  ) => string;
  fallbackTitle: string;
  fallbackMessage: string;
  /** The button that answers the failed message offline. */
  fallbackAction: string;
  contextWindowExceeded: string;
  /** The agent's reply when the proxy refuses the user's role. */
  agentAccessDenied: string;
  /** The agent's reply when a turn fails and cannot be answered offline. */
  agentUnavailable: string;
  /** The agent's reply when a dashboard chart's query kept failing. */
  chartNotBuilt: string;
};

/**
 * Computes a stable key for a `messages` array so we can tell whether
 * an incoming `run()` is a "Try Again" (same messages as the last
 * completed turn) or a fresh user turn. Role and content are enough: the
 * runtime adapter never sees structured metadata that would change
 * without the content also changing.
 */
export function chatMessagesKey(
  messages: readonly ChatClientMessage.T[],
): string {
  return messages
    .map((message) => {
      return `${message.role}\u0001${message.content}`;
    })
    .join("\u0002");
}

/**
 * The four fields of a response that a retry context describes.
 * `ChatResponse.T` has them, and so does the eval's response from today's
 * chat.
 */
export type RetryContextSource = {
  assistantText?: string;
  generatedSql?: { sql: string };
  clarification?: { question: string };
  dashboardBlock?: { kind: string };
  dashboardAction?: string;
};

/**
 * Maps a previously-returned response (any `RetryContextSource`, such as a
 * `ChatResponse.T`) to the compact retry context shape the backend wants.
 * Returns `undefined` when the previous turn produced nothing worth telling
 * the model about.
 */
export function buildRetryContext(
  response: Readonly<RetryContextSource>,
): ChatRetryContext | undefined {
  const retryContext: ChatRetryContext = {
    ...(response.assistantText?.trim()
      ? { priorAssistantText: response.assistantText.slice(0, 2000) }
      : {}),
    ...(response.generatedSql?.sql
      ? { priorGeneratedSql: response.generatedSql.sql.slice(0, 8000) }
      : {}),
    ...(response.clarification?.question
      ? {
          priorClarificationQuestion: response.clarification.question.slice(
            0,
            400,
          ),
        }
      : {}),
    ...(response.dashboardBlock?.kind
      ? { priorDashboardBlockKind: response.dashboardBlock.kind.slice(0, 40) }
      : {}),
    ...(response.dashboardAction
      ? { priorDashboardAction: response.dashboardAction.slice(0, 80) }
      : {}),
  };
  return Object.keys(retryContext).length > 0 ? retryContext : undefined;
}

/** Joins text parts from an assistant-ui message into one string. */
export function extractText(parts: ReadonlyArray<{ type: string }>): string {
  return parts
    .filter((part): part is { type: "text"; text: string } => {
      return part.type === "text";
    })
    .map(prop("text"))
    .join("\n");
}

/**
 * Returns whether generated SQL was blocked because assumed filter values
 * still need sign-in or explicit approval.
 */
export function assumptionNeedsSignInOrApproval(
  response: ChatResponse.T,
  messages: readonly ChatClientMessage.T[],
): boolean {
  if (!response.generatedSql) {
    return false;
  }
  const assumptionReview = reviewGeneratedSqlAssumptions({
    sql: response.generatedSql.sql,
    messages,
  });
  return assumptionReview.needsApproval;
}

/**
 * Returns assistant text with the sign-in or approval message appended.
 * Use it, for example, when generated SQL cannot be applied until assumed
 * filter values are approved or the user signs in.
 */
export function buildSqlNotAppliedAssistantText(
  assistantText: string,
  user: User.T | undefined,
  copy: Readonly<{
    sqlApprovalRequired: string;
    sqlSignInRequired: string;
  }>,
): string {
  const suffix = user ? copy.sqlApprovalRequired : copy.sqlSignInRequired;
  return `${assistantText}\n\n(${suffix})`;
}
