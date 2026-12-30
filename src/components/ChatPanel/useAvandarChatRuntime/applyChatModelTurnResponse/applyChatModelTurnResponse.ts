import { noop } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import {
  assumptionNeedsSignInOrApproval,
  buildSqlNotAppliedAssistantText,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { applyHostedDashboardEdit } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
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
import { notifyError } from "@/utils/notifications/notify";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { applyCreatedCaseTypes } from "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type {
  ChatRuntimeCopy,
  RetryContextSource,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import type { AppliedSqlOutcome } from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import type {
  DashboardEditBridge,
  DashboardEditRoute,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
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
  turnId?: string;
  editorRoute?: DashboardEditRoute;
  abortSignal?: AbortSignal;
  dashboardSnapshot?: DashboardSnapshot;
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
  dashboardEditBridge?: DashboardEditBridge;
  chatPanelDispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
  onTurnApplied?: (retrySource: RetryContextSource) => void;
};

type ReviewSqlOptions = Readonly<
  Pick<
    ApplyChatModelTurnResponseOptions,
    | "apiMessages"
    | "questionLabel"
    | "currentUser"
    | "workspaceId"
    | "isGenerationStale"
    | "parseSqlRef"
    | "dataExplorerDispatch"
  > & { sql: string }
>;

async function _approveGeneratedSqlAssumptions(
  options: ReviewSqlOptions,
): Promise<boolean> {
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
  const consent = await decideIfDataCanCrossBoundary({
    values: assumptionReview.unapprovedValues,
    text: buildGeneratedSqlAssumptionAckText(assumptionReview.unapprovedValues),
    context: "generated_sql_assumptions",
    workspaceId: options.workspaceId,
    userId: options.currentUser.id,
    explicitConsentRequired: assumptionReview.assumptionCapReached,
  });
  return consent.approved;
}

async function _reviewAndApplySql(options: ReviewSqlOptions): Promise<boolean> {
  const isApproved = await _approveGeneratedSqlAssumptions(options);
  if (!isApproved || options.isGenerationStale()) {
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
      "currentPageContext" | "workspaceId"
    >
  > & { sql: string },
): Promise<AppliedSqlOutcome> {
  return options.currentPageContext.app === "data-explorer"
    ? await waitForAppliedSqlOutcome({
        queryCache: AvaQueryClient.getQueryCache(),
        workspaceId: options.workspaceId,
        rawSql: options.sql,
      })
    : "unknown";
}

function _queueDashboardBlockHandler(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return (block: NonNullable<ChatResponse.T["dashboardBlock"]>): void => {
    if (!shouldQueueDashboardBlock(options.currentPageContext.dashboardId)) {
      return;
    }
    const payload = ChatAnalyticsPayloads.fromDashboardBlock({
      block,
      dashboardId: options.currentPageContext.dashboardId,
      editorState: options.dashboardEditorStateRef.current,
    });
    options.dashboardEditorDispatch.queuePendingBlock({
      pendingId: crypto.randomUUID(),
      block: buildPendingDashboardBlock({ block }),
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

function _buildTurnResponseHandlers(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return {
    queueDashboardBlock: _queueDashboardBlockHandler(options),
    applyCreatedCaseTypes: (
      caseTypes: NonNullable<ChatResponse.T["createdCaseTypes"]>,
    ) => {
      void applyCreatedCaseTypes({
        caseTypes,
        workspaceId: options.workspaceId,
      }).catch(() => {
        notifyError({
          title: i18n._(msg`Could not create those case types`),
        });
      });
    },
    setPendingClarification: options.chatPanelDispatch.setPendingClarification,
    setPendingCaseTypeDraft: options.chatPanelDispatch.setPendingCaseTypeDraft,
    recordClarificationShown: (
      clarification: NonNullable<ChatResponse.T["clarification"]>,
    ) => {
      return recordClarificationShown({
        workspaceId: options.workspaceId,
        clarification,
      });
    },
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
  if (sqlApplied) {
    // Dispatched for every applied answer, chart or not, so a chart left by
    // an earlier answer is checked against this one's columns.
    options.dataExplorerDispatch.applyChatQueryViz(
      explorerResponse?.kind === "chart" ? explorerResponse.vizType : undefined,
    );
  }
  if (options.isGenerationStale()) {
    return { sqlApplied, sqlOutcome: undefined };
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

function _runHostedDashboardEdit(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return applyHostedDashboardEdit({
    response: options.response,
    currentPageContext: options.currentPageContext,
    workspaceId: options.workspaceId,
    turnId: options.turnId,
    editorRoute: options.editorRoute,
    abortSignal: options.abortSignal,
    dashboardSnapshot: options.dashboardSnapshot,
    isGenerationStale: options.isGenerationStale,
    approveSql: (sql) => {
      return _approveGeneratedSqlAssumptions({ ...options, sql });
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
  const handlers = _buildTurnResponseHandlers(options);
  const result = await applyChatTurnResponse({
    response,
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

/**
 * Applies SQL, dashboard blocks, and clarifications from a chat response
 * to the live page, or returns assistant text when SQL cannot be applied.
 */
export async function applyChatModelTurnResponse(
  rawOptions: Readonly<ApplyChatModelTurnResponseOptions>,
): Promise<ChatModelRunResult> {
  const explorerResponse =
    rawOptions.currentPageContext.app === "data-explorer"
      ? dashboardBlockToExplorerResponse(rawOptions.response)
      : undefined;
  if (explorerResponse?.kind === "dashboard_only") {
    rawOptions.onTurnApplied?.({
      assistantText: rawOptions.copyRef.current.dashboardOnlyBlock,
    });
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
  if (options.isGenerationStale()) {
    return { content: [] };
  }
  if (
    Boolean(options.response.generatedSql) &&
    !sqlApplied &&
    assumptionNeedsSignInOrApproval(options.response, options.apiMessages)
  ) {
    options.onTurnApplied?.(options.response);
    return _buildUnappliedSqlResult(options);
  }
  const dashboardEditResult = await _runHostedDashboardEdit(options);
  if (dashboardEditResult.stale || options.isGenerationStale()) {
    return { content: [] };
  }
  options.onTurnApplied?.(dashboardEditResult.retrySource ?? options.response);
  return _finalizeTurnResponse({ options, sqlOutcome, dashboardEditResult });
}
