import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";

/**
 * The step each running chat reply is on, by the reply's message id. Written
 * by `createChatTurnProgressReporter`. `AssistantProgressBody` reads the
 * step and writes the opening timestamp. It lives in memory only: it is
 * never saved with the chat or sent to a model.
 */
export const ChatTurnProgressStore = createExternalStore({
  initialState: {
    stepsByMessageId: new Map<string, ChatTurnStep>(),
    openingShownAtByMessageId: new Map<string, number>(),
  },
  builder: (state: {
    stepsByMessageId: Map<string, ChatTurnStep>;
    openingShownAtByMessageId: Map<string, number>;
  }) => {
    return {
      getters: {
        /** The reply's step, or undefined before its turn reports one. */
        getStep: (messageId: string): ChatTurnStep | undefined => {
          return state.stepsByMessageId.get(messageId);
        },

        /** When this reply first showed its opening progress line. */
        getOpeningShownAt: (messageId: string): number | undefined => {
          return state.openingShownAtByMessageId.get(messageId);
        },
      },
      updaters: {
        /** Replaces the reply's step. */
        setStep: (
          options: Readonly<{ messageId: string; step: ChatTurnStep }>,
        ): void => {
          state.stepsByMessageId.set(options.messageId, options.step);
        },

        /** Records when this reply first showed its opening line, once. */
        markOpeningShown: (
          options: Readonly<{ messageId: string; shownAt: number }>,
        ): void => {
          if (!state.openingShownAtByMessageId.has(options.messageId)) {
            state.openingShownAtByMessageId.set(
              options.messageId,
              options.shownAt,
            );
          }
        },

        /**
         * Removes only the reply's active step, keeping its opening timestamp.
         */
        clearCurrentStep: (messageId: string): void => {
          state.stepsByMessageId.delete(messageId);
        },

        /** Forgets the reply's step and opening timestamp. */
        clearStep: (messageId: string): void => {
          state.stepsByMessageId.delete(messageId);
          state.openingShownAtByMessageId.delete(messageId);
        },
      },
    };
  },
});
