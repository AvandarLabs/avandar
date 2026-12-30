import { prop } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import {
  deferredOwnership as _deferred,
  makeOwnershipTurn as _makeTurn,
  makeOwnershipConversation as _makeConversation,
} from "./dataAgentTurnHelpers.ownership.fixtures";
import type {
  AgentConversationState,
  DataAgentConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("dataAgentTurnHelpers ownership, supersession, and stop guards", () => {
  it.each([
    { isOffline: false, rewound: false },
    { isOffline: true, rewound: false },
    { isOffline: false, rewound: true },
    { isOffline: true, rewound: true },
  ])(
    "runs only the newest of three overlapping turns on the original conversation, offline=$isOffline rewound=$rewound",
    async ({ isOffline, rewound }) => {
      const active = _deferred<{ text: string; state: object }>();
      const newestReply = _deferred<{ text: string; state: object }>();
      const abort = vi.fn();
      const ask = vi.fn().mockImplementation((text: string) => {
        return text === "Active first"
          ? active.promise
          : text === "Newest"
            ? newestReply.promise
            : Promise.resolve({ text: "Middle must not start", state: {} });
      });
      const conversations = new Map<string, DataAgentConversation>();
      const createConversation = vi.fn(
        async (turnRef: AgentConversationState["turnRef"]) => {
          return _makeConversation({ turnRef, ask, abort });
        },
      );
      const first = _makeTurn({
        isOffline,
        apiMessages: [
          {
            __type: "ChatClientMessage",
            role: "user",
            content: "Active first",
          },
        ],
      });
      const firstRun = askConversationDataAgent({
        conversations,
        turn: first,
        createConversation,
      });
      await vi.waitFor(() => {
        return expect(ask).toHaveBeenCalledTimes(1);
      });
      const originalConversation = conversations.get("ws-1:1");
      const continuation = (text: string) => {
        return [
          ...first.apiMessages,
          {
            __type: "ChatClientMessage" as const,
            role: "assistant" as const,
            content: "Earlier answer",
          },
          {
            __type: "ChatClientMessage" as const,
            role: "user" as const,
            content: text,
          },
        ];
      };
      const middle = askConversationDataAgent({
        conversations,
        turn: _makeTurn({
          isOffline,
          apiMessages: rewound
            ? [
                {
                  __type: "ChatClientMessage",
                  role: "user",
                  content: "Middle rewind",
                },
              ]
            : continuation("Middle"),
        }),
        createConversation,
      });
      await vi.waitFor(() => {
        return expect(abort).toHaveBeenCalledTimes(1);
      });
      const newest = askConversationDataAgent({
        conversations,
        turn: _makeTurn({ isOffline, apiMessages: continuation("Newest") }),
        createConversation,
      });
      await vi.waitFor(() => {
        return expect(abort).toHaveBeenCalledTimes(2);
      });
      active.resolve({ text: "Retired first", state: {} });
      newestReply.resolve({ text: "Newest answer", state: {} });
      const [firstResult, middleResult, newestResult] = await Promise.all([
        firstRun,
        middle,
        newest,
      ]);
      expect.soft(firstResult.content).toEqual([]);
      expect.soft(middleResult.content).toEqual([]);
      expect
        .soft(newestResult.content)
        .toEqual([{ type: "text", text: "Newest answer" }]);
      expect
        .soft(
          ask.mock.calls.map(([text]) => {
            return text;
          }),
        )
        .toEqual(["Active first", "Newest"]);
      expect.soft(conversations.get("ws-1:1")).toBe(originalConversation);
      expect.soft(createConversation).toHaveBeenCalledTimes(1);
      expect(abort).toHaveBeenCalledTimes(2);
    },
  );

  it.each([false, true])(
    "retires a turn that becomes stale during the stop wait without a successor, offline=%s",
    async (isOffline) => {
      const active = _deferred<{ text: string; state: object }>();
      const ask = vi
        .fn()
        .mockReturnValueOnce(active.promise)
        .mockResolvedValue({ text: "Stale answer", state: {} });
      const abort = vi.fn();
      const conversations = new Map<string, DataAgentConversation>();
      const createConversation = vi.fn(
        async (turnRef: AgentConversationState["turnRef"]) => {
          return _makeConversation({ turnRef, ask, abort });
        },
      );
      const first = askConversationDataAgent({
        conversations,
        turn: _makeTurn({ isOffline }),
        createConversation,
      });
      await vi.waitFor(() => {
        return expect(ask).toHaveBeenCalledTimes(1);
      });
      const originalConversation = conversations.get("ws-1:1");
      let stale = false;
      const waiting = askConversationDataAgent({
        conversations,
        turn: _makeTurn({
          isOffline,
          isStale: () => {
            return stale;
          },
        }),
        createConversation,
      });
      await vi.waitFor(() => {
        return expect(abort).toHaveBeenCalledTimes(1);
      });
      stale = true;
      active.resolve({ text: "Retired first", state: {} });
      const results = await Promise.all([first, waiting]);
      expect.soft(results.map(prop("content"))).toEqual([[], []]);
      expect.soft(ask).toHaveBeenCalledTimes(1);
      expect.soft(createConversation).toHaveBeenCalledTimes(1);
      expect.soft(conversations.get("ws-1:1")).toBe(originalConversation);
      expect(abort).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])(
    "suppresses an active reply after a generation becomes stale without a successor, offline=%s",
    async (isOffline) => {
      const reply = _deferred<{ text: string; state: object }>();
      const ask = vi.fn().mockReturnValue(reply.promise);
      const abort = vi.fn();
      let stale = false;
      const pending = askConversationDataAgent({
        conversations: new Map(),
        turn: _makeTurn({
          isOffline,
          isStale: () => {
            return stale;
          },
        }),
        createConversation: async (turnRef) => {
          return _makeConversation({ turnRef, ask, abort });
        },
      });
      await vi.waitFor(() => {
        return expect(ask).toHaveBeenCalledTimes(1);
      });
      stale = true;
      reply.resolve({ text: "Stale answer", state: {} });
      expect.soft((await pending).content).toEqual([]);
      expect.soft(ask).toHaveBeenCalledTimes(1);
      expect(abort).not.toHaveBeenCalled();
    },
  );

  it("keeps a newer generation's conversation when an older generation's setup finishes last", async () => {
    const conversations = new Map<string, DataAgentConversation>();
    let resolveOlder!: (conversation: DataAgentConversation) => void;
    const olderAbort = vi.fn();
    const newerAsk = vi
      .fn()
      .mockResolvedValue({ text: "Newer wins", state: {} });
    const newerAbort = vi.fn();

    const turnOld = _makeTurn({ chatGeneration: 1 });
    const oldPromise = askConversationDataAgent({
      conversations,
      turn: turnOld,
      createConversation: () => {
        return new Promise((resolve) => {
          resolveOlder = resolve;
        });
      },
    });

    // Newer generation starts and completes first without external AbortSignal.
    const turnNew = _makeTurn({ chatGeneration: 2 });
    const newResult = await askConversationDataAgent({
      conversations,
      turn: turnNew,
      createConversation: async (ref) => {
        return _makeConversation({
          turnRef: ref,
          ask: newerAsk,
          abort: newerAbort,
        });
      },
    });
    expect(newResult.content).toEqual([{ type: "text", text: "Newer wins" }]);

    // Older setup resolves: aborts discarded conv, keeps gen 2, returns empty.
    resolveOlder(
      _makeConversation({
        turnRef: { current: turnOld },
        ask: vi.fn(),
        abort: olderAbort,
      }),
    );
    const oldResult = await oldPromise;
    expect(oldResult.content).toEqual([]);
    expect(olderAbort).toHaveBeenCalledTimes(1);
    expect(newerAbort).not.toHaveBeenCalled();
    expect(conversations.has("ws-1:2")).toBe(true);
    expect(conversations.has("ws-1:1")).toBe(false);
  });

  it("returns empty content and skips block memory when a superseded ask resolves late without external AbortSignal", async () => {
    let resolveFirst!: (reply: unknown) => void;
    const ask = vi
      .fn()
      .mockImplementationOnce(() => {
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      })
      .mockResolvedValueOnce({ text: "Fresh answer", state: {} });
    const conversations = new Map<string, DataAgentConversation>();
    const conversation = _makeConversation({
      turnRef: { current: _makeTurn() },
      ask,
    });

    const olderPromise = askConversationDataAgent({
      conversations,
      turn: _makeTurn(),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: "<current_page>Stale page</current_page>" },
          nameOf: () => {
            return "";
          },
          maskAssistantText: (text) => {
            return text;
          },
        };
      },
      createConversation: async (ref) => {
        conversation.turnRef = ref;
        return conversation;
      },
    });
    await vi.waitFor(() => {
      expect(resolveFirst).toBeDefined();
    });

    const newerPromise = askConversationDataAgent({
      conversations,
      turn: _makeTurn(),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: "<current_page>Live page</current_page>" },
          nameOf: () => {
            return "";
          },
          maskAssistantText: (text) => {
            return text;
          },
        };
      },
      createConversation: async () => {
        return conversation;
      },
    });

    resolveFirst({ text: "Stale answer", state: {} });
    const [olderResult, newerResult] = await Promise.all([
      olderPromise,
      newerPromise,
    ]);
    expect(olderResult.content).toEqual([]);
    expect(newerResult.content).toEqual([
      { type: "text", text: "Fresh answer" },
    ]);
    expect(conversation.lastPageBlock).toBe(
      "<current_page>Live page</current_page>",
    );
  });

  it("stops nonempty offline profiling on abort without caching partial profiles", async () => {
    let resolveSummary!: (rows: string[]) => void;
    const readColumnValues = vi
      .fn()
      .mockImplementationOnce(() => {
        return new Promise<string[]>((resolve) => {
          resolveSummary = resolve;
        });
      })
      .mockResolvedValue(["2\t2"]);
    const host = {
      showQuery: vi.fn(),
      readColumnValues,
      askUser: vi.fn(),
      approveValuesForModel: vi.fn().mockResolvedValue(true),
    };
    const llm = {
      complete: vi.fn().mockResolvedValue({
        text: JSON.stringify({ action: "reply", text: "Hi!" }),
        promptTokens: 1,
        completionTokens: 1,
      }),
    };
    const datasets = [
      {
        id: "ds-1",
        name: "Cases",
        columns: [{ name: "status", dataType: "VARCHAR" }],
      },
      {
        id: "ds-2",
        name: "Regions",
        columns: [{ name: "region", dataType: "VARCHAR" }],
      },
    ];
    const agent = createOfflineDataAgent({
      datasets,
      host,
      llm,
      models: { answer: "local-answer" },
      contextWindow: 4096,
      today: "2026-12-21",
    });

    const controller = new AbortController();
    const firstAsk = agent.ask("Hello", { signal: controller.signal });
    await vi.waitFor(() => {
      expect(resolveSummary).toBeDefined();
    });
    controller.abort();
    resolveSummary(["2\t2"]);
    await expect(firstAsk).rejects.toMatchObject({ name: "AbortError" });
    // Second dataset summary and distinct-value reads must not run after abort.
    expect(readColumnValues).toHaveBeenCalledTimes(1);

    // Successor turn runs profiling cleanly (no partial profile cached).
    readColumnValues.mockClear();
    await agent.ask("Hello");
    expect(readColumnValues.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
