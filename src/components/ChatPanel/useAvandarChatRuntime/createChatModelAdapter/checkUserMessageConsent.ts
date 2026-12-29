import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { doesUserMessageNeedConsent } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/hostedTurnConsentHelpers";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import type { HostedUserMessageDecision } from "$/agent/HostedUserMessage/HostedUserMessage";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** An approved hosted-user-message consent outcome for the active turn. */
export type ApprovedHostedDecision = Extract<
  HostedUserMessageDecision,
  { status: "approved" }
>;

type CheckUserMessageConsentOptions = {
  lastUserMessage: ChatClientMessage.T | undefined;
  lastUserMetadata?: Readonly<{ custom?: Record<string, unknown> }>;
  currentUser: User.T | undefined;
  workspaceId: Workspace.Id;
  isGenerationStale: () => boolean;
  messageNotSentText: string;
  signal?: AbortSignal;
  onDecision?: (decision: HostedUserMessageDecision) => void;
  /** Told when the privacy question opens, and when it closes. */
  onModalOpenChange?: (isOpen: boolean) => void;
};

type CheckConsentResult =
  | {
      status: "ok";
      decision: ApprovedHostedDecision | undefined;
      ackToken: string | undefined;
    }
  | { status: "stop"; result: ChatModelRunResult };

function _buildExcludedStop(text: string): {
  status: "stop";
  result: ChatModelRunResult;
} {
  return {
    status: "stop",
    result: {
      content: [{ type: "text", text }],
      metadata: HostedUserMessage.toExcludedMetadata(),
    },
  };
}

function _buildApprovedDecision(
  options: Readonly<{
    approvedText: string | undefined;
    originalText: string;
  }>,
): ApprovedHostedDecision {
  const text = options.approvedText ?? options.originalText;
  return text === options.originalText
    ? { status: "approved" }
    : { status: "approved", text };
}

function _toModalDecision(
  options: Readonly<{
    outcome: { approved: true; text: string | undefined } | { approved: false };
    originalText: string;
  }>,
): HostedUserMessageDecision {
  return options.outcome.approved
    ? _buildApprovedDecision({
        approvedText: options.outcome.text,
        originalText: options.originalText,
      })
    : { status: "excluded" };
}

type RequestConsentDecisionOptions = {
  config: Readonly<CheckUserMessageConsentOptions>;
  content: string;
  userId: User.Id;
  isInactive: () => boolean;
  emitIfActive: (decision: HostedUserMessageDecision) => void;
};

async function _requestConsentDecision(
  options: Readonly<RequestConsentDecisionOptions>,
): Promise<CheckConsentResult> {
  const { config, content, userId, isInactive, emitIfActive } = options;
  try {
    const consent = await decideIfDataCanCrossBoundary({
      text: content,
      context: "user_message_text",
      workspaceId: config.workspaceId,
      userId,
      signal: config.signal,
      onModalDecision: (outcome) => {
        emitIfActive(_toModalDecision({ outcome, originalText: content }));
      },
      onModalOpenChange: config.onModalOpenChange,
    });
    if (isInactive()) {
      return { status: "stop", result: { content: [] } };
    }
    if (!consent.approved) {
      emitIfActive({ status: "excluded" });
      return _buildExcludedStop(config.messageNotSentText);
    }
    const decision = _buildApprovedDecision({
      approvedText: consent.payload?.text,
      originalText: content,
    });
    emitIfActive(decision);
    return { status: "ok", decision, ackToken: consent.payload?.ackToken };
  } catch (error) {
    emitIfActive({ status: "excluded" });
    throw error;
  }
}

/**
 * Checks the latest user message for bias, marks it excluded while
 * awaiting authorization, and emits the winning decision as soon as the modal
 * settles. Called only by `chatModelTurnPreflight`.
 */
export async function checkUserMessageConsent(
  options: Readonly<CheckUserMessageConsentOptions>,
): Promise<CheckConsentResult> {
  const { lastUserMessage, currentUser } = options;
  if (
    lastUserMessage === undefined ||
    !doesUserMessageNeedConsent({
      metadata: options.lastUserMetadata,
      content: lastUserMessage.content,
    })
  ) {
    return { status: "ok", decision: undefined, ackToken: undefined };
  }
  const isInactive = (): boolean => {
    return Boolean(options.signal?.aborted) || options.isGenerationStale();
  };
  const emitIfActive = (decision: HostedUserMessageDecision): void => {
    if (!isInactive()) {
      options.onDecision?.(decision);
    }
  };
  emitIfActive({ status: "excluded" });
  if (!currentUser) {
    return _buildExcludedStop(options.messageNotSentText);
  }
  return _requestConsentDecision({
    config: options,
    content: lastUserMessage.content,
    userId: currentUser.id,
    isInactive,
    emitIfActive,
  });
}
