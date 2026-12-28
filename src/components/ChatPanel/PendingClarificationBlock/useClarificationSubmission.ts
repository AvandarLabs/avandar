import { useThreadRuntime } from "@assistant-ui/react";
import { useCallback, useLayoutEffect, useRef } from "react";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ClarificationAnswer } from "@/components/ChatPanel/ClarificationCard/ClarificationAnswerModule/ClarificationAnswer";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { resolveClarificationAnswer } from "./resolveClarificationAnswer";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type { ClarificationAnswerHandler } from "@/components/ChatPanel/ClarificationCard/ClarificationAnswerModule/ClarificationAnswer";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";

type ClarificationSubmissionParams = Readonly<{
  request: ChatClarifyRequestWithAudit | undefined;
  userId: User.Id | undefined;
  workspaceId: Workspace.Id;
}>;

type SubmitClarificationOptions = {
  parameters: ClarificationSubmissionParams;
  submission: Parameters<ClarificationAnswerHandler>[0];
  dispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
  runtime: NonNullable<ReturnType<typeof useThreadRuntime>>;
  isInactive: () => boolean;
};

async function _submitClarificationAnswer(
  options: Readonly<SubmitClarificationOptions>,
): Promise<boolean> {
  const { parameters, submission, dispatch, runtime, isInactive } = options;
  const { request, userId, workspaceId } = parameters;
  if (!request || isInactive()) {
    return false;
  }
  const { answer, isInternalDiscovery } = submission;
  const resolvedAnswer = await resolveClarificationAnswer({
    answer,
    request,
    userId,
    workspaceId,
  });
  if (!resolvedAnswer || isInactive()) {
    return false;
  }
  if (request.auditId) {
    await ClarificationAuditEntryClient.recordOutcome({
      id: request.auditId as ClarificationAuditEntry.Id,
      outcome: "answered",
    });
  }
  if (isInactive()) {
    return false;
  }
  dispatch.setPendingClarification(undefined);
  const answerText = ClarificationAnswer.formatForThread(resolvedAnswer);
  runtime.append(
    isInternalDiscovery
      ? {
          role: "user",
          content: [{ type: "text", text: answerText }],
          metadata: DiscoveryContinuationMessage.metadata,
        }
      : answerText,
  );
  return true;
}

/** Builds the submit handler for one pending clarification request. */
export function useClarificationSubmission(
  parameters: ClarificationSubmissionParams,
): ClarificationAnswerHandler {
  const { request, userId, workspaceId } = parameters;
  const dispatch = ChatPanelStateManager.useDispatch();
  const runtime = useThreadRuntime();
  const activeRequestRef = useRef(request);
  useLayoutEffect(
    function trackActiveClarification() {
      activeRequestRef.current = request;
      return () => {
        activeRequestRef.current = undefined;
      };
    },
    [request],
  );

  return useCallback(
    (submission: Parameters<ClarificationAnswerHandler>[0]) => {
      return _submitClarificationAnswer({
        parameters: { request, userId, workspaceId },
        submission,
        dispatch,
        runtime,
        isInactive: () => {
          return (
            activeRequestRef.current !== request || runtime.getState().isRunning
          );
        },
      });
    },
    [dispatch, request, runtime, userId, workspaceId],
  );
}
