import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { recordClarificationShown } from "@/components/ChatPanel/recordClarificationShown/recordClarificationShown";
import { isTurnResponseAbandoned } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/isTurnResponseAbandoned";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { shouldQueueDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/shouldQueueDashboardBlock/shouldQueueDashboardBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { notifyError } from "@/utils/notifications/notify";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { applyCreatedCaseTypes } from "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { applyChatTurnResponse } from "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse";
import type { ApplyChatModelTurnResponseOptions } from "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse.types";

function _queueDashboardBlockHandler(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return (block: NonNullable<ChatResponse.T["dashboardBlock"]>): void => {
    if (
      isTurnResponseAbandoned(options) ||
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

function _recordClarificationIfCurrent(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
) {
  return async (
    clarification: NonNullable<ChatResponse.T["clarification"]>,
  ) => {
    if (isTurnResponseAbandoned(options)) {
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

type TurnResponseHandlers = Parameters<
  typeof applyChatTurnResponse
>[0]["handlers"];

/**
 * What a chat response may change in the app: queue a dashboard block, add
 * case types, and show a question or a draft. Each does nothing once the turn
 * was stopped or overtaken. Called by `applyChatModelTurnResponse`.
 */
export function buildTurnResponseHandlers(
  options: Readonly<ApplyChatModelTurnResponseOptions>,
): TurnResponseHandlers {
  return {
    queueDashboardBlock: _queueDashboardBlockHandler(options),
    applyCreatedCaseTypes: (caseTypes) => {
      if (isTurnResponseAbandoned(options)) {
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
    setPendingClarification: (clarification) => {
      if (!isTurnResponseAbandoned(options)) {
        options.chatPanelDispatch.setPendingClarification(clarification);
      }
    },
    setPendingCaseTypeDraft: (draft) => {
      if (!isTurnResponseAbandoned(options)) {
        options.chatPanelDispatch.setPendingCaseTypeDraft(draft);
      }
    },
    recordClarificationShown: _recordClarificationIfCurrent(options),
  };
}
