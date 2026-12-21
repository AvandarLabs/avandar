import { describe, expect, it, vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createConversationAgentHost } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

function _makeTurn(
  overrides: Partial<DataAgentTurnOptions> = {},
): DataAgentTurnOptions {
  return {
    apiMessages: [
      { __type: "ChatClientMessage", role: "user", content: "Count rows" },
    ],
    workspaceId: "ws-1" as Workspace.Id,
    currentUser: undefined,
    chatGeneration: 1,
    parseSqlRef: { current: (() => {}) as never },
    dataExplorerDispatch: {} as never,
    chatPanelDispatch: { setPendingClarification: vi.fn() } as never,
    copy: { chartNotBuilt: "Chart could not be built." },
    ...overrides,
  };
}

function _makeConversation(options: {
  turnRef: AgentConversationState["turnRef"];
  ask: ReturnType<typeof vi.fn>;
  abort?: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  return {
    sqlVault: createSqlPlaceholderVault(),
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: {
      agent: {
        abort: options.abort ?? vi.fn(),
        state: { messages: [] },
      } as never,
      ask: options.ask,
    },
  };
}

describe("dataAgentTurnHelpers ownership, supersession, and stop guards", () => {
  it("prevents an older setup finishing second from stopping or dropping a newer turn (same and new generation)", async () => {
    const conversations = new Map<string, DataAgentConversation>();
    let resolveOlder!: (conv: DataAgentConversation) => void;
    const olderAbort = vi.fn();
    const newerAsk = vi.fn().mockResolvedValue({ text: "Newer wins", state: {} });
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
    const conv = _makeConversation({
      turnRef: { current: _makeTurn() },
      ask,
    });

    const p1 = askConversationDataAgent({
      conversations,
      turn: _makeTurn(),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: "<current_page>Stale page</current_page>" },
          nameOf: () => {
            return "";
          },
          maskAssistantText: (t) => {
            return t;
          },
        };
      },
      createConversation: async (ref) => {
        conv.turnRef = ref;
        return conv;
      },
    });
    await vi.waitFor(() => {
      expect(resolveFirst).toBeDefined();
    });

    const p2 = askConversationDataAgent({
      conversations,
      turn: _makeTurn(),
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: "<current_page>Live page</current_page>" },
          nameOf: () => {
            return "";
          },
          maskAssistantText: (t) => {
            return t;
          },
        };
      },
      createConversation: async () => {
        return conv;
      },
    });

    resolveFirst({ text: "Stale answer", state: {} });
    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.content).toEqual([]);
    expect(res2.content).toEqual([{ type: "text", text: "Fresh answer" }]);
    expect(conv.lastPageBlock).toBe("<current_page>Live page</current_page>");
  });

  it("blocks list SQL and clarification card when stopped during deferred lookup consent", async () => {
    const controller = new AbortController();
    const setPendingClarification = vi.fn();
    const turn = _makeTurn({
      turnCancelSignal: controller.signal,
      chatPanelDispatch: { setPendingClarification } as never,
    });
    const state: AgentConversationState = {
      sqlVault: createSqlPlaceholderVault(),
      turnRef: { current: turn },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
    };
    const host = createConversationAgentHost(state);
    const readSpy = vi
      .spyOn(host, "readColumnValues")
      .mockResolvedValueOnce(["Open"])
      .mockResolvedValueOnce([]);
    const askUserSpy = vi.spyOn(host, "askUser");
    let resolveConsent!: (ok: boolean) => void;
    vi.spyOn(host, "approveValuesForModel").mockImplementationOnce(() => {
      return new Promise<boolean>((resolve) => {
        resolveConsent = resolve;
      });
    });

    const datasetId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const tool = createLookupValuesTool({
      host,
      aliases: SqlTableAlias.fromSchema({
        datasets: [{ id: datasetId, name: "cases.csv" }],
      }),
      datasets: [
        {
          id: datasetId,
          name: "cases.csv",
          columns: [{ name: "status", dataType: "VARCHAR" }],
        },
      ],
      state: {
        questions: [],
        valuesSentToModel: [],
        queriesRun: 0,
        shownChartCount: 0,
        isWaitingForUser: false,
        hasTerminatedTurn: false,
      } as never,
    });

    const running = tool.execute("call-1", {
      table: "t0",
      column: "status",
      values: [
        { named: "Open", forms: [] },
        { named: "Pending", forms: [] },
      ],
      question: "Which status?",
    });

    await vi.waitFor(() => {
      expect(resolveConsent).toBeDefined();
    });
    // Stop while consent is pending, then resolve consent.
    controller.abort();
    resolveConsent(true);
    await running;

    // Only the 2 initial match reads ran; list query and card did not run.
    expect(readSpy).toHaveBeenCalledTimes(2);
    expect(askUserSpy).not.toHaveBeenCalled();
    expect(setPendingClarification).not.toHaveBeenCalled();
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
