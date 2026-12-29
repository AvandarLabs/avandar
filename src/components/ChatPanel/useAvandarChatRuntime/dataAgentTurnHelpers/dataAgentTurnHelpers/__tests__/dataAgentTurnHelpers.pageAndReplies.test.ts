// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  askWithPageBlock,
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
  keepText,
  makeConversationTurn,
  noName,
  PAGE_BLOCK,
} from "./dataAgentTurnHelpers.fixtures";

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

describe("askConversationDataAgent page blocks and replies", () => {
  it("sends the page block first, then 'unchanged' on the same page", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);

    await askWithPageBlock(
      conversations,
      makeConversationTurn("How many?"),
      PAGE_BLOCK,
    );
    await askWithPageBlock(
      conversations,
      makeConversationTurn(["How many?", "Here it is.", "And deaths?"]),
      PAGE_BLOCK,
    );

    expect(conversation.asked[0]).toBe(`${PAGE_BLOCK}\n\nHow many?`);
    expect(conversation.asked[1]).toContain(
      "Unchanged since the last message.",
    );
  });

  it("sends the full block again when the page changes", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    const dashboardBlock = "<current_page>\nPage: Dashboard\n</current_page>";

    await askWithPageBlock(
      conversations,
      makeConversationTurn("How many?"),
      PAGE_BLOCK,
    );
    await askWithPageBlock(
      conversations,
      makeConversationTurn(["How many?", "Here it is.", "And here?"]),
      dashboardBlock,
    );

    expect(conversation.asked[1]).toBe(`${dashboardBlock}\n\nAnd here?`);
  });

  it("resends a block the agent never took", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    const dashboardBlock = "<current_page>\nPage: Dashboard\n</current_page>";
    await askWithPageBlock(
      conversations,
      makeConversationTurn("How many?"),
      PAGE_BLOCK,
    );
    vi.mocked(conversation.dataAgent.ask).mockRejectedValueOnce(
      new Error("model down"),
    );

    await expect(
      askWithPageBlock(
        conversations,
        makeConversationTurn(["How many?", "Here it is.", "And here?"]),
        dashboardBlock,
      ),
    ).rejects.toThrow("model down");

    expect(conversation.lastPageBlock).toBe(PAGE_BLOCK);
    await askWithPageBlock(
      conversations,
      makeConversationTurn(["How many?", "Here it is.", "And here?"]),
      dashboardBlock,
    );
    expect(conversation.lastPageBlock).toBe(dashboardBlock);
    expect(conversation.asked.at(-1)).toBe(`${dashboardBlock}\n\nAnd here?`);
  });

  it("remembers a block the agent took and then failed to answer", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    const dashboardBlock = "<current_page>\nPage: Dashboard\n</current_page>";
    await askWithPageBlock(
      conversations,
      makeConversationTurn("How many?"),
      dashboardBlock,
    );
    conversation.dataAgent.ask = vi.fn(async ({ message }) => {
      (conversation.dataAgent.agent.state.messages as unknown[]).push(message);
      throw new Error("model down");
    });

    await expect(
      askWithPageBlock(
        conversations,
        makeConversationTurn(["How many?", "Here it is.", "And here?"]),
        PAGE_BLOCK,
      ),
    ).rejects.toThrow("model down");

    expect(conversation.lastPageBlock).toBe(PAGE_BLOCK);
  });

  it("sends the page in full on the turn after a failed turn on another page", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    const dashboardBlock = "<current_page>\nPage: Dashboard\n</current_page>";
    const fakeAsk = conversation.dataAgent.ask;
    await askWithPageBlock(
      conversations,
      makeConversationTurn("How many?"),
      dashboardBlock,
    );
    conversation.dataAgent.ask = vi.fn(async ({ message }) => {
      (conversation.dataAgent.agent.state.messages as unknown[]).push(message);
      throw new Error("model down");
    });
    await expect(
      askWithPageBlock(
        conversations,
        makeConversationTurn(["How many?", "Here it is.", "And here?"]),
        PAGE_BLOCK,
      ),
    ).rejects.toThrow("model down");
    conversation.dataAgent.ask = fakeAsk;

    await askWithPageBlock(
      conversations,
      makeConversationTurn([
        "How many?",
        "Here it is.",
        "And here?",
        "Could not answer.",
        "And back?",
      ]),
      dashboardBlock,
    );

    expect(conversation.asked.at(-1)).toBe(`${dashboardBlock}\n\nAnd back?`);
  });

  it("remembers the tray a failed turn took", async () => {
    const conversation = createFakeConversation();
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    conversation.dataAgent.ask = vi.fn(async ({ message }) => {
      (conversation.dataAgent.agent.state.messages as unknown[]).push(message);
      throw new Error("model down");
    });

    await expect(
      askConversationDataAgent({
        conversations,
        turn: makeConversationTurn("How many?"),
        buildTurnInputs: () => {
          return {
            blocks: { attachedBlock: "<attached>\nA\n</attached>" },
            nameOf: noName,
            maskAssistantText: keepText,
          };
        },
        createConversation: vi.fn(),
      }),
    ).rejects.toThrow("model down");

    expect(conversation.lastAttachedBlock).toBe("<attached>\nA\n</attached>");
  });

  it("clears the previous turn's question card", async () => {
    const turn = makeConversationTurn("How many?");

    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, createFakeConversation()]]),
      turn,
    );

    expect(turn.chatPanelDispatch.setPendingClarification).toHaveBeenCalledWith(
      undefined,
    );
  });

  it("returns the reply with this turn's results as data parts", async () => {
    const conversation = createFakeConversation();
    conversation.results.push(
      AgentQueryResult.create({ sql: "SELECT 0", title: "old" }),
    );

    const reply = await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      makeConversationTurn("How many?"),
    );

    expect(reply.content).toEqual([
      { type: "text", text: "Here it is." },
      AgentQueryResult.toDataPart(
        AgentQueryResult.create({ sql: "SELECT 1", title: "t" }),
      ),
    ]);
  });

  describe("a reply that holds a placeholder", () => {
    const MODEL_TEXT = "<value 1> has 2 visits.";

    function _askWithUnmask(
      unmaskReplyText: ((text: string) => string) | undefined,
    ) {
      return askConversationDataAgent({
        conversations: new Map([
          [
            DEFAULT_CONVERSATION_KEY,
            createFakeConversation(async () => {
              return { text: MODEL_TEXT };
            }),
          ],
        ]),
        turn: makeConversationTurn("How many visits?"),
        buildTurnInputs: () => {
          return {
            blocks: {},
            nameOf: noName,
            maskAssistantText: keepText,
            unmaskReplyText,
          };
        },
        createConversation: vi.fn(),
      });
    }

    function _unmaskJane(text: string): string {
      return text.replaceAll("<value 1>", "Jane Doe");
    }

    it("shows the real value on a hosted turn", async () => {
      const reply = await _askWithUnmask(_unmaskJane);

      expect(reply.content?.[0]).toEqual({
        type: "text",
        text: "Jane Doe has 2 visits.",
      });
    });

    it("keeps the text the model wrote beside the real text, for the next request", async () => {
      const reply = await _askWithUnmask(_unmaskJane);

      expect(
        HostedAnswerText.getModelText({
          text: "Jane Doe has 2 visits.",
          metadata: reply.metadata,
        }),
      ).toBe(MODEL_TEXT);
    });

    it("leaves a device turn's reply as written, with no kept text", async () => {
      const reply = await _askWithUnmask(undefined);

      expect(reply).toEqual({
        content: [{ type: "text", text: MODEL_TEXT }],
      });
    });

    it("keeps no model text when the vault holds no value for the placeholder", async () => {
      const reply = await _askWithUnmask(keepText);

      expect(reply).toEqual({
        content: [{ type: "text", text: MODEL_TEXT }],
      });
    });
  });

  it("starts with card lines, then marks them heard after the reply", async () => {
    const cardLine =
      "<dashboard_card>Cancelled: nothing was added.</dashboard_card>";
    const card = AgentDashboardBlock.create({
      block: { kind: "heading", text: "Visits" },
      summary: "Added a heading.",
      candidates: [{ id: "d-1", name: "Clinic visits" }],
    } as never);
    const onReplied = vi.fn();
    const conversation = createFakeConversation(async () => {
      expect(onReplied).not.toHaveBeenCalled();
      conversation.dashboardCards.push(card);
      return { text: "Done." };
    });

    const reply = await askConversationDataAgent({
      conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      turn: makeConversationTurn("Add a heading"),
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: noName,
          maskAssistantText: keepText,
          dashboardCardLines: [cardLine],
          onReplied,
        };
      },
      createConversation: vi.fn(),
    });

    expect(conversation.asked[0]).toBe(`${cardLine}\n\nAdd a heading`);
    expect(onReplied).toHaveBeenCalledTimes(1);
    expect(reply.content).toEqual([
      { type: "text", text: "Done." },
      AgentDashboardBlock.toDataPart(card),
    ]);
  });

  describe("when the chat has moved on during the ask", () => {
    function _askWithStaleness(options: {
      isStale: () => boolean;
      onReplied: () => void;
    }): Promise<unknown> {
      const { isStale, onReplied } = options;
      return askConversationDataAgent({
        conversations: new Map([
          [DEFAULT_CONVERSATION_KEY, createFakeConversation()],
        ]),
        turn: { ...makeConversationTurn("Add a heading"), isStale },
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
      });
    }

    it("keeps card lines unheard when the reply is discarded", async () => {
      const onReplied = vi.fn();

      await _askWithStaleness({
        isStale: () => {
          return true;
        },
        onReplied,
      });

      expect(onReplied).not.toHaveBeenCalled();
    });

    it("marks card lines heard when the chat is still current", async () => {
      const onReplied = vi.fn();

      await _askWithStaleness({
        isStale: () => {
          return false;
        },
        onReplied,
      });

      expect(onReplied).toHaveBeenCalledTimes(1);
    });
  });
});
