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

function _resolveActiveStep(
  options: Readonly<{
    isWaitingForUser: boolean;
    isLoadingOfflineAssistant: boolean;
    currentStep: ChatTurnStep | undefined;
  }>,
): ChatTurnStep | undefined {
  if (options.isWaitingForUser) {
    return "waiting-for-user";
  }
  if (options.isLoadingOfflineAssistant) {
    return "loading-offline-assistant";
  }
  return options.currentStep;
}

function _syncProgressStep(
  options: Readonly<{
    messageId: string;
    isWaitingForUser: boolean;
    isLoadingOfflineAssistant: boolean;
    currentStep: ChatTurnStep | undefined;
  }>,
): void {
  const step = _resolveActiveStep(options);
  if (step) {
    ChatTurnProgressStore.setStep({ messageId: options.messageId, step });
  } else {
    ChatTurnProgressStore.clearCurrentStep(options.messageId);
  }
}

function _createInitialReporterState(): {
  currentStep: ChatTurnStep | undefined;
  isWaitingForUser: boolean;
  isLoadingOfflineAssistant: boolean;
} {
  return {
    currentStep: undefined,
    isWaitingForUser: false,
    isLoadingOfflineAssistant: false,
  };
}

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
  const state = _createInitialReporterState();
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
    _syncProgressStep({ messageId, ...state });
  };
  return {
    report: (step) => {
      state.currentStep = step;
      publish();
    },
    setWaitingForUser: (isWaiting) => {
      state.isWaitingForUser = isWaiting;
      publish();
    },
    setLoadingOfflineAssistant: (isLoading) => {
      state.isLoadingOfflineAssistant = isLoading;
      publish();
    },
    finish,
  };
}
