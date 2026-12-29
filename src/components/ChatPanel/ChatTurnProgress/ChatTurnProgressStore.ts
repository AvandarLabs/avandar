import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";

/**
 * The step each running chat reply is on, by the reply's message id. Written
 * by `createChatTurnProgressReporter` and read by `AssistantProgress`. It
 * lives in memory only: it is never saved with the chat or sent to a model.
 */
export const ChatTurnProgressStore = createExternalStore({
  initialState: new Map<string, ChatTurnStep>(),
  builder: (stepsByMessageId: Map<string, ChatTurnStep>) => {
    return {
      getters: {
        /** The reply's step, or undefined before its turn reports one. */
        getStep: (messageId: string): ChatTurnStep | undefined => {
          return stepsByMessageId.get(messageId);
        },
      },
      updaters: {
        /** Replaces the reply's step. */
        setStep: (
          options: Readonly<{ messageId: string; step: ChatTurnStep }>,
        ): void => {
          stepsByMessageId.set(options.messageId, options.step);
        },

        /** Forgets the reply's step. */
        clearStep: (messageId: string): void => {
          stepsByMessageId.delete(messageId);
        },
      },
    };
  },
});
