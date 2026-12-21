import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type { AppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Inputs accepted by apply chat turn response. */
export type ApplyChatTurnResponseOptions = {
  response: ChatResponse.T;
  dashboardBlockFallback?: string;
  /**
   * How the explorer query for the generated SQL ended, or `undefined` when
   * the SQL was not applied.
   */
  sqlOutcome: AppliedSqlOutcome | undefined;
  /**
   * The reply for each outcome, shown when generated SQL was applied and the
   * model did not provide other assistant prose.
   */
  sqlOutcomeCopy: Readonly<Record<AppliedSqlOutcome, string>>;
  handlers: {
    queueDashboardBlock: (
      block: NonNullable<ChatResponse.T["dashboardBlock"]>,
    ) => void;
    applyCreatedCaseTypes: (
      caseTypes: NonNullable<ChatResponse.T["createdCaseTypes"]>,
    ) => void;
    setPendingClarification: (
      clarification: ChatClarifyRequestWithAudit | undefined,
    ) => void;
    setPendingCaseTypeDraft: (
      draft: NonNullable<ChatResponse.T["proposedCaseType"]>,
    ) => void;
    recordClarificationShown: (
      clarification: ChatClarifyRequestWithAudit,
    ) => Promise<string | undefined>;
  };
};

function _stripSqlFences(text: string): string {
  return text.replace(/```(?:sql)?[\s\S]*?```/gi, "").trim();
}

function _isSqlAnnouncement(text: string): boolean {
  return /^here is the sql i ran\b/i.test(text);
}

function _buildAssistantThreadText(
  options: Readonly<{
    assistantText: string;
    hasGeneratedSql: boolean;
    sqlOutcome: AppliedSqlOutcome | undefined;
    sqlOutcomeCopy: Readonly<Record<AppliedSqlOutcome, string>>;
  }>,
): string {
  const withoutSql = _stripSqlFences(options.assistantText);
  const hasNoOtherProse =
    withoutSql.length === 0 || _isSqlAnnouncement(withoutSql);
  if (!options.hasGeneratedSql || !options.sqlOutcome) {
    return withoutSql;
  }
  const outcomeCopy = options.sqlOutcomeCopy[options.sqlOutcome];
  if (hasNoOtherProse) {
    return outcomeCopy;
  }
  // The model describes the query it wrote before it runs, so when nothing
  // came back the outcome leads and the description follows.
  return options.sqlOutcome === "empty" || options.sqlOutcome === "failed"
    ? `${outcomeCopy}\n\n${withoutSql}`
    : withoutSql;
}

/**
 * Maps a `ChatResponse` (cloud or offline-shaped) into assistant-ui content and
 * dispatches Explorer / panel side effects.
 */
export async function applyChatTurnResponse(
  options: Readonly<ApplyChatTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  const { response, handlers, sqlOutcome, sqlOutcomeCopy } = options;

  if (response.dashboardBlock) {
    handlers.queueDashboardBlock(response.dashboardBlock);
  }

  if (response.createdCaseTypes && response.createdCaseTypes.length > 0) {
    handlers.applyCreatedCaseTypes(response.createdCaseTypes);
  }

  // A turn that proposes nothing leaves any open draft in place, so the user
  // can keep chatting about the card without it disappearing under them.
  if (response.proposedCaseType) {
    handlers.setPendingCaseTypeDraft(response.proposedCaseType);
  }

  if (response.clarification) {
    const auditId = await handlers.recordClarificationShown(
      response.clarification as ChatClarifyRequestWithAudit,
    );
    handlers.setPendingClarification({
      ...response.clarification,
      auditId,
    });
  } else {
    handlers.setPendingClarification(undefined);
  }

  const isDiscoveryContinuation =
    response.clarification?.responseShape.kind === "discovery";

  return {
    content: [
      {
        type: "text" as const,
        text: _buildAssistantThreadText({
          assistantText: response.assistantText,
          hasGeneratedSql: Boolean(response.generatedSql),
          sqlOutcome,
          sqlOutcomeCopy,
        }) || options.dashboardBlockFallback || "",
      },
    ],
    ...(isDiscoveryContinuation
      ? { metadata: DiscoveryContinuationMessage.metadata }
      : {}),
  };
}
