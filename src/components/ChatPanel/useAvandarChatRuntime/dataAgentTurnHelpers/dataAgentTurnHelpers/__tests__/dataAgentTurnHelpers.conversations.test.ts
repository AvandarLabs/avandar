// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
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
  noName,
  PAGE_BLOCK,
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

describe("askConversationDataAgent conversations and interruptions", () => {
  it("asks the conversation it creates on the first turn", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map<string, DataAgentConversation>();
    const createConversation = vi.fn(() => {
      return conversation;
    });
    const turn = makeConversationTurn("How many?");

    await askConversationDataAgent({ conversations, turn, createConversation });

    expect(createConversation).toHaveBeenCalledWith({ current: turn });
    expect(conversations.get(DEFAULT_CONVERSATION_KEY)).toBe(conversation);
    expect(conversation.asked).toEqual(["How many?"]);
  });

  it("starts a new agent with the page block, then a recap", async () => {
    const conversation = createFakeConversation();

    await askConversationDataAgent({
      conversations: new Map(),
      turn: makeConversationTurn(["How many?", "42.", "And deaths?"]),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: PAGE_BLOCK },
          nameOf: noName,
          maskAssistantText: keepText,
        };
      },
      createConversation: () => {
        return conversation;
      },
    });

    expect(conversation.asked[0]).toBe(
      `${PAGE_BLOCK}\n\nEarlier in this conversation:\n` +
        "User: How many?\nAssistant: 42.\n\nAnd deaths?",
    );
  });

  it("leaves a case's id out of the recap", async () => {
    const individualId = "33333333-3333-4333-8333-333333333333";
    const caseView = ChatViewEvent.format({
      app: "other",
      route: `/acme/individual-manager/c1/${individualId}`,
    });
    const conversation = createFakeConversation();

    await askConversationDataAgent({
      conversations: new Map(),
      turn: makeConversationTurn([caseView, "42.", "And deaths?"]),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: PAGE_BLOCK },
          nameOf: noName,
          maskAssistantText: keepText,
        };
      },
      createConversation: () => {
        return conversation;
      },
    });

    expect(conversation.asked[0]).toContain("individual-manager/c1/<case>");
    expect(conversation.asked[0]).not.toContain(individualId);
  });

  it("builds the page block from the conversation it asks", async () => {
    const conversation = createFakeConversation();
    const buildTurnInputs = vi.fn(() => {
      return {
        blocks: { pageBlock: PAGE_BLOCK },
        nameOf: noName,
        maskAssistantText: keepText,
      };
    });

    await askConversationDataAgent({
      conversations: new Map(),
      turn: makeConversationTurn("How many?"),
      buildTurnInputs,
      createConversation: () => {
        return conversation;
      },
    });

    expect(buildTurnInputs).toHaveBeenCalledWith(conversation, { isNew: true });
    expect(conversation.asked[0]).toBe(`${PAGE_BLOCK}\n\nHow many?`);
  });

  it("masks each assistant reply in the recap", async () => {
    const conversation = createFakeConversation();

    await askConversationDataAgent({
      conversations: new Map(),
      turn: makeConversationTurn([
        "Who?",
        "Jane Doe visits has two rows.",
        "Total?",
      ]),
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: noName,
          maskAssistantText: (text) => {
            return text.replace("Jane Doe", "<value 1>");
          },
        };
      },
      createConversation: () => {
        return conversation;
      },
    });

    expect(conversation.asked[0]).toBe(
      "Earlier in this conversation:\nUser: Who?\n" +
        "Assistant: <value 1> visits has two rows.\n\nTotal?",
    );
  });

  it("sends the attached and mentioned blocks and names each mention", async () => {
    const conversation = createFakeConversation();
    const ref = {
      gadgetType: "dataset",
      gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      subId: null,
    } as const;
    const token = ChatMentionToken.buildToken(ref);
    const nameOf = vi.fn(() => {
      return "US deaths";
    });

    await askConversationDataAgent({
      conversations: new Map(),
      turn: makeConversationTurn([`About ${token}?`, "42.", `And ${token}?`]),
      buildTurnInputs: () => {
        return {
          blocks: {
            attachedBlock: "<attached>\nA\n</attached>",
            mentionedBlock: "<mentioned>\nM\n</mentioned>",
          },
          nameOf,
          maskAssistantText: keepText,
        };
      },
      createConversation: () => {
        return conversation;
      },
    });

    expect(nameOf).toHaveBeenCalledWith(ref);
    expect(conversation.asked[0]).toBe(
      "<attached>\nA\n</attached>\n\n<mentioned>\nM\n</mentioned>\n\n" +
        'Earlier in this conversation:\nUser: About @"US deaths"?\n' +
        'Assistant: 42.\n\nAnd @"US deaths"?',
    );
    expect(conversation.lastAttachedBlock).toBe("<attached>\nA\n</attached>");
  });

  it("drops and stops the workspace's older chats when a new chat starts", async () => {
    const otherWorkspaceKey = buildConversationKey({
      workspaceId: "workspace-2" as DataAgentTurnOptions["workspaceId"],
      currentUser: undefined,
      sessionId: undefined,
      chatGeneration: 0,
    });
    const nextGenerationKey = buildConversationKey(
      makeConversationTurn("How many?", 1),
    );
    const olderChat = createFakeConversation();
    const conversations = new Map<string, DataAgentConversation>([
      [DEFAULT_CONVERSATION_KEY, olderChat],
      [otherWorkspaceKey, createFakeConversation()],
    ]);
    const conversation = createFakeConversation();

    await askConversationDataAgent({
      conversations,
      turn: makeConversationTurn("How many?", 1),
      createConversation: () => {
        return conversation;
      },
    });

    expect([...conversations.keys()]).toEqual([
      otherWorkspaceKey,
      nextGenerationKey,
    ]);
    expect(olderChat.dataAgent.agent.abort).toHaveBeenCalledTimes(1);
  });

  it("keeps a stopped turn's late results out of the next turn", async () => {
    let firstTurnResults: DataAgentConversation["results"] = [];
    let finishFirstRun: (() => void) | undefined;
    const conversation = createFakeConversation(async (text) => {
      if (text === "First?") {
        firstTurnResults = conversation.results;
        await new Promise<void>((resolve) => {
          finishFirstRun = resolve;
        });
        return { text: "Stopped." };
      }
      // A query the stopped run started finishes during this turn.
      firstTurnResults.push(
        AgentQueryResult.create({ sql: "SELECT 1", title: "late" }),
      );
      conversation.results.push(
        AgentQueryResult.create({ sql: "SELECT 2", title: "second" }),
      );
      return { text: "Second." };
    });
    vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
      finishFirstRun?.();
    });
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);

    const firstReply = askWithPageBlock(
      conversations,
      makeConversationTurn("First?"),
    );
    await vi.waitFor(() => {
      expect(conversation.asked).toEqual(["First?"]);
    });
    const secondReply = askWithPageBlock(
      conversations,
      makeConversationTurn(["First?", "Stopped.", "Second?"]),
    );
    await firstReply;

    expect((await secondReply).content).toEqual([
      { type: "text", text: "Second." },
      AgentQueryResult.toDataPart(
        AgentQueryResult.create({ sql: "SELECT 2", title: "second" }),
      ),
    ]);
  });

  it("stops a run still in progress before the next turn starts", async () => {
    let finishFirstRun: (() => void) | undefined;
    const conversation = createFakeConversation(async (text) => {
      if (text === "First?") {
        conversation.results.push(
          AgentQueryResult.create({ sql: "SELECT 1", title: "first" }),
        );
        await new Promise<void>((resolve) => {
          finishFirstRun = resolve;
        });
        return { text: "Stopped." };
      }
      conversation.results.push(
        AgentQueryResult.create({ sql: "SELECT 2", title: "second" }),
      );
      return { text: "Second." };
    });
    vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
      finishFirstRun?.();
    });
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    const secondTurn = makeConversationTurn(["First?", "Stopped.", "Second?"]);

    const firstReply = askWithPageBlock(
      conversations,
      makeConversationTurn("First?"),
    );
    await vi.waitFor(() => {
      expect(conversation.asked).toEqual(["First?"]);
    });
    const secondReply = askWithPageBlock(conversations, secondTurn);

    expect((await firstReply).content).toEqual([]);
    expect((await secondReply).content).toEqual([
      { type: "text", text: "Second." },
      AgentQueryResult.toDataPart(
        AgentQueryResult.create({ sql: "SELECT 2", title: "second" }),
      ),
    ]);
    expect(conversation.dataAgent.agent.abort).toHaveBeenCalledTimes(1);
    expect(conversation.turnRef.current).toBe(secondTurn);
    expect(conversation.activeAsk).toBeUndefined();
  });

  describe("when the agent could not build the chart", () => {
    function _askWithChartFailure(failure: "chart_not_built" | undefined) {
      const conversation = createFakeConversation(async () => {
        return { text: failure ? "" : "Here it is.", failure };
      });
      return askConversationDataAgent({
        conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
        turn: {
          ...makeConversationTurn("Add a chart"),
          copy: { chartNotBuilt: "Translated: chart not built." },
        },
        createConversation: vi.fn(),
      });
    }

    it("shows the translated copy as the reply", async () => {
      const reply = await _askWithChartFailure("chart_not_built");

      expect(reply.content).toEqual([
        { type: "text", text: "Translated: chart not built." },
      ]);
    });

    it("leaves an ordinary reply as the agent wrote it", async () => {
      const reply = await _askWithChartFailure(undefined);

      expect(reply.content).toEqual([{ type: "text", text: "Here it is." }]);
    });
  });

  it("keeps card lines unheard when the agent fails to reply", async () => {
    const onReplied = vi.fn();
    const conversation = createFakeConversation(async () => {
      throw new Error("model down");
    });

    await expect(
      askConversationDataAgent({
        conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
        turn: makeConversationTurn("Add a heading"),
        buildTurnInputs: () => {
          return {
            blocks: {},
            nameOf: noName,
            maskAssistantText: keepText,
            dashboardCardLines: ["<dashboard_card>x</dashboard_card>"],
            onReplied,
          };
        },
        createConversation: vi.fn(),
      }),
    ).rejects.toThrow("model down");

    expect(onReplied).not.toHaveBeenCalled();
  });

  it("gives each turn its own list of dashboard cards", async () => {
    const conversation = createFakeConversation();
    const staleCards = conversation.dashboardCards;

    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      makeConversationTurn("How many?"),
    );

    expect(conversation.dashboardCards).not.toBe(staleCards);
    expect(conversation.dashboardCards).toEqual([]);
  });
});
