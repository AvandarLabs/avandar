// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  createFakeConversation,
  makeConversationTurn,
} from "./dataAgentTurnHelpers.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";
import type { FakeConversation } from "./dataAgentTurnHelpers.fixtures";

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

/** A conversation whose runs end only when something aborts the agent. */
function _createConversationUntilAborted(): FakeConversation {
  let finishRun: (() => void) | undefined;
  const conversation = createFakeConversation(async () => {
    await new Promise<void>((resolve) => {
      finishRun = resolve;
    });
    return { text: "" };
  });
  vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
    finishRun?.();
  });
  return conversation;
}

function _stoppableTurn(
  options: Readonly<{
    content: string | readonly string[];
    abortSignal: AbortSignal;
  }>,
): DataAgentTurnOptions {
  return {
    ...makeConversationTurn(options.content),
    abortSignal: options.abortSignal,
  };
}

describe("askConversationDataAgent first turns sent at once", () => {
  it("share the one conversation the first of them creates", async () => {
    const conversations = new Map<string, DataAgentConversation>();
    const created: FakeConversation[] = [];
    const createConversation = vi.fn(() => {
      const conversation = createFakeConversation();
      created.push(conversation);
      return conversation;
    });

    await Promise.all([
      askConversationDataAgent({
        conversations,
        turn: makeConversationTurn("First?"),
        createConversation,
      }),
      askConversationDataAgent({
        conversations,
        turn: makeConversationTurn(["First?", "", "Second?"]),
        createConversation,
      }),
    ]);

    expect(createConversation).toHaveBeenCalledTimes(1);
    expect(created[0]!.asked).toEqual(["First?", "Second?"]);
    expect([...conversations.values()]).toEqual(created);
  });
});

describe("askConversationDataAgent with a turn the user stops", () => {
  it("stops the agent's run when the turn's signal aborts", async () => {
    const conversation = _createConversationUntilAborted();
    const controller = new AbortController();
    const reply = askConversationDataAgent({
      conversations: new Map([["workspace-1:0", conversation]]),
      turn: _stoppableTurn({
        content: "How many?",
        abortSignal: controller.signal,
      }),
      createConversation: vi.fn(),
    });
    await vi.waitFor(() => {
      expect(conversation.asked).toHaveLength(1);
    });

    controller.abort();
    await reply;

    expect(conversation.dataAgent.agent.abort).toHaveBeenCalledTimes(1);
  });

  it("asks nothing for a turn that stopped before it reached the agent", async () => {
    const conversations = new Map<string, DataAgentConversation>();
    const createConversation = vi.fn(createFakeConversation);

    await expect(
      askConversationDataAgent({
        conversations,
        turn: _stoppableTurn({
          content: "How many?",
          abortSignal: AbortSignal.abort(),
        }),
        createConversation: () => {
          return createConversation();
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(createConversation).not.toHaveBeenCalled();
  });

  it("lets a newer turn's run go on when an older, stopped turn arrives late", async () => {
    const conversation = _createConversationUntilAborted();
    const conversations = new Map([["workspace-1:0", conversation]]);
    const newerReply = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn(["First?", "", "Second?"]),
      createConversation: vi.fn(),
    });
    await vi.waitFor(() => {
      expect(conversation.asked).toEqual(["Second?"]);
    });

    await expect(
      askConversationDataAgent({
        conversations,
        turn: _stoppableTurn({
          content: "First?",
          abortSignal: AbortSignal.abort(),
        }),
        createConversation: vi.fn(),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(conversation.dataAgent.agent.abort).not.toHaveBeenCalled();
    conversation.dataAgent.agent.abort();
    await newerReply;
  });

  it("leaves a later turn's run alone when a finished turn's signal aborts", async () => {
    const conversation = createFakeConversation();
    const controller = new AbortController();
    await askConversationDataAgent({
      conversations: new Map([["workspace-1:0", conversation]]),
      turn: _stoppableTurn({
        content: "How many?",
        abortSignal: controller.signal,
      }),
      createConversation: vi.fn(),
    });

    controller.abort();

    expect(conversation.dataAgent.agent.abort).not.toHaveBeenCalled();
  });
});
