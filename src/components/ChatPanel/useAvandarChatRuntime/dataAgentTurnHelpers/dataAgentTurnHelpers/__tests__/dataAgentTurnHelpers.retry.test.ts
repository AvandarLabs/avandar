// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { TRY_AGAIN_LINE } from "$/agent/pageContext/buildAgentTurnText";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { createAgentAskRecord } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import {
  askConversationDataAgent,
  buildConversationKey,
} from "../dataAgentTurnHelpers";
import {
  askWithPageBlock,
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
  keepText,
  makeConversationTurn,
  makeTurnWithRoles,
  noName,
} from "./dataAgentTurnHelpers.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return {
      waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("rows"),
      readAppliedSqlResult: () => {
        return { result: undefined };
      },
    };
  },
);

describe("askConversationDataAgent on Try again", () => {
  const KEY = DEFAULT_CONVERSATION_KEY;

  it("asks the same conversation the line after a kept hosted reply", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[KEY, conversation]]);

    await askWithPageBlock(conversations, makeConversationTurn("How many?"));
    await askWithPageBlock(conversations, makeConversationTurn("How many?"));

    expect(conversations.get(KEY)).toBe(conversation);
    expect(conversation.asked).toEqual([
      "How many?",
      `${TRY_AGAIN_LINE}\n\nHow many?`,
    ]);
    expect(conversation.dataAgent.agent.state.messages).toEqual(
      conversation.asked,
    );
  });

  it("asks again with no line after the ask was rejected", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[KEY, conversation]]);
    vi.mocked(conversation.dataAgent.ask).mockRejectedValueOnce(
      new Error("model down"),
    );
    await expect(
      askWithPageBlock(conversations, makeConversationTurn("How many?")),
    ).rejects.toThrow("model down");

    await askWithPageBlock(conversations, makeConversationTurn("How many?"));

    expect(conversations.get(KEY)).toBe(conversation);
    expect(conversation.asked).toEqual(["How many?"]);
  });

  it("asks again with no line after a reply the chat discarded", async () => {
    let isStale = false;
    const conversation = createFakeConversation(async () => {
      isStale = true;
      return { text: "Discarded." };
    });
    const conversations = new Map([[KEY, conversation]]);
    const discarded = await askWithPageBlock(conversations, {
      ...makeConversationTurn("How many?"),
      isStale: () => {
        return isStale;
      },
    });

    await askWithPageBlock(conversations, makeConversationTurn("How many?"));

    expect(discarded).toEqual({ content: [] });
    expect(conversation.asked).toEqual(["How many?", "How many?"]);
  });

  it("sends an offline Try again with no line", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[KEY, conversation]]);
    const offlineTurn = {
      ...makeConversationTurn("How many?"),
      isOffline: true,
    };

    await askWithPageBlock(conversations, offlineTurn);
    await askWithPageBlock(conversations, { ...offlineTurn });

    expect(conversations.get(KEY)).toBe(conversation);
    expect(conversation.asked).toEqual(["How many?", "How many?"]);
  });

  it.each([
    ["a follow-up", ["How many?", "Here it is.", "And deaths?"]],
    [
      "a card answer",
      ["How many?", "Which state?", "[Clarification answer: Ohio]"],
    ],
    [
      "a view change",
      [
        "How many?",
        "Here it is.",
        ChatViewEvent.format({
          app: "dashboards",
          route: "/acme/dashboards",
        }),
      ],
    ],
  ])(
    "asks %s on the same conversation with no line",
    async (_label, thread) => {
      const conversation = createFakeConversation();
      const conversations = new Map([[KEY, conversation]]);

      await askWithPageBlock(conversations, makeConversationTurn("How many?"));
      await askWithPageBlock(conversations, makeConversationTurn(thread));

      expect(conversations.get(KEY)).toBe(conversation);
      expect(conversation.asked[1]).not.toContain(TRY_AGAIN_LINE);
    },
  );

  it("starts a new conversation from the recap when the thread rewinds", async () => {
    const oldConversation = createFakeConversation();
    const newConversation = createFakeConversation();
    const conversations = new Map<string, DataAgentConversation>([
      [KEY, oldConversation],
    ]);
    const askThread = (thread: readonly string[]) => {
      return askConversationDataAgent({
        conversations,
        turn: makeConversationTurn(thread),
        buildTurnInputs: () => {
          return { blocks: {}, nameOf: noName, maskAssistantText: keepText };
        },
        createConversation: () => {
          return newConversation;
        },
      });
    };
    const second = ["How many?", "Here it is.", "And deaths?"];

    await askThread(["How many?"]);
    await askThread(second);
    await askThread([...second, "Here it is.", "And cases?"]);
    await askThread(second);

    expect(oldConversation.dataAgent.agent.abort).toHaveBeenCalledTimes(1);
    expect(conversations.get(KEY)).toBe(newConversation);
    expect(newConversation.asked).toEqual([
      "Earlier in this conversation:\nUser: How many?\nAssistant: Here it is.\n\nAnd deaths?",
    ]);
  });

  it("asks a new chat's same question with no line", async () => {
    const newChat = createFakeConversation();
    const conversations = new Map<string, DataAgentConversation>([
      [KEY, createFakeConversation()],
    ]);
    await askWithPageBlock(conversations, makeConversationTurn("How many?"));

    await askConversationDataAgent({
      conversations,
      turn: makeConversationTurn("How many?", 1),
      createConversation: () => {
        return newChat;
      },
    });

    expect(newChat.asked).toEqual(["How many?"]);
  });

  it("records no ask for a run whose conversation moved to another turn", async () => {
    const conversation = createFakeConversation(async () => {
      conversation.turnRef.current = makeConversationTurn("Newer?");
      return { text: "Stopped." };
    });

    await askWithPageBlock(
      new Map([[KEY, conversation]]),
      makeConversationTurn("First?"),
    );

    expect(conversation.lastAsk).toBeUndefined();
  });

  it("ends with the newer turn's record after a run it stopped settles", async () => {
    let finishFirstRun: (() => void) | undefined;
    const conversation = createFakeConversation(async (text) => {
      if (text === "First?") {
        await new Promise<void>((resolve) => {
          finishFirstRun = resolve;
        });
        return { text: "Stopped." };
      }
      return { text: "Second." };
    });
    vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
      finishFirstRun?.();
    });
    const conversations = new Map([[KEY, conversation]]);
    const secondTurn = makeConversationTurn(["First?", "Stopped.", "Second?"]);

    const firstReply = askWithPageBlock(
      conversations,
      makeConversationTurn("First?"),
    );
    const secondReply = askWithPageBlock(conversations, secondTurn);
    await Promise.all([firstReply, secondReply]);

    expect(conversation.lastAsk).toEqual(
      createAgentAskRecord({
        apiMessages: secondTurn.apiMessages,
        isKept: true,
      }),
    );
    expect(conversation.asked).toEqual(["First?", "Second?"]);
  });

  describe("after a newer message stopped a run", () => {
    async function _askStoppedThenNewer() {
      let finishFirstRun: (() => void) | undefined;
      const conversation = createFakeConversation(async (text) => {
        if (text === "First?") {
          await new Promise<void>((resolve) => {
            finishFirstRun = resolve;
          });
          return { text: "Stopped." };
        }
        return { text: "Answered." };
      });
      vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
        finishFirstRun?.();
      });
      const conversations = new Map<string, DataAgentConversation>([
        [KEY, conversation],
      ]);
      const createConversation = vi.fn(() => {
        return createFakeConversation();
      });
      const askTurn = (turn: DataAgentTurnOptions) => {
        return askConversationDataAgent({
          conversations,
          turn,
          createConversation,
        });
      };
      await Promise.all([
        askTurn(makeConversationTurn("First?")),
        askTurn(
          makeTurnWithRoles([
            ["user", "First?"],
            ["user", "Second?"],
          ]),
        ),
      ]);
      return { conversation, conversations, createConversation, askTurn };
    }

    it("asks a follow-up on the same conversation once the stopped reply lands", async () => {
      const { conversation, conversations, createConversation, askTurn } =
        await _askStoppedThenNewer();

      await askTurn(
        makeConversationTurn([
          "First?",
          "Stopped.",
          "Second?",
          "Answered.",
          "Third?",
        ]),
      );

      expect(createConversation).not.toHaveBeenCalled();
      expect(conversations.get(KEY)).toBe(conversation);
      expect(conversation.asked.at(-1)).toBe("Third?");
    });

    it("sends the Try again line when the newer answer is retried", async () => {
      const { conversation, conversations, createConversation, askTurn } =
        await _askStoppedThenNewer();

      await askTurn(makeConversationTurn(["First?", "Stopped.", "Second?"]));

      expect(createConversation).not.toHaveBeenCalled();
      expect(conversations.get(KEY)).toBe(conversation);
      expect(conversation.asked.at(-1)).toBe(`${TRY_AGAIN_LINE}\n\nSecond?`);
    });
  });

  it("discards chart failure fallback and results from a superseded ask", async () => {
    const firstDone = Promise.withResolvers<{
      text: string;
      failure?: string;
    }>();
    const conversation = createFakeConversation(async (text) => {
      if (text === "First?") {
        conversation.results.push(
          AgentQueryResult.create({ sql: "SELECT 1", title: "old" }),
        );
        return firstDone.promise;
      }
      return { text: "Second." };
    });
    vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
      firstDone.resolve({ text: "", failure: "chart_not_built" });
    });
    const conversations = new Map([[KEY, conversation]]);
    const first = askWithPageBlock(
      conversations,
      makeConversationTurn("First?"),
    );
    const second = askWithPageBlock(
      conversations,
      makeConversationTurn(["First?", "", "Second?"]),
    );

    expect(await first).toEqual({ content: [] });
    expect(await second).toEqual({
      content: [{ type: "text", text: "Second." }],
    });
    expect(conversation.resultsByTurn.flat()).toEqual([]);
  });

  it("turns a superseded network failure into AbortError before answering its replacement", async () => {
    const errorDone = Promise.withResolvers<{ text: string }>();
    const errorConversation = createFakeConversation(async (text) => {
      return text === "Err?" ? errorDone.promise : { text: "Ok." };
    });
    vi.mocked(errorConversation.dataAgent.agent.abort).mockImplementation(
      () => {
        errorDone.reject(new TypeError("Failed to fetch"));
      },
    );
    const errorMap = new Map([[KEY, errorConversation]]);
    const failing = askWithPageBlock(errorMap, makeConversationTurn("Err?"));
    const replacement = askWithPageBlock(
      errorMap,
      makeConversationTurn(["Err?", "", "Ok?"]),
    );

    await expect(failing).rejects.toMatchObject({ name: "AbortError" });
    expect(await replacement).toEqual({
      content: [{ type: "text", text: "Ok." }],
    });
  });

  it("prevents a stale earlier-generation turn from evicting or aborting the active conversation", async () => {
    const active = createFakeConversation();
    const activeTurn = makeConversationTurn("Active?", 1);
    const activeKey = buildConversationKey(activeTurn);
    const conversations = new Map([[activeKey, active]]);
    const staleTurn = {
      ...makeConversationTurn("Stale?", 0),
      isStale: () => {
        return true;
      },
    };
    const createConversation = vi.fn(() => {
      return createFakeConversation();
    });

    const result = await askConversationDataAgent({
      conversations,
      turn: staleTurn,
      createConversation,
    });

    expect(result).toEqual({ content: [] });
    expect(createConversation).not.toHaveBeenCalled();
    expect(active.dataAgent.agent.abort).not.toHaveBeenCalled();
    expect(conversations.get(activeKey)).toBe(active);
  });
});
