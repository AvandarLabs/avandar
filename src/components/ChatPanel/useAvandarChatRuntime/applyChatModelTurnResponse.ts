import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  assumptionNeedsSignInOrApproval,
  buildSqlNotAppliedAssistantText,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { dashboardBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlockToExplorerResponse/dashboardBlockToExplorerResponse";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { waitForAppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import {
  buildGeneratedSqlAssumptionAckText,
  reviewGeneratedSqlAssumptions,
} from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { notifyError } from "@/utils/notifications/notify";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { applyCreatedCaseTypes } from "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { AppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { MutableRefObject } from "react";

type ApplyChatModelTurnResponseOptions = {
  response: ChatResponse.T;
  apiMessages: readonly ChatClientMessage.T[];
  /**
   * The question as labels on this device show it, each mention as
   * `@Name`. Defaults to the last question in `apiMessages`.
   */
  questionLabel?: string;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  workspaceId: Workspace.Id;
  signal?: AbortSignal;
  isGenerationStale: () => boolean;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  parseSqlRef: MutableRefObject<
    ReturnType<typeof useSqlToStructuredQuery>["parseSql"]
  >;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  dataExplorerDispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  dashboardEditorDispatch: ReturnType<
    typeof DashboardEditorStateManager.useDispatch
  >;
  chatPanelDispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
};

type ReviewSqlOptions = Readonly<
  Pick<
    ApplyChatModelTurnResponseOptions,
    | "apiMessages"
    | "questionLabel"
    | "currentUser"
    | "workspaceId"
    | "signal"
    | "isGenerationStale"
    | "parseSqlRef"
    | "dataExplorerDispatch"
  > & { sql: string }
>;

function _isAbandoned(
  options: Readonly<{ signal?: AbortSignal; isGenerationStale: () => boolean }>,
): boolean {
  return Boolean(options.signal?.aborted) || options.isGenerationStale();
}

async function _approveGeneratedSqlAssumptions(
  options: ReviewSqlOptions,
): Promise<boolean> {
  if (_isAbandoned(options)) {
    return false;
  }
  const assumptionReview = reviewGeneratedSqlAssumptions({
    sql: options.sql,
    messages: options.apiMessages,
  });
  if (!assumptionReview.needsApproval) {
    return true;
  }
  if (!options.currentUser) {
    return false;
  }
  const consent = await runUntilAborted({
    signal: options.signal,
    operation: () => {
      return decideIfDataCanCrossBoundary({
        values: assumptionReview.unapprovedValues,
        text: buildGeneratedSqlAssumptionAckText(
          assumptionReview.unapprovedValues,
        ),
        context: "generated_sql_assumptions",
        workspaceId: options.workspaceId,
        userId: options.currentUser!.id,
        explicitConsentRequired: assumptionReview.assumptionCapReached,
        signal: options.signal,
      });
    },
  });
  return consent.approved;
}

async function _reviewAndApplySql(options: ReviewSqlOptions): Promise<boolean> {
  const isApproved = await _approveGeneratedSqlAssumptions(options);
  if (!isApproved || _isAbandoned(options)) {
    return false;
  }
  const prompt =
    options.questionLabel ?? getLastQuestionFromMessages(options.apiMessages);
  options.dataExplorerDispatch.setRawSql(options.sql);
  options.dataExplorerDispatch.setNlPrompt(prompt);
  try {
    const mapping = options.parseSqlRef.current({ sql: options.sql });
    options.dataExplorerDispatch.applySqlMapping({
      query: mapping.query,
      isFullyMapped: mapping.isFullyMapped,
      unmappedReasons: mapping.unmappedReasons,
    });
  } catch {
    // ignore; the structured form will simply be out of sync.
  }
  void AnalyticsClient.logEvent({
    event: "chat.sql_generated",
    workspaceId: options.workspaceId,
    app: "data_explorer",
    payload: ChatAnalyticsPayloads.fromSql(options.sql),
  });
  return true;
}

/**
 * How the applied SQL's query ended. Only the Data Explorer runs applied SQL,
 * so on any other page there is no run to wait for.
 */
async function _getAppliedSqlOutcome(
  options: Readonly<
    Pick<
      ApplyChatModelTurnResponseOptions,
      "currentPageContext" | "workspaceId" | "signal"
    >
  > & { sql: string },
): Promise<AppliedSqlOutcome> {
  return options.currentPageContext.app === "data-explorer"
    ? await waitForAppliedSqlOutcome({
        queryCache: AvaQueryClient.getQueryCache(),
        workspaceId: options.workspaceId,
        rawSql: options.sql,
        ...(options.signal ? { signal: options.signal } : {}),
      })
    : "unknown";
}

function _queueDashboardBlockHandler(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return (block: NonNullable<ChatResponse.T["dashboardBlock"]>): void => {
    if (
      _isAbandoned(options) ||
      !shouldQueueDashboardBlock(options.currentPageContext.dashboardId)
    ) {
      return;
    }
    const payload = ChatAnalyticsPayloads.fromDashboardBlock({
      block,
      dashboardId: options.currentPageContext.dashboardId,
      editorState: options.dashboardEditorStateRef.current,
    });
    options.dashboardEditorDispatch.queuePendingBlock({
      pendingId: crypto.randomUUID(),
      block: buildPendingDashboardBlock(block),
      dashboardId: options.currentPageContext.dashboardId,
    });
    void AnalyticsClient.logEvent({
      event: "dashboard.block_added_via_chat",
      workspaceId: options.workspaceId,
      app: "dashboards",
      payload,
    });
  };
}

function _recordClarificationIfCurrent(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return async (
    clarification: NonNullable<ChatResponse.T["clarification"]>,
  ) => {
    if (_isAbandoned(options)) {
      return undefined;
    }
    return runUntilAborted({
      signal: options.signal,
      operation: () => {
        return recordClarificationShown({
          workspaceId: options.workspaceId,
          clarification,
        });
      },
    });
  };
}

function _buildTurnResponseHandlers(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return {
    queueDashboardBlock: _queueDashboardBlockHandler(options),
    applyCreatedCaseTypes: (
      caseTypes: NonNullable<ChatResponse.T["createdCaseTypes"]>,
    ) => {
      if (_isAbandoned(options)) {
        return;
      }
      void applyCreatedCaseTypes({
        caseTypes,
        workspaceId: options.workspaceId,
      }).catch(() => {
        notifyError({
          title: i18n._(msg`Could not create those case types`),
        });
      });
    },
    setPendingClarification: (
      clarification: Parameters<
        ApplyChatModelTurnResponseOptions["chatPanelDispatch"]["setPendingClarification"]
      >[0],
    ) => {
      if (!_isAbandoned(options)) {
        options.chatPanelDispatch.setPendingClarification(clarification);
      }
    },
    setPendingCaseTypeDraft: (
      draft: Parameters<
        ApplyChatModelTurnResponseOptions["chatPanelDispatch"]["setPendingCaseTypeDraft"]
      >[0],
    ) => {
      if (!_isAbandoned(options)) {
        options.chatPanelDispatch.setPendingCaseTypeDraft(draft);
      }
    },
    recordClarificationShown: _recordClarificationIfCurrent(options),
  };
}

async function _applyGeneratedSqlIfNeeded(params: {
  options: Readonly<ApplyChatModelTurnResponseOptions>;
  explorerResponse:
    | ReturnType<typeof dashboardBlockToExplorerResponse>
    | undefined;
}): Promise<{
  sqlApplied: boolean;
  sqlOutcome: AppliedSqlOutcome | undefined;
}> {
  const { options, explorerResponse } = params;
  const userTexts = options.apiMessages.flatMap((message) => {
    return message.role === "user" ? [message.content] : [];
  });
  // A column question is answered from the schema. Applying its SQL paints
  // a failed query on the explorer beside a reply that did not need one.
  const generatedSql = isSchemaAnswerTurn(userTexts)
    ? undefined
    : options.response.generatedSql?.sql;
  const sqlApplied = generatedSql
    ? await _reviewAndApplySql({ ...options, sql: generatedSql })
    : false;
  if (_isAbandoned(options)) {
    return { sqlApplied, sqlOutcome: undefined };
  }
  if (sqlApplied) {
    // Dispatched for every applied answer, chart or not, so a chart left by
    // an earlier answer is checked against this one's columns.
    options.dataExplorerDispatch.applyChatQueryViz(
      explorerResponse?.kind === "chart" ? explorerResponse.vizType : undefined,
    );
  }
  const sqlOutcome =
    sqlApplied && generatedSql
      ? await _getAppliedSqlOutcome({ ...options, sql: generatedSql })
      : undefined;
  return { sqlApplied, sqlOutcome };
}

function _buildUnappliedSqlResult(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
): ChatModelRunResult {
  return {
    content: [
      {
        type: "text",
        text: buildSqlNotAppliedAssistantText(
          options.response.assistantText,
          options.currentUser,
          options.copyRef.current,
        ),
      },
    ],
  };
}

async function _applyTurnResponseBody(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  const explorerResponse =
    rawOptions.currentPageContext.app === "data-explorer"
      ? dashboardBlockToExplorerResponse(rawOptions.response)
      : undefined;
  if (explorerResponse?.kind === "dashboard_only") {
    return {
      content: [
        { type: "text", text: rawOptions.copyRef.current.dashboardOnlyBlock },
      ],
    };
  }
  const options = explorerResponse
    ? { ...rawOptions, response: explorerResponse.response }
    : rawOptions;
  const { sqlApplied, sqlOutcome } = await _applyGeneratedSqlIfNeeded({
    options,
    explorerResponse,
  });
  if (_isAbandoned(options)) {
    return { content: [] };
  }
  const isBlockedByApproval =
    Boolean(options.response.generatedSql) &&
    !sqlApplied &&
    assumptionNeedsSignInOrApproval(options.response, options.apiMessages);
  if (isBlockedByApproval) {
    return _buildUnappliedSqlResult(options);
  }
  const copy = options.copyRef.current;
  const applied = await applyChatTurnResponse({
    response: options.response,
    sqlOutcome,
    sqlOutcomeCopy: {
      rows: copy.sqlResultsReady,
      empty: copy.sqlResultsEmpty,
      failed: copy.sqlQueryFailed,
      unknown: copy.sqlQueryApplied,
    },
    handlers: _buildTurnResponseHandlers(options),
  });
  return _isAbandoned(options) ? { content: [] } : applied;
}

/**
 * Applies SQL, dashboard blocks, and clarifications from a chat response
 * to the live page, or returns assistant text when SQL cannot be applied.
 */
export async function applyChatModelTurnResponse(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  if (_isAbandoned(rawOptions)) {
    return { content: [] };
  }
  try {
    return await _applyTurnResponseBody(rawOptions);
  } catch (error) {
    if (_isAbandoned(rawOptions)) {
      return { content: [] };
    }
    throw error;
  }
}
