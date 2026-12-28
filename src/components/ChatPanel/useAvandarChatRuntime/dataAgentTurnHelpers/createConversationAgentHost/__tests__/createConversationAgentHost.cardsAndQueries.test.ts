import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createAgentConversation,
  createConversationAgentHost,
} from "../createConversationAgentHost";
import {
  HOST_REQUEST,
  makeAgentState,
  makeAgentStateWithKings,
  makeAgentTurn,
} from "./createConversationAgentHost.fixtures";
import type { DataAgentTurnOptions } from "../../dataAgentConversation.types";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

const {
  showQueryInChatMock,
  explorerShowQueryMock,
  runQueryMock,
  checkQueryOnDeviceMock,
  addAgentDashboardBlockMock,
  recordClarificationShownMock,
} = vi.hoisted(() => {
  return {
    recordClarificationShownMock: vi.fn().mockResolvedValue("audit-1"),
    runQueryMock: vi.fn(),
    checkQueryOnDeviceMock: vi.fn(),
    addAgentDashboardBlockMock: vi.fn(),
    showQueryInChatMock: vi
      .fn()
      .mockResolvedValue({ kind: "empty", columns: [], rowCount: 0 }),
    explorerShowQueryMock: vi
      .fn()
      .mockResolvedValue({ kind: "empty", columns: [], rowCount: 0 }),
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/showQueryInChat",
  () => {
    return {
      showQueryInChat: showQueryInChatMock,
      checkQueryOnDevice: checkQueryOnDeviceMock,
    };
  },
);

vi.mock(
  "@/components/ChatPanel/recordClarificationShown/recordClarificationShown",
  () => {
    return { recordClarificationShown: recordClarificationShownMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock",
  () => {
    return { addAgentDashboardBlock: addAgentDashboardBlockMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers",
  async (importOriginal) => {
    const original = await importOriginal<object>();
    return {
      ...original,
      createExplorerShowQuery: () => {
        return explorerShowQueryMock;
      },
    };
  },
);

afterEach(() => {
  vi.clearAllMocks();
});

describe("createAgentConversation", () => {
  it("gives the agent a host that reads the conversation it returns", async () => {
    let agentHost: DataAgentHost | undefined;
    const dataAgent = createPartialDoubleForTest<DataAgent>({ ask: vi.fn() });
    const datasets = [{ id: "dataset-1", name: "cases.csv", columns: [] }];

    const conversation = createAgentConversation({
      turnRef: { current: makeAgentTurn("data-explorer") },
      datasets,
      createDataAgent: (host) => {
        agentHost = host;
        return dataAgent;
      },
    });
    conversation.turnRef.current = makeAgentTurn("dashboard");
    await agentHost!.showQuery(HOST_REQUEST);

    expect(conversation.dataAgent).toBe(dataAgent);
    expect(conversation.datasets).toBe(datasets);
    expect(conversation.sqlVault.restore("SELECT '<value 1>'")).toBe(
      "SELECT '<value 1>'",
    );
    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({ results: conversation.results }),
    );
  });

  it("adds dashboard cards to the conversation's list", async () => {
    addAgentDashboardBlockMock.mockImplementation(async ({ cards }) => {
      cards.push({ cardId: "card-1" });
      return { kind: "card_shown" };
    });
    let agentHost: DataAgentHost | undefined;
    const conversation = createAgentConversation({
      turnRef: { current: makeAgentTurn("dashboard") },
      datasets: [],
      createDataAgent: (host) => {
        agentHost = host;
        return createPartialDoubleForTest<DataAgent>({ ask: vi.fn() });
      },
    });

    await agentHost!.addDashboardBlock!({
      dashboard: "Mortality",
      block: { kind: "HeadingBlock", text: "Deaths" },
    });

    expect(conversation.dashboardCards).toEqual([{ cardId: "card-1" }]);
  });
});

describe("createConversationAgentHost question cards", () => {
  const CHOICE = {
    question: "Which?",
    options: ["A", "B"],
    isMulti: false,
    kind: "choice",
  } as const;

  it("sets an ask_user card with the audit id its row got", async () => {
    const turn = makeAgentTurn("dashboard");

    await createConversationAgentHost(makeAgentState(turn)).askUser(CHOICE);

    expect(turn.chatPanelDispatch.setPendingClarification).toHaveBeenCalledWith(
      expect.objectContaining({ question: "Which?", auditId: "audit-1" }),
    );
  });

  it("records a value card as a discovery card", async () => {
    await createConversationAgentHost(
      makeAgentState(makeAgentTurn("dashboard")),
    ).askUser({
      question: "Which county?",
      options: ["Kings"],
      isMulti: false,
      kind: "values",
      lookup: {
        listQuery: "SELECT DISTINCT x FROM t",
        column: "x",
        candidateValues: ["Kings"],
      },
    });

    expect(recordClarificationShownMock).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      clarification: expect.objectContaining({
        responseShape: expect.objectContaining({ kind: "discovery" }),
      }),
    });
  });

  it("numbers a card after two card answers as the third", async () => {
    const turn = makeAgentTurn(
      "dashboard",
      createPartialDoubleForTest<Partial<DataAgentTurnOptions>>({
        apiMessages: [
          { role: "user", content: "show me deaths in georgia" },
          { role: "assistant", content: "Which Georgia?" },
          { role: "user", content: "[Clarification answer: The US state]" },
          { role: "assistant", content: "Which year?" },
          { role: "user", content: "[Clarification answer: 2022]" },
        ],
      }),
    );

    await createConversationAgentHost(makeAgentState(turn)).askUser(CHOICE);

    expect(recordClarificationShownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        clarification: expect.objectContaining({ turnNumber: 3 }),
      }),
    );
  });

  it("sets no card when the run stops while its audit row is written", async () => {
    const audit = Promise.withResolvers<string>();
    recordClarificationShownMock.mockReturnValueOnce(audit.promise);
    const turn = makeAgentTurn("dashboard");
    const controller = new AbortController();
    const card = createConversationAgentHost(makeAgentState(turn)).askUser({
      ...CHOICE,
      signal: controller.signal,
    });

    controller.abort();
    audit.resolve("audit-1");
    await card;

    expect(
      turn.chatPanelDispatch.setPendingClarification,
    ).not.toHaveBeenCalled();
  });

  it("sets no card when the turn went stale while its row was written", async () => {
    let isStale = false;
    const turn = makeAgentTurn("dashboard", {
      isStale: () => {
        return isStale;
      },
    });
    recordClarificationShownMock.mockImplementationOnce(async () => {
      isStale = true;
      return "audit-1";
    });

    await createConversationAgentHost(makeAgentState(turn)).askUser(CHOICE);

    expect(
      turn.chatPanelDispatch.setPendingClarification,
    ).not.toHaveBeenCalled();
  });

  it("sets no card when a newer turn took the conversation while its row was written", async () => {
    const turn = makeAgentTurn("dashboard");
    const state = makeAgentState(turn);
    const newerTurn = makeAgentTurn("dashboard");
    recordClarificationShownMock.mockImplementationOnce(async () => {
      state.turnRef.current = newerTurn;
      return "audit-1";
    });

    await createConversationAgentHost(state).askUser(CHOICE);

    expect(
      turn.chatPanelDispatch.setPendingClarification,
    ).not.toHaveBeenCalled();
    expect(
      newerTurn.chatPanelDispatch.setPendingClarification,
    ).not.toHaveBeenCalled();
  });

  it("records the restored clarification question the user reads", async () => {
    await createConversationAgentHost(
      makeAgentStateWithKings(makeAgentTurn("dashboard")),
    ).askUser({
      question: "Did you mean <value 1>?",
      options: ["<value 1>", "Queens"],
      isMulti: false,
      kind: "choice",
    });

    expect(recordClarificationShownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        clarification: expect.objectContaining({
          question: "Did you mean Kings?",
        }),
      }),
    );
  });
});

describe("createConversationAgentHost shown queries", () => {
  const KINGS_SQL = `SELECT 1 FROM t WHERE "patient_name" = '<value 1>'`;
  const RESTORED_SQL = `SELECT 1 FROM t WHERE "patient_name" = 'Kings'`;

  it("notes the restored SQL as sent to the Data Explorer on that page", async () => {
    const state = makeAgentStateWithKings(makeAgentTurn("data-explorer"));

    await createConversationAgentHost(state).showQuery({
      sql: KINGS_SQL,
      summary: "s",
    });

    expect(state.lastShownQuery).toEqual({
      sql: RESTORED_SQL,
      app: "data_explorer",
    });
  });

  it("notes the turn's app for a query shown in the chat", async () => {
    const state = makeAgentState(
      makeAgentTurn("dashboard", { analyticsApp: "dashboards" }),
    );

    await createConversationAgentHost(state).showQuery(HOST_REQUEST);

    expect(state.lastShownQuery).toEqual({
      sql: HOST_REQUEST.sql,
      app: "dashboards",
    });
  });

  it("notes the Data Explorer for an offline turn with no page", async () => {
    const state = makeAgentState(makeAgentTurn(undefined, { isOffline: true }));

    await createConversationAgentHost(state).showQuery(HOST_REQUEST);

    expect(state.lastShownQuery?.app).toBe("data_explorer");
  });
});
