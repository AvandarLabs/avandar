import { describe, expect, it, vi } from "vitest";
import { createConversationAgentHost } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { makeOwnershipTurn as _makeTurn } from "./dataAgentTurnHelpers.ownership.fixtures";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { LocalLlmCompletion } from "@/lib/agent/localModels/LocalLlm";

function _makeAbortableConversation(options: {
  ask: ReturnType<typeof vi.fn>;
  abort: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  return {
    sqlVault: {} as never,
    turnRef: { current: _makeTurn() },
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: {
      agent: { abort: options.abort, state: { messages: [] } } as never,
      ask: options.ask,
    },
  };
}

function _askAbortableTurn(options: {
  conversations: Map<string, DataAgentConversation>;
  conversation: DataAgentConversation;
  turn: DataAgentTurnOptions;
  onReplied: () => void;
}): ReturnType<typeof askConversationDataAgent> {
  const { conversations, conversation, turn, onReplied } = options;
  return askConversationDataAgent({
    conversations,
    turn,
    buildTurnInputs: () => {
      return {
        blocks: {},
        nameOf: () => {
          return "";
        },
        maskAssistantText: (text) => {
          return text;
        },
        onReplied,
      };
    },
    createConversation: async (turnRef) => {
      conversation.turnRef = turnRef;
      return conversation;
    },
  });
}

function _startAbortableTurn() {
  const logSpy = vi
    .spyOn(AnalyticsClient, "logEvent")
    .mockResolvedValue(undefined);
  const abort = vi.fn();
  let resolveFirst!: (value: unknown) => void;
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const ask = vi
    .fn()
    .mockImplementationOnce(() => {
      markStarted();
      return new Promise((resolve) => {
        resolveFirst = resolve;
      });
    })
    .mockResolvedValueOnce({ text: "Second answer", state: {} });
  const conversations = new Map<string, DataAgentConversation>();
  const conversation = _makeAbortableConversation({ ask, abort });
  const onReplied = vi.fn();
  const controller1 = new AbortController();
  const turn1 = _makeTurn({ abortSignal: controller1.signal });

  const firstPromise = _askAbortableTurn({
    conversations,
    conversation,
    turn: turn1,
    onReplied,
  });

  return {
    logSpy,
    abort,
    started,
    conversations,
    conversation,
    onReplied,
    controller1,
    firstPromise,
    finishFirst: () => {
      resolveFirst({ text: "Late first answer", state: {} });
    },
  };
}

describe("askConversationDataAgent abortSignal lifecycle", () => {
  it("does not start a pre-aborted turn", async () => {
    const controller = new AbortController();
    controller.abort();
    const createConversation = vi.fn();
    await expect(
      askConversationDataAgent({
        conversations: new Map(),
        turn: _makeTurn({ abortSignal: controller.signal }),
        createConversation,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(createConversation).not.toHaveBeenCalled();
  });

  it("aborts the agent and skips analytics and onReplied when the active turn is aborted", async () => {
    const {
      logSpy,
      abort,
      started,
      conversation,
      onReplied,
      controller1,
      firstPromise,
      finishFirst,
    } = _startAbortableTurn();

    await started;
    conversation.lastShownQuery = { sql: "SELECT 1", app: "dashboards" };
    controller1.abort();
    expect(abort).toHaveBeenCalledTimes(1);

    finishFirst();
    await expect(firstPromise).rejects.toMatchObject({ name: "AbortError" });
    expect(onReplied).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
    expect(conversation.lastAsk?.isKept).toBe(false);
    logSpy.mockRestore();
  });

  it("answers the next turn without aborting the agent after an earlier turn was aborted", async () => {
    const {
      logSpy,
      abort,
      started,
      conversations,
      conversation,
      controller1,
      firstPromise,
      finishFirst,
    } = _startAbortableTurn();
    await started;
    conversation.lastShownQuery = { sql: "SELECT 1", app: "dashboards" };
    controller1.abort();
    finishFirst();
    await expect(firstPromise).rejects.toMatchObject({ name: "AbortError" });

    abort.mockClear();
    const controller2 = new AbortController();
    const turn2 = _makeTurn({ abortSignal: controller2.signal });
    const second = await askConversationDataAgent({
      conversations,
      turn: turn2,
      createConversation: async () => {
        return conversation;
      },
    });
    expect(second.content?.[0]).toEqual({
      type: "text",
      text: "Second answer",
    });
    expect(abort).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it("aborts during async createConversation without clobbering or dropping other chats", async () => {
    const conversations = new Map<string, DataAgentConversation>();
    const otherAbort = vi.fn();
    conversations.set("ws-1:99", {
      sqlVault: {} as never,
      turnRef: { current: _makeTurn({ chatGeneration: 99 }) },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {
        agent: { abort: otherAbort, state: { messages: [] } } as never,
        ask: vi.fn(),
      },
    });
    const otherConversation = conversations.get("ws-1:99");
    let resolveConversation!: (conversation: DataAgentConversation) => void;
    let markCreationStarted!: () => void;
    const creationStarted = new Promise<void>((resolve) => {
      markCreationStarted = resolve;
    });
    const createdAbort = vi.fn();
    const createdAsk = vi.fn();
    const controller = new AbortController();
    const turn = _makeTurn({
      chatGeneration: 2,
      abortSignal: controller.signal,
    });

    const pending = askConversationDataAgent({
      conversations,
      turn,
      createConversation: () => {
        return new Promise((resolve) => {
          resolveConversation = resolve;
          markCreationStarted();
        });
      },
    });

    await creationStarted;
    controller.abort();
    resolveConversation({
      sqlVault: {} as never,
      turnRef: { current: turn },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {
        agent: { abort: createdAbort, state: { messages: [] } } as never,
        ask: createdAsk,
      },
    });

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(createdAbort).toHaveBeenCalledTimes(1);
    expect(createdAsk).not.toHaveBeenCalled();
    expect(otherAbort).not.toHaveBeenCalled();
    expect(conversations.has("ws-1:99")).toBe(true);
    expect(conversations.get("ws-1:99")).toBe(otherConversation);
    expect(conversations.has("ws-1:2")).toBe(false);
  });

  it("cancels per-turn signal on supersession and skips onReplied for the stopped turn", async () => {
    let resolveFirst!: (value: unknown) => void;
    let firstSignal: AbortSignal | undefined;
    const ask = vi
      .fn()
      .mockImplementationOnce((_text, options?: { signal?: AbortSignal }) => {
        firstSignal = options?.signal;
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      })
      .mockResolvedValueOnce({ text: "Newer answer", state: {} });
    const conversations = new Map<string, DataAgentConversation>();
    const conversation: DataAgentConversation = {
      sqlVault: {} as never,
      turnRef: { current: _makeTurn() },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {
        agent: { abort: vi.fn(), state: { messages: [] } } as never,
        ask,
      },
    };
    const onReplied1 = vi.fn();
    const turn1 = _makeTurn();
    const firstPromise = askConversationDataAgent({
      conversations,
      turn: turn1,
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: () => {
            return "";
          },
          maskAssistantText: (text) => {
            return text;
          },
          onReplied: onReplied1,
        };
      },
      createConversation: async (turnRef) => {
        conversation.turnRef = turnRef;
        return conversation;
      },
    });

    await vi.waitFor(() => {
      expect(resolveFirst).toBeDefined();
    });
    const turn2 = _makeTurn();
    const secondPromise = askConversationDataAgent({
      conversations,
      turn: turn2,
      createConversation: async () => {
        return conversation;
      },
    });

    await vi.waitFor(() => {
      expect(firstSignal?.aborted).toBe(true);
    });
    resolveFirst({ text: "Old answer", state: {} });
    const firstResult = await firstPromise;
    const second = await secondPromise;
    expect(firstResult.content).toEqual([]);
    expect(onReplied1).not.toHaveBeenCalled();
    expect(second.content?.[0]).toEqual({
      type: "text",
      text: "Newer answer",
    });
  });

  it("aborts offline preparation during deferred routing without calling the answer model", async () => {
    let resolveRoute!: (value: LocalLlmCompletion) => void;
    let routeStarted!: () => void;
    const routing = new Promise<void>((resolve) => {
      routeStarted = resolve;
    });
    const llm = {
      complete: vi.fn((request: { modelId: string }) => {
        if (request.modelId === "router-model") {
          routeStarted();
          return new Promise<LocalLlmCompletion>((resolve) => {
            resolveRoute = resolve;
          });
        }
        throw new Error("Answer model must not run after abort");
      }),
    };
    const host = {
      runSql: vi.fn().mockResolvedValue({ columns: [], rows: [], rowCount: 0 }),
      showQuery: vi.fn(),
      checkQuery: vi.fn(),
      addDashboardBlock: vi.fn(),
      renameDashboard: vi.fn(),
      showQuestionCard: vi.fn(),
      isLocalQueryAllowed: vi.fn().mockResolvedValue(true),
    };
    const agent = createOfflineDataAgent({
      datasets: [],
      host: host as never,
      llm: llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 4096,
      today: "2026-12-21",
    });
    const controller = new AbortController();
    const pending = agent.ask("Only Texas please", {
      signal: controller.signal,
    });
    await routing;
    controller.abort();
    resolveRoute({ text: "chat", promptTokens: 1, completionTokens: 1 });
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(llm.complete).toHaveBeenCalledTimes(1);
    expect(host.runSql).not.toHaveBeenCalled();
  });

  it("blocks local checkQuery on an aborted conversation host turn", async () => {
    const controller = new AbortController();
    controller.abort();
    const turn = _makeTurn({ turnCancelSignal: controller.signal });
    const state: AgentConversationState = {
      sqlVault: createSqlPlaceholderVault(),
      turnRef: { current: turn },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
    };
    const host = createConversationAgentHost(state);
    const result = await host.checkQuery!("SELECT 1");
    expect(result).toEqual({ kind: "failed", error: "Aborted" });
  });
});
