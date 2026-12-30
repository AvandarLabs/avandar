// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import {
  askWithPageBlock,
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
  makeConversationTurn,
  type FakeConversation,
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

function _showing({
  sqls,
  app = "data_explorer",
}: {
  sqls: readonly string[];
  app?: "data_explorer" | "dashboards";
}): FakeConversation {
  const conversation = createFakeConversation(async () => {
    sqls.forEach((sql) => {
      conversation.lastShownQuery = { sql, app };
    });
    return { text: "Here it is." };
  });
  return conversation;
}

describe("askConversationDataAgent chat.sql_generated event", () => {
  beforeEach(() => {
    vi.mocked(AnalyticsClient.logEvent).mockClear();
  });

  it("logs one event with the shown query's length", async () => {
    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, _showing({ sqls: ["SELECT 1"] })]]),
      makeConversationTurn("How many?"),
    );

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
      event: "chat.sql_generated",
      workspaceId: "workspace-1",
      app: "data_explorer",
      payload: { sqlChars: 8 },
    });
  });

  it("logs one event for three queries, with the last one's length", async () => {
    await askWithPageBlock(
      new Map([
        [
          DEFAULT_CONVERSATION_KEY,
          _showing({ sqls: ["SELECT 1", "SELECT 22", "SELECT 333"] }),
        ],
      ]),
      makeConversationTurn("How many?"),
    );

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { sqlChars: 10 } }),
    );
  });

  it("names the app the host noted", async () => {
    await askWithPageBlock(
      new Map([
        [
          DEFAULT_CONVERSATION_KEY,
          _showing({ sqls: ["SELECT 1"], app: "dashboards" }),
        ],
      ]),
      makeConversationTurn("How many?"),
    );

    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({ app: "dashboards" }),
    );
  });

  it("logs nothing for an answer that showed no query", async () => {
    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, _showing({ sqls: [] })]]),
      makeConversationTurn("How many?"),
    );

    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("logs nothing when the ask rejects after showing a query", async () => {
    const conversation = createFakeConversation(async () => {
      conversation.lastShownQuery = { sql: "SELECT 1", app: "data_explorer" };
      throw new Error("model down");
    });

    await expect(
      askWithPageBlock(
        new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
        makeConversationTurn("How many?"),
      ),
    ).rejects.toThrow("model down");

    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("logs nothing for a turn that went stale", async () => {
    await askWithPageBlock(
      new Map([[DEFAULT_CONVERSATION_KEY, _showing({ sqls: ["SELECT 1"] })]]),
      {
        ...makeConversationTurn("How many?"),
        isStale: () => {
          return true;
        },
      },
    );

    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("does not log an earlier turn's query again", async () => {
    const conversation = _showing({ sqls: ["SELECT 1"] });
    const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);
    await askWithPageBlock(conversations, makeConversationTurn("How many?"));
    vi.mocked(conversation.dataAgent.ask).mockResolvedValueOnce({
      text: "Hello.",
    } as never);

    await askWithPageBlock(
      conversations,
      makeConversationTurn(["How many?", "Here it is.", "Thanks!"]),
    );

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
  });

  describe("when a newer message stops a run", () => {
    function _createStoppableQueryConversation(isShownAfterStop: boolean) {
      let finishFirstRun: (() => void) | undefined;
      const showFirstQuery = (): void => {
        conversation.lastShownQuery = {
          sql: "SELECT 1",
          app: "data_explorer",
        };
      };
      const conversation = createFakeConversation(async (text) => {
        if (text === "First?") {
          if (!isShownAfterStop) {
            showFirstQuery();
          }
          await new Promise<void>((resolve) => {
            finishFirstRun = resolve;
          });
          if (isShownAfterStop) {
            showFirstQuery();
          }
          return { text: "Stopped." };
        }
        conversation.lastShownQuery = {
          sql: "SELECT 22",
          app: "dashboards",
        };
        return { text: "Second." };
      });
      vi.mocked(conversation.dataAgent.agent.abort).mockImplementation(() => {
        finishFirstRun?.();
      });
      return {
        conversation,
        hasStartedFirstRun: () => {
          return finishFirstRun !== undefined;
        },
      };
    }

    async function _askAndStop(isShownAfterStop: boolean): Promise<void> {
      const { conversation, hasStartedFirstRun } =
        _createStoppableQueryConversation(isShownAfterStop);
      const conversations = new Map([[DEFAULT_CONVERSATION_KEY, conversation]]);

      const firstReply = askWithPageBlock(
        conversations,
        makeConversationTurn("First?"),
      );
      await vi.waitFor(() => {
        expect(hasStartedFirstRun()).toBe(true);
      });
      await Promise.all([
        firstReply,
        askWithPageBlock(
          conversations,
          makeConversationTurn(["First?", "Stopped.", "Second?"]),
        ),
      ]);
    }

    it("logs only the newer turn's query", async () => {
      await _askAndStop(false);

      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          app: "dashboards",
          payload: { sqlChars: 9 },
        }),
      );
    });

    it("logs no query the stopped run shows after the stop", async () => {
      await _askAndStop(true);

      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          app: "dashboards",
          payload: { sqlChars: 9 },
        }),
      );
    });
  });
});
