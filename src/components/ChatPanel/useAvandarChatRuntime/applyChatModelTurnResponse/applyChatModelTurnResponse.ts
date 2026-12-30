import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import { approveGeneratedSqlAssumptions } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/approveGeneratedSqlAssumptions";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  assumptionNeedsSignInOrApproval,
  buildSqlNotAppliedAssistantText,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { applyHostedMapOrBlockedResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlocks/applyHostedMapOrBlockedResponse/applyHostedMapOrBlockedResponse";
import { dataPageBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlockToExplorerResponse/dataPageBlockToExplorerResponse";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { shouldQueueDataPageBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDataPageBlock/shouldQueueDataPageBlock";
import { waitForAppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { notifyError } from "@/utils/notifications/notify";
import { buildPendingDataPageBlock } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/buildPendingDataPageBlock";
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
  DataPageEditorAppState,
  DataPageEditorStateManager,
} from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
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
  dataPageEditorStateRef: MutableRefObject<DataPageEditorAppState>;
  dataExplorerDispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  dataPageEditorDispatch: ReturnType<
    typeof DataPageEditorStateManager.useDispatch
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

function _queueDataPageBlockHandler(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return (block: NonNullable<ChatResponse.T["dataPageBlock"]>): void => {
    if (
      _isAbandoned(options) ||
      !shouldQueueDataPageBlock(options.currentPageContext.dataPageId)
    ) {
      return;
    }
    const payload = ChatAnalyticsPayloads.fromDataPageBlock({
      block,
      dataPageId: options.currentPageContext.dataPageId,
      editorState: options.dataPageEditorStateRef.current,
    });
    options.dataPageEditorDispatch.queuePendingBlock({
      pendingId: crypto.randomUUID(),
      block: buildPendingDataPageBlock(block),
      dataPageId: options.currentPageContext.dataPageId,
    });
    void AnalyticsClient.logEvent({
      event: "data_page.block_added_via_chat",
      workspaceId: options.workspaceId,
      app: "data_pages",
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
    queueDataPageBlock: _queueDataPageBlockHandler(options),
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
      | ReturnType<typeof dataPageBlockToExplorerResponse>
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

function _buildDataPageBlockFallback(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
): string | undefined {
  const block = options.response.dataPageBlock;
  if (!block) {
    return undefined;
  }
  const copy = options.copyRef.current;
  return shouldQueueDataPageBlock(options.currentPageContext.dataPageId)
    ? copy.formatDataPageBlockAdded(block)
    : copy.dataPageOnlyBlock;
}

async function _finishAppliedTurn(
  options: Readonly<{
    turn: Readonly<ApplyChatModelTurnResponseOptions>;
    explorerResponse:
      | ReturnType<typeof dataPageBlockToExplorerResponse>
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
    dataPageBlockFallback: _buildDataPageBlockFallback(options.turn),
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
      ? dataPageBlockToExplorerResponse(rawOptions.response)
      : undefined;
  const earlyResult = await applyHostedMapOrBlockedResponse({
    turn: {
      ...rawOptions,
      isGenerationStale: () => {
        return _isAbandoned(rawOptions);
      },
      queueBlock: _queueDataPageBlockHandler(rawOptions),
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
    return await _applyTurnResponseBody(rawOptions);
  } catch (error) {
    if (_isAbandoned(rawOptions)) {
      return { content: [] };
    }
    throw error;
  }
}
