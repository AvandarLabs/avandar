// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  askWithPageBlock,
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
  makeConversationTurn,
} from "./dataAgentTurnHelpers.fixtures";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type { AgentEvent } from "@earendil-works/pi-agent-core";

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

function _makeProgress(): ChatTurnProgressReporter {
  return {
    report: vi.fn(),
    setWaitingForUser: vi.fn(),
    setLoadingOfflineAssistant: vi.fn(),
    finish: vi.fn(),
  };
}

describe("agent turn progress", () => {
  it("reports the agent's work without telling the agent", async () => {
    const progress = _makeProgress();
    const conversation = createFakeConversation(async () => {
      const [listener] = vi.mocked(conversation.dataAgent.agent.subscribe).mock
        .calls[0]!;
      await listener(
        createPartialDoubleForTest<AgentEvent>({ type: "turn_start" }),
        new AbortController().signal,
      );
      return { text: "42" };
    });

    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      { ...makeConversationTurn("How many cases?"), progress },
    );

    expect(progress.report).toHaveBeenCalledWith("deciding");
    expect(conversation.asked.join()).not.toContain("deciding");
  });

  it("stops listening when the agent fails", async () => {
    const stopListening = vi.fn();
    const conversation = createFakeConversation(async () => {
      throw new Error("model refused");
    });
    vi.mocked(conversation.dataAgent.agent.subscribe).mockReturnValue(
      stopListening,
    );

    await expect(
      askWithPageBlock(new Map([[DEFAULT_CONVERSATION_KEY, conversation]]), {
        ...makeConversationTurn("How many cases?"),
        progress: _makeProgress(),
      }),
    ).rejects.toThrow("model refused");

    expect(stopListening).toHaveBeenCalledOnce();
  });
});
