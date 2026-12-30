import { useThreadRuntime } from "@assistant-ui/react";
import { useCallback, useLayoutEffect, useRef } from "react";
import { match } from "ts-pattern";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ClarificationAnswer } from "@/components/ChatPanel/ClarificationCard/ClarificationAnswerModule/ClarificationAnswer";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { resolveClarificationAnswer } from "./resolveClarificationAnswer";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatActionRecordData } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type {
  ClarificationAnswerHandler,
  ClarificationSubmitAnswer,
} from "@/components/ChatPanel/ClarificationCard/ClarificationAnswerModule/ClarificationAnswer";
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

/** The labels the card showed for the picked values, in the picked order. */
function _getPickedLabel(
  options: Readonly<{
    answer: Extract<ClarificationSubmitAnswer, { kind: "preset" }>;
    responseShape: ChatClarifyRequestWithAudit["responseShape"];
  }>,
): string {
  const { answer, responseShape } = options;
  const values = Array.isArray(answer.value) ? answer.value : [answer.value];
  if (responseShape.kind !== "fixed_options" || !responseShape.optionLabels) {
    return values.join(", ");
  }
  const { options: optionValues, optionLabels } = responseShape;
  return values
    .map((value) => {
      return optionLabels[optionValues.indexOf(value)] ?? value;
    })
    .join(", ");
}

function _makeRecordFromAnswer(
  options: Readonly<{
    answer: ClarificationSubmitAnswer;
    request: ChatClarifyRequestWithAudit;
  }>,
): ChatActionRecordData {
  const { answer, request } = options;
  return {
    version: 1,
    kind: "clarification-answer",
    question: request.question,
    answer: match(answer)
      .with({ kind: "preset" }, (preset) => {
        const text = _getPickedLabel({
          answer: preset,
          responseShape: request.responseShape,
        });
        return { kind: "picked" as const, text };
      })
      .with({ kind: "custom" }, (custom) => {
        return { kind: "typed" as const, text: custom.text.trim() };
      })
      .with({ kind: "none_of_above" }, () => {
        return { kind: "none-of-above" as const };
      })
      .exhaustive(),
  };
}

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
  // The question and its labels stay in the browser's thread metadata. Model
  // inputs use the message content, with the approved or masked values.
  runtime.append({
    role: "user",
    content: [{ type: "text", text: answerText }],
    metadata: isInternalDiscovery
      ? DiscoveryContinuationMessage.metadata
      : ChatActionRecord.toMetadata(
          _makeRecordFromAnswer({ answer: resolvedAnswer, request }),
        ),
  });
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
