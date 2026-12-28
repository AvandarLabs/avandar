import { Model } from "@avandar/models";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { createConversationAgentHost } from "../createConversationAgentHost";
import {
  HOST_REQUEST,
  makeAgentState,
  makeAgentStateWithKings,
  makeAgentTurn,
} from "./createConversationAgentHost.fixtures";
import type { DataAgentTurnOptions } from "../../dataAgentConversation.types";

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

describe("createConversationAgentHost", () => {
  it("ignores late consent while a stopped turn is settling in the same chat", async () => {
    const turn = makeAgentTurn("data-explorer", {
      isStale: () => {
        return false;
      },
    });
    const state = makeAgentState(turn);
    const host = createConversationAgentHost(state);
    state.stoppedTurn = turn;

    const outcome = await host.showQuery(HOST_REQUEST);

    expect(explorerShowQueryMock).not.toHaveBeenCalled();
    expect(state.lastShownQuery).toBeUndefined();
    expect(outcome.kind).toBe("failed");

    state.turnRef.current = makeAgentTurn("data-explorer");
    await host.showQuery(HOST_REQUEST);
    expect(explorerShowQueryMock).toHaveBeenCalledOnce();
  });

  it("shows results in the explorer on the Data Explorer", async () => {
    const state = makeAgentState(makeAgentTurn("data-explorer"));
    await createConversationAgentHost(state).showQuery(HOST_REQUEST);

    expect(explorerShowQueryMock).toHaveBeenCalledWith(HOST_REQUEST);
    expect(showQueryInChatMock).not.toHaveBeenCalled();
  });

  it("follows the page of the current turn, not the first", async () => {
    const state = makeAgentState(makeAgentTurn("data-explorer"));
    const host = createConversationAgentHost(state);
    state.turnRef.current = makeAgentTurn("dashboard");

    await host.showQuery(HOST_REQUEST);

    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "How many?", request: HOST_REQUEST }),
    );
  });

  it("titles a chat result with the mention's name, never its token", async () => {
    const ref = {
      gadgetType: "dataset",
      gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      subId: null,
    } as const;
    const turn = makeAgentTurn("dashboard", {
      apiMessages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: `Totals for ${ChatMentionToken.buildToken(ref)}`,
        }),
      ],
      gadgetContext: {
        attachedRefs: [],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(ref),
            { kind: "dataset", ref, name: "US deaths" },
          ],
        ]),
      },
    });

    await createConversationAgentHost(makeAgentState(turn)).showQuery(
      HOST_REQUEST,
    );

    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Totals for @US deaths" }),
    );
  });

  it("shows question cards in the current turn's panel", async () => {
    const state = makeAgentState(makeAgentTurn("dashboard"));
    const host = createConversationAgentHost(state);
    const laterTurn = makeAgentTurn("dashboard");
    state.turnRef.current = laterTurn;

    await host.askUser({
      question: "Which?",
      options: ["A", "B"],
      isMulti: false,
      kind: "choice",
    });

    expect(
      laterTurn.chatPanelDispatch.setPendingClarification,
    ).toHaveBeenCalled();
  });

  it("shows results in the chat when the page is unknown", async () => {
    await createConversationAgentHost(
      makeAgentState(makeAgentTurn(undefined)),
    ).showQuery(HOST_REQUEST);

    expect(showQueryInChatMock).toHaveBeenCalled();
    expect(explorerShowQueryMock).not.toHaveBeenCalled();
  });

  it("shows an offline turn with no page in the explorer", async () => {
    const turn = makeAgentTurn(undefined, { isOffline: true });
    await createConversationAgentHost(makeAgentState(turn)).showQuery(
      HOST_REQUEST,
    );

    expect(explorerShowQueryMock).toHaveBeenCalledWith(HOST_REQUEST);
    expect(showQueryInChatMock).not.toHaveBeenCalled();
  });

  it("shows an offline turn on a dashboard in the chat", async () => {
    const turn = makeAgentTurn("dashboard", { isOffline: true });
    await createConversationAgentHost(makeAgentState(turn)).showQuery(
      HOST_REQUEST,
    );

    expect(showQueryInChatMock).toHaveBeenCalled();
    expect(explorerShowQueryMock).not.toHaveBeenCalled();
  });

  it("runs a dashboard chart query against the current turn's workspace", async () => {
    checkQueryOnDeviceMock.mockResolvedValue({
      kind: "rows",
      columns: [],
      rowCount: 3,
    });
    const state = makeAgentState(makeAgentTurn("dashboard"));
    const host = createConversationAgentHost(state);
    const laterWorkspaceId =
      "workspace-2" as DataAgentTurnOptions["workspaceId"];
    state.turnRef.current = makeAgentTurn("dashboard", {
      workspaceId: laterWorkspaceId,
    });

    const { signal } = new AbortController();
    await host.checkQuery!("SELECT 1", signal);

    expect(checkQueryOnDeviceMock).toHaveBeenCalledWith({
      workspaceId: laterWorkspaceId,
      sql: "SELECT 1",
      signal,
    });
  });
});

describe("createConversationAgentHost placeholders", () => {
  it("restores page placeholders before the explorer runs a query", async () => {
    const host = createConversationAgentHost(
      makeAgentStateWithKings(makeAgentTurn("data-explorer")),
    );

    await host.showQuery({
      sql: `SELECT 1 FROM t WHERE "patient_name" = '<value 1>'`,
      summary: "s",
    });

    expect(explorerShowQueryMock).toHaveBeenCalledWith({
      sql: `SELECT 1 FROM t WHERE "patient_name" = 'Kings'`,
      summary: "s",
    });
  });

  it("stores the restored SQL on the chat result card", async () => {
    const state = makeAgentStateWithKings(makeAgentTurn("dashboard"));

    await createConversationAgentHost(state).showQuery({
      sql: `SELECT 1 FROM t WHERE "patient_name" = '<value 1>'`,
      summary: "s",
    });

    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          sql: `SELECT 1 FROM t WHERE "patient_name" = 'Kings'`,
        }),
      }),
    );
  });

  it("shows a chat result's summary with the real value", async () => {
    const state = makeAgentStateWithKings(makeAgentTurn("dashboard"));

    await createConversationAgentHost(state).showQuery({
      sql: `SELECT 1 FROM t WHERE "patient_name" = '<value 1>'`,
      summary: "Cases for <value 1>.",
    });

    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ summary: "Cases for Kings." }),
      }),
    );
  });

  it("puts the real value in a dashboard card's block", async () => {
    addAgentDashboardBlockMock.mockImplementation(
      async ({ cards, request }) => {
        cards.push(
          AgentDashboardBlock.create({
            block: request.block,
            candidates: [{ id: "dashboard-1", name: "Mortality" }],
          }),
        );
        return { kind: "card_shown" };
      },
    );
    const state = makeAgentStateWithKings(makeAgentTurn("dashboard"));

    await createConversationAgentHost(state).addDashboardBlock!({
      dashboard: "Mortality",
      block: { kind: "HeadingBlock", text: "Deaths in <value 1>" },
    });

    expect(state.dashboardCards[0]?.block).toEqual({
      kind: "HeadingBlock",
      text: "Deaths in Kings",
    });
  });

  it("shows a question card's text and labels with the real value and posts its options masked", async () => {
    const turn = makeAgentTurn("dashboard");

    await createConversationAgentHost(makeAgentStateWithKings(turn)).askUser({
      question: "Did you mean <value 1>?",
      options: ["<value 1>", "Queens"],
      isMulti: false,
      kind: "choice",
    });

    expect(turn.chatPanelDispatch.setPendingClarification).toHaveBeenCalledWith(
      expect.objectContaining({
        question: "Did you mean Kings?",
        responseShape: expect.objectContaining({
          options: ["<value 1>", "Queens"],
          optionLabels: ["Kings", "Queens"],
        }),
      }),
    );
  });

  it("restores page placeholders before a lookup runs", async () => {
    runQueryMock.mockResolvedValue({
      data: [{ x: "Kings" }, { x: "Kingston" }],
    });
    const host = createConversationAgentHost(
      makeAgentStateWithKings(makeAgentTurn("dashboard")),
    );

    const { signal } = new AbortController();
    const values = await host.readColumnValues(
      `SELECT DISTINCT x FROM t WHERE x IN ('<value 1>', 'Kingston')`,
      signal,
    );

    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: `SELECT DISTINCT x FROM t WHERE x IN ('Kings', 'Kingston')`,
        signal,
      }),
    );
    expect(values).toEqual(["<value 1>", "Kingston"]);
  });
});
