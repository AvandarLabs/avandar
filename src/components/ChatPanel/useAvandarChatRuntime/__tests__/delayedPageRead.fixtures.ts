import { expect, vi } from "vitest";
import { readAgentPageContextWithLocalDashboard } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";

/** A page read that a test holds open to catch a turn before its ask. */
export type DelayedPageRead = {
  /** Resolves once the held turn has asked for the page. */
  waitUntilStarted: () => Promise<void>;
  /** Lets the held turn continue. Calling it again does nothing. */
  finish: () => void;
};

/**
 * Holds the next page read so a test can stop, switch or overtake a turn that
 * no model has received yet. The calling test file must mock
 * `buildAgentTurnInputs` with `{ spy: true }`.
 */
export function delayNextPageRead(): DelayedPageRead {
  const readPageMock = vi.mocked(readAgentPageContextWithLocalDashboard);
  const previousCallCount = readPageMock.mock.calls.length;
  const delayed = Promise.withResolvers<{ pageContext: { app: "other" } }>();
  readPageMock.mockReturnValueOnce(delayed.promise);
  return {
    waitUntilStarted: async () => {
      await vi.waitFor(() => {
        expect(readPageMock).toHaveBeenCalledTimes(previousCallCount + 1);
      });
    },
    finish: () => {
      delayed.resolve({ pageContext: { app: "other" } });
    },
  };
}
