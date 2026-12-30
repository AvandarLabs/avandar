import { noop } from "@avandar/utils";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import { approveGeneratedSqlAssumptions } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/approveGeneratedSqlAssumptions";
import { buildTurnResponseHandlers } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/buildTurnResponseHandlers";
import { isTurnResponseAbandoned } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/isTurnResponseAbandoned";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  assumptionNeedsSignInOrApproval,
  buildSqlNotAppliedAssistantText,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { applyHostedDashboardEdit } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
import { applyHostedMapOrBlockedResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedMapOrBlockedResponse/applyHostedMapOrBlockedResponse";
import { dashboardBlockToExplorerResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlockToExplorerResponse/dashboardBlockToExplorerResponse";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { waitForAppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { ApplyChatModelTurnResponseOptions } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse.types";
import type { AppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import type { ChatModelRunResult } from "@assistant-ui/react";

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

async function _reviewAndApplySql(
  options: Readonly<ReviewSqlOptions>,
): Promise<boolean> {
  const isApproved = await approveGeneratedSqlAssumptions(options);
  if (!isApproved || isTurnResponseAbandoned(options)) {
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
  if (isTurnResponseAbandoned(turn)) {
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

function _runHostedDashboardEdit(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return applyHostedDashboardEdit({
    response: options.response,
    currentPageContext: options.currentPageContext,
    workspaceId: options.workspaceId,
    turnId: options.turnId,
    editorRoute: options.editorRoute,
    abortSignal: options.signal,
    dashboardSnapshot: options.dashboardSnapshot,
    isGenerationStale: options.isGenerationStale,
    copyRef: options.copyRef,
    approveSql: (sql) => {
      return approveGeneratedSqlAssumptions({ ...options, sql });
    },
    dashboardEditorStateRef: options.dashboardEditorStateRef,
    dashboardEditorDispatch: options.dashboardEditorDispatch,
    dashboardEditBridge: options.dashboardEditBridge,
  });
}

async function _finalizeTurnResponse(params: {
  options: Readonly<ApplyChatModelTurnResponseOptions>;
  sqlOutcome: AppliedSqlOutcome | undefined;
  dashboardEditResult: Awaited<ReturnType<typeof applyHostedDashboardEdit>>;
}): Promise<ChatModelRunResult> {
  const { options, sqlOutcome, dashboardEditResult } = params;
  const copy = options.copyRef.current;
  const response = dashboardEditResult.overrideText
    ? { ...options.response, assistantText: dashboardEditResult.overrideText }
    : options.response;
  const handlers = buildTurnResponseHandlers(options);
  const result = await applyChatTurnResponse({
    response,
    dashboardBlockFallback: dashboardEditResult.handled
      ? undefined
      : _buildDashboardBlockFallback(options),
    sqlOutcome,
    sqlOutcomeCopy: {
      rows: copy.sqlResultsReady,
      empty: copy.sqlResultsEmpty,
      failed: copy.sqlQueryFailed,
      unknown: copy.sqlQueryApplied,
    },
    handlers: dashboardEditResult.handled
      ? { ...handlers, queueDashboardBlock: noop }
      : handlers,
  });
  if (isTurnResponseAbandoned(options)) {
    return { content: [] };
  }
  if (dashboardEditResult.modelText === undefined) {
    return result;
  }
  return {
    ...result,
    metadata: {
      ...result.metadata,
      custom: {
        ...result.metadata?.custom,
        ...HostedAnswerText.toMetadata(dashboardEditResult.modelText).custom,
      },
    },
  };
}

function _applyMapOrBlockedResponse(
  options: Readonly<{
    turn: Readonly<ApplyChatModelTurnResponseOptions>;
    explorerResponse:
      | ReturnType<typeof dashboardBlockToExplorerResponse>
      | undefined;
  }>,
): Promise<ChatModelRunResult | undefined> {
  const { turn, explorerResponse } = options;
  return applyHostedMapOrBlockedResponse({
    turn: {
      ...turn,
      isGenerationStale: () => {
        return isTurnResponseAbandoned(turn);
      },
      placeBlock: () => {
        return _runHostedDashboardEdit(turn);
      },
    },
    explorerResponse,
  });
}

async function _applyTurnResponseBody(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  const explorerResponse =
    rawOptions.currentPageContext.app === "data-explorer"
      ? dashboardBlockToExplorerResponse(rawOptions.response)
      : undefined;
  const earlyResult = await _applyMapOrBlockedResponse({
    turn: rawOptions,
    explorerResponse,
  });
  if (earlyResult) {
    return earlyResult;
  }
  const options = explorerResponse
    ? { ...rawOptions, response: explorerResponse.response }
    : rawOptions;
  const { sqlApplied, sqlOutcome } = await _applyGeneratedSqlIfNeeded({
    turn: options,
    explorerResponse,
  });
  if (isTurnResponseAbandoned(options)) {
    return { content: [] };
  }
  const isBlockedByApproval =
    Boolean(options.response.generatedSql) &&
    !sqlApplied &&
    assumptionNeedsSignInOrApproval(options.response, options.apiMessages);
  if (isBlockedByApproval) {
    options.onTurnApplied?.(options.response);
    return _buildUnappliedSqlResult(options);
  }
  const dashboardEditResult = await _runHostedDashboardEdit(options);
  if (dashboardEditResult.stale || isTurnResponseAbandoned(options)) {
    return { content: [] };
  }
  options.onTurnApplied?.(dashboardEditResult.retrySource ?? options.response);
  return _finalizeTurnResponse({ options, sqlOutcome, dashboardEditResult });
}

/**
 * Applies one chat response to the live page and returns the assistant
 * result, or an empty one when the turn was stopped. Called by
 * `createApplyResponseIfCurrent`.
 */
export async function applyChatModelTurnResponse(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  if (isTurnResponseAbandoned(rawOptions)) {
    return { content: [] };
  }
  try {
    return await _applyTurnResponseBody(rawOptions);
  } catch (error) {
    if (isTurnResponseAbandoned(rawOptions)) {
      return { content: [] };
    }
    throw error;
  }
}
