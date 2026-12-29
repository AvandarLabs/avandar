import { ChatTurnProgressStore } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnProgressStore";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";

/**
 * One chat turn's way to say what it is doing. `createChatModelAdapter`
 * creates it and passes it down to the code that does the work.
 */
export type ChatTurnProgressReporter = {
  /** Shows the step whose work just started. */
  report: (step: ChatTurnStep) => void;
  /**
   * Covers the step with "waiting for you" while a question that needs the
   * user's decision is open. The step returns when it closes.
   */
  setWaitingForUser: (isWaiting: boolean) => void;
  /** Covers the step while an offline model loads, in the same way. */
  setLoadingOfflineAssistant: (isLoading: boolean) => void;
  /** Ends the turn's reporting and forgets its step. */
  finish: () => void;
};

/**
 * Creates the reporter for the turn that writes the reply `messageId`. It
 * ignores everything once the user left the turn or the turn finished, so a
 * late step cannot show in another chat or after a reply.
 */
export function createChatTurnProgressReporter(
  options: Readonly<{
    messageId: string;
    isAbandoned: () => boolean;
    signal?: AbortSignal;
  }>,
): ChatTurnProgressReporter {
  const { messageId, isAbandoned, signal } = options;
  let currentStep: ChatTurnStep | undefined;
  let isWaitingForUser = false;
  let isLoadingOfflineAssistant = false;
  let isFinished = Boolean(signal?.aborted);

  const finish = (): void => {
    isFinished = true;
    signal?.removeEventListener("abort", finish);
    ChatTurnProgressStore.clearStep(messageId);
  };

  if (signal && !signal.aborted) {
    signal.addEventListener("abort", finish, { once: true });
  }

  const publish = (): void => {
    if (isFinished || isAbandoned()) {
      return;
    }
    const step = isWaitingForUser
      ? "waiting-for-user"
      : isLoadingOfflineAssistant
        ? "loading-offline-assistant"
        : currentStep;
    if (step) {
      ChatTurnProgressStore.setStep({ messageId, step });
    } else {
      ChatTurnProgressStore.clearStep(messageId);
    }
  };

  return {
    report: (step) => {
      currentStep = step;
      publish();
    },
    setWaitingForUser: (isWaiting) => {
      isWaitingForUser = isWaiting;
      publish();
    },
    setLoadingOfflineAssistant: (isLoading) => {
      isLoadingOfflineAssistant = isLoading;
      publish();
    },
    finish,
  };
}
