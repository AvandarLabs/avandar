// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  createFakeConversation,
  keepText,
  noName,
  makeConversationTurn,
} from "./dataAgentTurnHelpers.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";
import type { FakeConversation } from "./dataAgentTurnHelpers.fixtures";
import type { DataAgentReply } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";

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

function _createStoppableTurn(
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

function _createReply(text: string): DataAgentReply {
  return {
    text,
    state: createDataAgentRunState(),
    usage: {
      calls: 0,
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cost: 0,
    },
    modelIds: [],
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
  it("cancels the superseded ask before offline preparation can start an answer", async () => {
    const conversation = createFakeConversation();
    const preparation = Promise.withResolvers<void>();
    let preparationSignal: AbortSignal | undefined;
    vi.mocked(conversation.dataAgent.ask).mockImplementationOnce(
      async (_text, signal) => {
        preparationSignal = signal;
        await preparation.promise;
        signal?.throwIfAborted();
        return _createReply("Should have stopped");
      },
    );
    const conversations = new Map([["workspace-1:0", conversation]]);
    const createConversation = vi.fn(() => {
      return conversation;
    });
    const first = askConversationDataAgent({
      conversations,
      turn: { ...makeConversationTurn("How many?"), isOffline: true },
      createConversation,
    });
    const firstOutcome = first.catch((error: unknown) => {
      return error;
    });
    const followUp = askConversationDataAgent({
      conversations,
      turn: {
        ...makeConversationTurn(["How many?", "", "Only California?"]),
        isOffline: true,
      },
      createConversation,
    });
    try {
      expect(preparationSignal?.aborted).toBe(true);
    } finally {
      preparation.resolve();
      await Promise.all([firstOutcome, followUp]);
    }
    expect(await firstOutcome).toMatchObject({ name: "AbortError" });
  });

  it("recaps unsent offline questions with prior assistant context", async () => {
    const conversation = createFakeConversation();
    const history = ["Which states?", "CA, TX.", "How many?"];
    vi.mocked(conversation.dataAgent.ask).mockRejectedValueOnce(
      new DOMException("Stopped", "AbortError"),
    );
    const conversations = new Map<string, DataAgentConversation>();
    const createConversation = () => {
      return conversation;
    };
    await expect(
      askConversationDataAgent({
        conversations,
        turn: { ...makeConversationTurn(history), isOffline: true },
        createConversation,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    await askConversationDataAgent({
      conversations,
      turn: {
        ...makeConversationTurn([...history, "", "Only California?"]),
        isOffline: true,
      },
      createConversation,
    });
    expect(conversation.asked[0]).toBe(
      "Earlier in this conversation:\nUser: Which states?\nAssistant: CA, TX.\nUser: How many?\nAssistant: \n\nOnly California?",
    );
  });

  it("stops the agent's run when the turn's signal aborts", async () => {
    const conversation = _createConversationUntilAborted();
    const controller = new AbortController();
    const reply = askConversationDataAgent({
      conversations: new Map([["workspace-1:0", conversation]]),
      turn: _createStoppableTurn({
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
        turn: _createStoppableTurn({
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
        turn: _createStoppableTurn({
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

  it("leaves a newer ask running when an older turn stops while waiting for the previous ask", async () => {
    const controller = new AbortController();
    const firstAnswer = Promise.withResolvers<{ text: string }>();
    const newerAnswer = Promise.withResolvers<{ text: string }>();
    const conversation = createFakeConversation((text) => {
      return text === "First?" ? firstAnswer.promise : newerAnswer.promise;
    });
    const conversations = new Map([["workspace-1:0", conversation]]);
    const createConversation = vi.fn();
    const firstReply = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn("First?"),
      createConversation,
    });
    const newerReply = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn(["First?", "", "Newer?"]),
      createConversation,
    });
    const olderReply = askConversationDataAgent({
      conversations,
      turn: _createStoppableTurn({
        content: ["First?", "", "Older?"],
        abortSignal: controller.signal,
      }),
      createConversation,
    });
    const olderOutcome = olderReply.catch((error: unknown) => {
      return error;
    });

    try {
      expect(conversation.asked).toEqual(["First?"]);
      expect(conversation.dataAgent.agent.abort).toHaveBeenCalledOnce();
      controller.abort();
      firstAnswer.resolve({ text: "First answer." });

      await vi.waitFor(() => {
        expect(conversation.asked).toEqual(["First?", "Newer?"]);
      });
      expect(conversation.dataAgent.agent.abort).toHaveBeenCalledOnce();
      expect(await olderOutcome).toMatchObject({ name: "AbortError" });
    } finally {
      controller.abort();
      firstAnswer.resolve({ text: "First answer." });
      newerAnswer.resolve({ text: "Newer answer." });
      await Promise.all([firstReply, newerReply, olderOutcome]);
    }
  });

  it("does not start a replacement agent until the current ask settles", async () => {
    const original = createFakeConversation();
    const conversations = new Map([["workspace-1:0", original]]);
    const replacement = createFakeConversation();
    const createConversation = vi.fn(() => {
      return replacement;
    });
    await askConversationDataAgent({
      conversations,
      turn: makeConversationTurn(["First?", "First answer.", "Second?"]),
      createConversation,
    });
    const followUpAnswer = Promise.withResolvers<DataAgentReply>();
    vi.mocked(original.dataAgent.ask).mockReturnValueOnce(
      followUpAnswer.promise,
    );

    const followUp = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn([
        "First?",
        "First answer.",
        "Second?",
        "Second answer.",
        "Third?",
      ]),
      createConversation,
    });
    const rewind = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn("First?"),
      createConversation,
    });

    try {
      await Promise.resolve();
      expect([...conversations.values()]).toEqual([original]);
      expect(replacement.asked).toEqual([]);
    } finally {
      followUpAnswer.resolve(_createReply("Third answer."));
      await Promise.all([followUp, rewind]);
    }
    expect([...conversations.values()]).toEqual([replacement]);
    expect(replacement.asked).toEqual(["First?"]);
  });

  it("does not keep a stopped reply or mark its dashboard updates as heard", async () => {
    const conversation = _createConversationUntilAborted();
    const controller = new AbortController();
    const onReplied = vi.fn();
    const reply = askConversationDataAgent({
      conversations: new Map([["workspace-1:0", conversation]]),
      turn: _createStoppableTurn({
        content: "How many?",
        abortSignal: controller.signal,
      }),
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: noName,
          maskAssistantText: keepText,
          onReplied,
        };
      },
      createConversation: vi.fn(),
    });
    await vi.waitFor(() => {
      expect(conversation.asked).toHaveLength(1);
    });

    controller.abort();
    await reply;

    expect(conversation.lastAsk?.isKept).toBe(false);
    expect(onReplied).not.toHaveBeenCalled();
  });

  it("leaves a later turn's run alone when a finished turn's signal aborts", async () => {
    const conversation = createFakeConversation();
    const controller = new AbortController();
    const conversations = new Map([["workspace-1:0", conversation]]);
    const createConversation = vi.fn();
    await askConversationDataAgent({
      conversations,
      turn: _createStoppableTurn({
        content: "How many?",
        abortSignal: controller.signal,
      }),
      createConversation,
    });
    const laterAnswer = Promise.withResolvers<DataAgentReply>();
    vi.mocked(conversation.dataAgent.ask).mockReturnValueOnce(
      laterAnswer.promise,
    );
    const laterReply = askConversationDataAgent({
      conversations,
      turn: makeConversationTurn(["How many?", "Here it is.", "By week?"]),
      createConversation,
    });
    await vi.waitFor(() => {
      expect(conversation.activeAsk).toBeDefined();
    });

    controller.abort();
    laterAnswer.resolve(_createReply("Here it is by week."));

    expect(conversation.dataAgent.agent.abort).not.toHaveBeenCalled();
    await expect(laterReply).resolves.toMatchObject({
      content: [{ type: "text", text: "Here it is by week." }],
    });
  });
});
