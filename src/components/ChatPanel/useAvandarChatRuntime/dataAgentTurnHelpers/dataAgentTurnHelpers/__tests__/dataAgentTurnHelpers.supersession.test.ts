import { assert, prop } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  askConversationDataAgent,
  buildConversationKey,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import {
  createFakeConversation,
  makeConversationTurn,
} from "./dataAgentTurnHelpers.fixtures";
import {
  deferredOwnership as _deferred,
  makeOwnershipTurn as _makeTurn,
  makeOwnershipConversation as _makeConversation,
} from "./dataAgentTurnHelpers.ownership.fixtures";
import type {
  AgentConversationState,
  DataAgentConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const CONVERSATION_KEY = buildConversationKey(_makeTurn());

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
      const ask = vi
        .fn()
        .mockImplementation(({ message }: { message: string }) => {
          return message === "Active first"
            ? active.promise
            : message === "Newest"
              ? newestReply.promise
              : Promise.resolve({ text: "Middle must not start", state: {} });
        });
      const conversations = new Map<string, DataAgentConversation>();
      const createConversation = vi.fn(
        (turnRef: AgentConversationState["turnRef"]) => {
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
      const originalConversation = conversations.get(CONVERSATION_KEY);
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
          ask.mock.calls.map(([{ message }]) => {
            return message;
          }),
        )
        .toEqual(["Active first", "Newest"]);
      expect
        .soft(conversations.get(CONVERSATION_KEY))
        .toBe(originalConversation);
      expect.soft(createConversation).toHaveBeenCalledTimes(1);
      // The newest turn waits for the ask the middle one already stopped.
      expect(abort).toHaveBeenCalledTimes(1);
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
        (turnRef: AgentConversationState["turnRef"]) => {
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
      const originalConversation = conversations.get(CONVERSATION_KEY);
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
      expect
        .soft(conversations.get(CONVERSATION_KEY))
        .toBe(originalConversation);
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
        createConversation: (turnRef) => {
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
    const newerAsk = vi
      .fn()
      .mockResolvedValue({ text: "Newer wins", state: {} });
    const newerAbort = vi.fn();

    // The older turn claims the workspace, then its runner reads the page.
    const turnOld = _makeTurn({ chatGeneration: 1 });
    const keyOld = buildConversationKey(turnOld);
    const seqOld = TurnOwnershipTracker.claimConversationTurnOwnership({
      conversations,
      key: keyOld,
      turn: turnOld,
    });
    assert(seqOld !== undefined, "Expected the older turn to claim first");

    // Newer generation starts and completes first without external AbortSignal.
    const turnNew = _makeTurn({ chatGeneration: 2 });
    const newResult = await askConversationDataAgent({
      conversations,
      turn: turnNew,
      createConversation: (ref) => {
        return _makeConversation({
          turnRef: ref,
          ask: newerAsk,
          abort: newerAbort,
        });
      },
    });
    expect(newResult.content).toEqual([{ type: "text", text: "Newer wins" }]);
    const newerConversation = conversations.get(buildConversationKey(turnNew));

    // Older setup finishes: creates nothing, keeps gen 2, returns empty.
    const createOlderConversation = vi.fn();
    const oldResult = await askConversationDataAgent({
      conversations,
      turn: turnOld,
      preclaimed: { key: keyOld, seq: seqOld },
      createConversation: createOlderConversation,
    });
    expect(oldResult.content).toEqual([]);
    expect(createOlderConversation).not.toHaveBeenCalled();
    expect(newerAbort).not.toHaveBeenCalled();
    expect(newerConversation).toBeDefined();
    expect(conversations.get(buildConversationKey(turnNew))).toBe(
      newerConversation,
    );
    expect(conversations.has(keyOld)).toBe(false);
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
      createConversation: (ref) => {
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
      createConversation: () => {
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
