import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import { approveGeneratedSqlAssumptions } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/approveGeneratedSqlAssumptions";
import { loadLocalizedReply } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/loadLocalizedReply";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  assumptionNeedsSignInOrApproval,
  buildSqlNotAppliedAssistantText,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { applyHostedMapOrBlockedResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedMapOrBlockedResponse/applyHostedMapOrBlockedResponse";
import { dashboardBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlockToExplorerResponse/dashboardBlockToExplorerResponse";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { waitForAppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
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
  /** Live page context ref, checked after async map access verification. */
  pageContextRef?: MutableRefObject<ChatPageContext.T>;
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

async function _reviewAndApplySql(
  options: Readonly<ReviewSqlOptions>,
): Promise<boolean> {
  const isApproved = await approveGeneratedSqlAssumptions(options);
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

async function _applyGeneratedSqlIfNeeded(
  options: Readonly<{
    turn: Readonly<ApplyChatModelTurnResponseOptions>;
    explorerResponse:
      | ReturnType<typeof dashboardBlockToExplorerResponse>
      | undefined;
  }>,
): Promise<{
  sqlApplied: boolean;
  sqlOutcome: AppliedSqlOutcome | undefined;
}> {
  const { turn, explorerResponse } = options;
  const userTexts = turn.apiMessages.flatMap((message) => {
    return message.role === "user" ? [message.content] : [];
  });
  // A column question is answered from the schema. Applying its SQL paints
  // a failed query on the explorer beside a reply that did not need one.
  const generatedSql = isSchemaAnswerTurn(userTexts)
    ? undefined
    : turn.response.generatedSql?.sql;
  const sqlApplied = generatedSql
    ? await _reviewAndApplySql({ ...turn, sql: generatedSql })
    : false;
  if (_isAbandoned(turn)) {
    return { sqlApplied, sqlOutcome: undefined };
  }
  if (sqlApplied) {
    // Dispatched for every applied answer, chart or not, so a chart left by
    // an earlier answer is checked against this one's columns.
    turn.dataExplorerDispatch.applyChatQueryViz(
      explorerResponse?.kind === "chart" ? explorerResponse.vizType : undefined,
    );
  }
  const sqlOutcome =
    sqlApplied && generatedSql
      ? await _getAppliedSqlOutcome({ ...turn, sql: generatedSql })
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

function _buildDashboardBlockFallback(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
): string | undefined {
  const block = options.response.dashboardBlock;
  if (!block) {
    return undefined;
  }
  const copy = options.copyRef.current;
  return shouldQueueDashboardBlock(options.currentPageContext.dashboardId)
    ? copy.formatDashboardBlockAdded(block)
    : copy.dashboardOnlyBlock;
}

async function _finishAppliedTurn(
  options: Readonly<{
    turn: Readonly<ApplyChatModelTurnResponseOptions>;
    explorerResponse:
      | ReturnType<typeof dashboardBlockToExplorerResponse>
      | undefined;
  }>,
): Promise<ChatModelRunResult> {
  const { sqlApplied, sqlOutcome } = await _applyGeneratedSqlIfNeeded({
    turn: options.turn,
    explorerResponse: options.explorerResponse,
  });
  if (_isAbandoned(options.turn)) {
    return { content: [] };
  }
  const isBlockedByApproval =
    Boolean(options.turn.response.generatedSql) &&
    !sqlApplied &&
    assumptionNeedsSignInOrApproval(
      options.turn.response,
      options.turn.apiMessages,
    );
  if (isBlockedByApproval) {
    return _buildUnappliedSqlResult(options.turn);
  }
  const applied = await applyChatTurnResponse({
    response: options.turn.response,
    dashboardBlockFallback: _buildDashboardBlockFallback(options.turn),
    sqlOutcome,
    sqlOutcomeCopy: {
      rows: options.turn.copyRef.current.sqlResultsReady,
      empty: options.turn.copyRef.current.sqlResultsEmpty,
      failed: options.turn.copyRef.current.sqlQueryFailed,
      unknown: options.turn.copyRef.current.sqlQueryApplied,
    },
    handlers: _buildTurnResponseHandlers(options.turn),
  });
  return _isAbandoned(options.turn) ? { content: [] } : applied;
}

async function _applyTurnResponseBody(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  const explorerResponse =
    rawOptions.currentPageContext.app === "data-explorer"
      ? dashboardBlockToExplorerResponse(rawOptions.response)
      : undefined;
  const earlyResult = await applyHostedMapOrBlockedResponse({
    turn: {
      ...rawOptions,
      isGenerationStale: () => {
        return _isAbandoned(rawOptions);
      },
      queueBlock: _queueDashboardBlockHandler(rawOptions),
    },
    explorerResponse,
  });
  if (earlyResult) {
    return earlyResult;
  }
  return _finishAppliedTurn({
    turn: explorerResponse
      ? { ...rawOptions, response: explorerResponse.response }
      : rawOptions,
    explorerResponse,
  });
}

/**
 * Applies one chat response to the live page and returns the assistant
 * result, or an empty one when the turn was stopped. Called by
 * `createApplyResponseIfCurrent`.
 */
export async function applyChatModelTurnResponse(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  if (_isAbandoned(rawOptions)) {
    return { content: [] };
  }
  try {
    const { copy, response } = await loadLocalizedReply({
      response: rawOptions.response,
      messages: rawOptions.apiMessages,
      appCopy: rawOptions.copyRef.current,
    });
    return await _applyTurnResponseBody({
      ...rawOptions,
      response,
      copyRef: { current: copy },
    });
  } catch (error) {
    if (_isAbandoned(rawOptions)) {
      return { content: [] };
    }
    throw error;
  }
}
