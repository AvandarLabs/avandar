import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createConversationAgentHost } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import * as BoundaryConsent from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { runDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const { loadDatasets, readPage, createAgentOverride } = vi.hoisted(() => ({
  loadDatasets: vi.fn(), readPage: vi.fn(), createAgentOverride: vi.fn(),
}));

vi.mock("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets")>();
  return { ...actual, loadDataAgentDatasets: loadDatasets };
});
vi.mock("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs")>();
  return { ...actual, readAgentPageContextWithLocalDashboard: readPage };
});
vi.mock("@/lib/agent/dataAgent/createDataAgent/createDataAgent", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agent/dataAgent/createDataAgent/createDataAgent")>();
  return {
    ...actual,
    createDataAgent: (options: Parameters<typeof actual.createDataAgent>[0]) => {
      return createAgentOverride(options) ?? actual.createDataAgent(options);
    },
  };
});

function _deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => { resolve = settle; });
  return { promise, resolve };
}

beforeEach(() => {
  loadDatasets.mockReset().mockResolvedValue([]);
  readPage.mockReset().mockResolvedValue({ pageContext: { app: "data-explorer" } });
  createAgentOverride.mockReset();
});
afterEach(() => vi.restoreAllMocks());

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
  it.each(["datasets", "page"])("keeps online ask order when older %s setup finishes after a newer ask", async (phase) => {
    const datasets = _deferred<[]>();
    const page = _deferred<{ pageContext: AgentPageContext }>();
    const ask = vi.fn().mockImplementation(async (text: string) => ({ text: text.includes("Newest") ? "Newest answer" : "Older answer" }));
    const abort = vi.fn();
    createAgentOverride.mockReturnValue(createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
      ask, agent: { abort, state: { messages: [] } },
    }));
    if (phase === "datasets") {
      loadDatasets.mockImplementationOnce(() => datasets.promise);
    }
    readPage.mockImplementation(async (input: AgentPageInputs) => {
      return phase === "page" && input.pathname.endsWith("older")
        ? await page.promise
        : { pageContext: { app: "data-explorer" } };
    });
    const olderTurn = _makeTurn({
      workspaceId: `ws-online-entry-${phase}` as Workspace.Id,
      apiMessages: [{ __type: "ChatClientMessage", role: "user", content: "Older question" }],
    });
    const newerTurn = _makeTurn({
      ...olderTurn,
      apiMessages: [...olderTurn.apiMessages, { __type: "ChatClientMessage", role: "assistant", content: "Earlier answer" }, { __type: "ChatClientMessage", role: "user", content: "Newest question" }],
    });
    const older = runDataAgentTurn(olderTurn, createPartialDoubleForTest<AgentPageInputs>({ pathname: "/acme/older" }));
    await vi.waitFor(() => expect(phase === "page" ? readPage : loadDatasets).toHaveBeenCalledTimes(1));
    const newer = await runDataAgentTurn(newerTurn, createPartialDoubleForTest<AgentPageInputs>({ pathname: "/acme/newer" }));
    datasets.resolve([]);
    page.resolve({ pageContext: { app: "data-explorer" } });
    const oldResult = await older;
    expect.soft(newer.content).toEqual([{ type: "text", text: "Newest answer" }]);
    expect.soft(oldResult.content).toEqual([]);
    expect.soft(ask).toHaveBeenCalledTimes(1);
    expect(abort).not.toHaveBeenCalled();
  });

  it("starts and stops no online agent when the turn becomes stale during a page read with no successor", async () => {
    const page = _deferred<{ pageContext: AgentPageContext }>();
    const ask = vi.fn().mockResolvedValue({ text: "Stale answer" });
    const abort = vi.fn();
    createAgentOverride.mockReturnValue(createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
      ask, agent: { abort, state: { messages: [] } },
    }));
    readPage.mockReturnValueOnce(page.promise);
    let stale = false;
    const pending = runDataAgentTurn(_makeTurn({ workspaceId: "ws-online-stale-entry" as Workspace.Id, isStale: () => stale }), createPartialDoubleForTest<AgentPageInputs>({ pathname: "/acme/older" }));
    await vi.waitFor(() => expect(readPage).toHaveBeenCalledTimes(1));
    stale = true;
    page.resolve({ pageContext: { app: "data-explorer" } });
    expect.soft((await pending).content).toEqual([]);
    expect.soft(ask).not.toHaveBeenCalled();
    expect.soft(createAgentOverride).not.toHaveBeenCalled();
    expect(abort).not.toHaveBeenCalled();
  });

  it.each([
    { isOffline: false, rewound: false }, { isOffline: true, rewound: false },
    { isOffline: false, rewound: true }, { isOffline: true, rewound: true },
  ])("keeps the newest conversation after three waiting turns, offline=$isOffline rewound=$rewound", async ({ isOffline, rewound }) => {
    const active = _deferred<{ text: string; state: object }>();
    const newestReply = _deferred<{ text: string; state: object }>();
    const abort = vi.fn();
    const ask = vi.fn().mockImplementation((text: string) => {
      return text === "Active first" ? active.promise : text === "Newest" ? newestReply.promise : Promise.resolve({ text: "Middle must not start", state: {} });
    });
    const conversations = new Map<string, DataAgentConversation>();
    const createConversation = vi.fn(async (turnRef: AgentConversationState["turnRef"]) => _makeConversation({ turnRef, ask, abort }));
    const first = _makeTurn({ isOffline, apiMessages: [{ __type: "ChatClientMessage", role: "user", content: "Active first" }] });
    const firstRun = askConversationDataAgent({ conversations, turn: first, createConversation });
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    const originalConversation = conversations.get("ws-1:1");
    const continuation = (text: string) => [...first.apiMessages, { __type: "ChatClientMessage" as const, role: "assistant" as const, content: "Earlier answer" }, { __type: "ChatClientMessage" as const, role: "user" as const, content: text }];
    const middle = askConversationDataAgent({
      conversations,
      turn: _makeTurn({ isOffline, apiMessages: rewound ? [{ __type: "ChatClientMessage", role: "user", content: "Middle rewind" }] : continuation("Middle") }),
      createConversation,
    });
    await vi.waitFor(() => expect(abort).toHaveBeenCalledTimes(1));
    const newest = askConversationDataAgent({ conversations, turn: _makeTurn({ isOffline, apiMessages: continuation("Newest") }), createConversation });
    await vi.waitFor(() => expect(abort).toHaveBeenCalledTimes(2));
    active.resolve({ text: "Retired first", state: {} });
    newestReply.resolve({ text: "Newest answer", state: {} });
    const [firstResult, middleResult, newestResult] = await Promise.all([firstRun, middle, newest]);
    expect.soft(firstResult.content).toEqual([]);
    expect.soft(middleResult.content).toEqual([]);
    expect.soft(newestResult.content).toEqual([{ type: "text", text: "Newest answer" }]);
    expect.soft(ask.mock.calls.map(([text]) => text)).toEqual(["Active first", "Newest"]);
    expect.soft(conversations.get("ws-1:1")).toBe(originalConversation);
    expect.soft(createConversation).toHaveBeenCalledTimes(1);
    expect(abort).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("retires a turn that becomes stale during the stop wait without a successor, offline=%s", async (isOffline) => {
    const active = _deferred<{ text: string; state: object }>();
    const ask = vi.fn().mockReturnValueOnce(active.promise).mockResolvedValue({ text: "Stale answer", state: {} });
    const abort = vi.fn();
    const conversations = new Map<string, DataAgentConversation>();
    const createConversation = vi.fn(async (turnRef: AgentConversationState["turnRef"]) => _makeConversation({ turnRef, ask, abort }));
    const first = askConversationDataAgent({ conversations, turn: _makeTurn({ isOffline }), createConversation });
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    const originalConversation = conversations.get("ws-1:1");
    let stale = false;
    const waiting = askConversationDataAgent({ conversations, turn: _makeTurn({ isOffline, isStale: () => stale }), createConversation });
    await vi.waitFor(() => expect(abort).toHaveBeenCalledTimes(1));
    stale = true;
    active.resolve({ text: "Retired first", state: {} });
    const results = await Promise.all([first, waiting]);
    expect.soft(results.map((result) => result.content)).toEqual([[], []]);
    expect.soft(ask).toHaveBeenCalledTimes(1);
    expect.soft(createConversation).toHaveBeenCalledTimes(1);
    expect.soft(conversations.get("ws-1:1")).toBe(originalConversation);
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("suppresses an active reply after a generation becomes stale without a successor, offline=%s", async (isOffline) => {
    const reply = _deferred<{ text: string; state: object }>();
    const ask = vi.fn().mockReturnValue(reply.promise);
    const abort = vi.fn();
    let stale = false;
    const pending = askConversationDataAgent({
      conversations: new Map(), turn: _makeTurn({ isOffline, isStale: () => stale }),
      createConversation: async (turnRef) => _makeConversation({ turnRef, ask, abort }),
    });
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    stale = true;
    reply.resolve({ text: "Stale answer", state: {} });
    expect.soft((await pending).content).toEqual([]);
    expect.soft(ask).toHaveBeenCalledTimes(1);
    expect(abort).not.toHaveBeenCalled();
  });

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

  it("releases no matched values or records when stopped during deferred lookup consent", async () => {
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
    const runState = createDataAgentRunState();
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
      state: runState,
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
    const result = await running;

    // Only the 2 initial match reads ran; list query and card did not run.
    expect.soft(JSON.stringify(result.content)).not.toContain("Open");
    expect.soft(runState.valuesSentToModel).toEqual([]);
    expect.soft(runState.questions).toEqual([]);
    expect(readSpy).toHaveBeenCalledTimes(2);
    expect(askUserSpy).not.toHaveBeenCalled();
    expect(setPendingClarification).not.toHaveBeenCalled();
  });

  it("releases no picked values or records when stopped during picked-value consent", async () => {
    const consent = _deferred<boolean>();
    let isActive = true;
    const host = createPartialDoubleForTest<DataAgentHost>({
      readColumnValues: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce(["Late picked value"]),
      askUser: vi.fn().mockResolvedValue({ kind: "picked", values: ["Late picked value"] }),
      approveValuesForModel: vi.fn().mockReturnValue(consent.promise),
      isTurnActive: () => isActive,
    });
    const dataset = { id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", name: "Cases", columns: [{ name: "status", dataType: "VARCHAR" }] };
    const runState = createDataAgentRunState();
    const tool = createLookupValuesTool({
      host,
      aliases: SqlTableAlias.fromSchema({ datasets: [dataset] }),
      datasets: [dataset],
      state: runState,
    });
    const pending = tool.execute("pick-1", {
      table: "t0", column: "status",
      values: [{ named: "Pending", forms: [] }], question: "Which status?",
    });
    await vi.waitFor(() => expect(host.approveValuesForModel).toHaveBeenCalledTimes(1));
    isActive = false;
    consent.resolve(true);
    const result = await pending;
    expect.soft(JSON.stringify(result.content)).not.toContain("Late picked value");
    expect.soft(runState.valuesSentToModel).toEqual([]);
    expect.soft(runState.questions).toEqual([]);
    expect(host.readColumnValues).toHaveBeenCalledTimes(2);
    expect(host.askUser).toHaveBeenCalledTimes(1);
  });

  it.each(["stopped", "replaced"])("rejects late inner consent for a %s host turn", async (kind) => {
    const controller = new AbortController();
    const consent = _deferred<Awaited<ReturnType<typeof BoundaryConsent.decideIfDataCanCrossBoundary>>>();
    const consentSpy = vi.spyOn(BoundaryConsent, "decideIfDataCanCrossBoundary").mockReturnValue(consent.promise);
    const turn = _makeTurn({
      turnCancelSignal: controller.signal,
      currentUser: createPartialDoubleForTest<NonNullable<DataAgentTurnOptions["currentUser"]>>({ id: "test-user" }),
    });
    const state: AgentConversationState = {
      sqlVault: createSqlPlaceholderVault(), turnRef: { current: turn },
      results: [], resultsByTurn: [], dashboardCards: [],
    };
    const host = createConversationAgentHost(state);
    const pending = host.approveValuesForModel({ values: ["Open"], reason: "matched_lookup" });
    await vi.waitFor(() => expect(consentSpy).toHaveBeenCalledTimes(1));
    if (kind === "stopped") {
      controller.abort();
    } else {
      state.turnRef.current = _makeTurn();
    }
    consent.resolve(createPartialDoubleForTest<Extract<BoundaryConsent.CrossBoundaryResult, { approved: true }>>({ approved: true }));
    expect(await pending).toBe(false);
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
