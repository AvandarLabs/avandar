import { prop } from "@avandar/utils";
import { reviewGeneratedSqlAssumptions } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { ChatRetryContext } from "$/types/chat.types";
import type { OfflineChatPipelineCopy } from "$/types/offlineChat.types";

/**
 * The fixed sentences the assistant says in a chat, in the language of the
 * conversation. Built by `makeChatReplyCopyFromI18n`.
 */
export type ChatReplyCopy = Pick<
  OfflineChatPipelineCopy,
  "noSql" | "metadataQuery"
> & {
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
  contextWindowExceeded: string;
  /** The agent's reply when the proxy refuses the user's role. */
  agentAccessDenied: string;
  /** The agent's reply when a turn fails and cannot be answered offline. */
  agentUnavailable: string;
  /** The agent's reply when a dashboard chart's query kept failing. */
  chartNotBuilt: string;
  /** A saved map was added to the open dashboard. */
  mapAdded: string;
  /** A card below the reply asks to confirm adding a saved map. */
  mapReadyToConfirm: string;
  /** A network failure stopped the check that the map can be opened. */
  mapAccessUnverified: string;
  /** No dashboard is open or named to add the map to. */
  mapNeedsDashboard: string;
  /** The named dashboard is missing or cannot be edited. */
  mapDashboardNotFound: string;
  /** A saved map was asked for on the offline models. */
  mapsUnavailableOffline: string;
  /** The saved map is gone or cannot be opened. */
  mapUnavailable: string;
  /**
   * A map could not be added to the dashboard on a client without map
   * placement.
   */
  mapNotAdded: string;
  /** The hosted model wrote no query and no text. */
  queryNotGenerated: string;
  /** The hosted model made no case type and wrote no text. */
  caseTypesNotCreated: string;
  /** Introduces the draft card of a case type with this name. */
  formatCaseTypeDraftReady: (caseTypeName: string) => string;
};

/**
 * Translated strings of the chat runtime. The assistant's sentences follow
 * the conversation. The progress labels and the offline fallback dialog
 * follow the app's language.
 */
export type ChatRuntimeCopy = OfflineChatPipelineCopy &
  ChatReplyCopy & {
    fallbackTitle: string;
    fallbackMessage: string;
    /** The button that answers the failed message offline. */
    fallbackAction: string;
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
