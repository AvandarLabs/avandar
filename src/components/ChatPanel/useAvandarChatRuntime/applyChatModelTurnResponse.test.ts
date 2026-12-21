import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { applyChatModelTurnResponse } from "./applyChatModelTurnResponse";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return { waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("failed") };
  },
);

const { applyChatTurnResponseMock } = vi.hoisted(() => {
  return { applyChatTurnResponseMock: vi.fn() };
});

vi.mock(
  "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse",
  () => {
    return { applyChatTurnResponse: applyChatTurnResponseMock };
  },
);

beforeEach(() => {
  applyChatTurnResponseMock.mockReset().mockReturnValue({ content: [] });
});

describe("applyChatModelTurnResponse", () => {
  it("labels the explorer's prompt with the question label", async () => {
    const setNlPrompt = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Here.",
          generatedSql: { sql: "SELECT 1" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: 'Show @"US deaths"',
          }),
        ],
        questionLabel: "Show @US deaths",
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", { app: "other" }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql: vi.fn(),
          setNlPrompt,
          applySqlMapping: vi.fn(),
          applyChatQueryViz: vi.fn(),
        },
        dashboardEditorDispatch: {},
        chatPanelDispatch: {},
      }),
    );

    expect(setNlPrompt).toHaveBeenCalledWith("Show @US deaths");
  });

  it("does not put a query on the explorer for a column comparison", async () => {
    const setRawSql = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText:
            "They can be stacked only after renaming columns that differ.",
          generatedSql: { sql: "SELECT 1" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content:
              "Are the two survey datasets appendable? Do they have similar columns?",
          }),
        ],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", {
          app: "data-explorer",
        }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql,
          setNlPrompt: vi.fn(),
          applySqlMapping: vi.fn(),
        },
        dashboardEditorDispatch: {},
        chatPanelDispatch: {},
      }),
    );

    expect(setRawSql).not.toHaveBeenCalled();
  });
});

describe("applyChatModelTurnResponse question cards", () => {
  beforeEach(async () => {
    await AvaDexie.DB.ClarificationAuditEntry.clear();
    const actual = await vi.importActual<
      typeof import("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse")
    >("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse");
    applyChatTurnResponseMock.mockImplementation(actual.applyChatTurnResponse);
  });

  it("records a card once and gives the card its row's audit id", async () => {
    const setPendingClarification = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Which state?",
          clarification: {
            question: "Which state do you mean?",
            responseShape: {
              kind: "fixed_options",
              options: ["Georgia", "Texas"],
              multi: false,
            },
            turnNumber: 1,
          },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "show me deaths in georgia",
          }),
        ],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", { app: "other" }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        chatPanelDispatch: { setPendingClarification },
      }),
    );

    const rows = await AvaDexie.DB.ClarificationAuditEntry.toArray();
    expect(rows).toHaveLength(1);
    expect(setPendingClarification).toHaveBeenCalledWith(
      expect.objectContaining({
        question: "Which state do you mean?",
        auditId: rows[0]!.id,
      }),
    );
  });

  it("confirms a hosted dashboard rename with a Save reminder and drops late route mismatches", async () => {
    const dashboardId = "11111111-1111-4111-8111-111111111111";
    const submit = vi.fn().mockResolvedValue("applied");

    const applied = await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Applications",
          dashboardRename: { title: "Applications" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "Call it Applications",
          }),
        ],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", {
          app: "dashboards",
          dashboardId,
        }),
        workspaceId: "workspace-1",
        turnId: "turn-1",
        editorRoute: { dashboardId, epoch: 1 },
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        dashboardEditBridge: {
          getRoute: () => {
            return { dashboardId, epoch: 1 };
          },
          submit,
        },
        chatPanelDispatch: { setPendingClarification: vi.fn() },
      }),
    );

    expect(submit).toHaveBeenCalledTimes(1);
    const shownText =
      applied.content?.[0] && "text" in applied.content[0]
        ? applied.content[0].text
        : "";
    expect(shownText).toMatch(/Applications.*Save/s);

    submit.mockClear();
    const staleResult = await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Applications",
          dashboardRename: { title: "Applications" },
        }),
        apiMessages: [],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", {
          app: "dashboards",
          dashboardId,
        }),
        workspaceId: "workspace-1",
        turnId: "turn-2",
        editorRoute: {
          dashboardId: "22222222-2222-4222-8222-222222222222",
          epoch: 2,
        },
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        dashboardEditBridge: {
          getRoute: () => {
            return {
              dashboardId: "22222222-2222-4222-8222-222222222222",
              epoch: 2,
            };
          },
          submit,
        },
        chatPanelDispatch: { setPendingClarification: vi.fn() },
      }),
    );

    expect(submit).not.toHaveBeenCalled();
    expect(staleResult.content).toEqual([
      {
        type: "text",
        text: "That dashboard is no longer available to rename.",
      },
    ]);

    const canceledResult = await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Applications",
          dashboardRename: { title: "Applications" },
        }),
        apiMessages: [],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", {
          app: "dashboards",
          dashboardId,
        }),
        workspaceId: "workspace-1",
        turnId: "turn-3",
        editorRoute: { dashboardId, epoch: 1 },
        isGenerationStale: () => {
          return true;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        dashboardEditBridge: {
          getRoute: () => {
            return { dashboardId, epoch: 1 };
          },
          submit,
        },
        chatPanelDispatch: { setPendingClarification: vi.fn() },
      }),
    );
    expect(canceledResult.content).toEqual([]);
  });

  it("uses receipt blockCountAfter for insert analytics and skips replay", async () => {
    const dashboardId = "11111111-1111-4111-8111-111111111111";
    const logSpy = vi
      .spyOn(AnalyticsClient, "logEvent")
      .mockResolvedValue(undefined);
    const submit = vi
      .fn()
      .mockResolvedValueOnce("applied")
      .mockResolvedValueOnce("unchanged");
    const getReceipt = vi.fn().mockReturnValue({
      pendingId: "turn-1",
      outcome: "applied",
      blockCountAfter: 1,
    });
    const baseOptions = createPartialDoubleForTest<
      Parameters<typeof applyChatModelTurnResponse>[0]
    >({
      response: Model.make("ChatResponse", {
        assistantText: "",
        dashboardBlock: { kind: "HeadingBlock", text: "Resumen" },
      }),
      apiMessages: [],
      currentUser: undefined,
      currentPageContext: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId,
      }),
      workspaceId: "workspace-1",
      turnId: "turn-1",
      editorRoute: { dashboardId, epoch: 1 },
      isGenerationStale: () => {
        return false;
      },
      copyRef: { current: {} as ChatRuntimeCopy },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: {
        current: {
          activeDashboardId: dashboardId,
          editorData: { content: [{ type: "HeadingBlock", props: { id: "h1" } }] },
        },
      },
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      dashboardEditBridge: {
        getRoute: () => {
          return { dashboardId, epoch: 1 };
        },
        getReceipt,
        submit,
      },
      chatPanelDispatch: { setPendingClarification: vi.fn() },
    });

    const first = await applyChatModelTurnResponse(baseOptions);
    expect(first.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringMatching(/Added the block.*Save/),
    });
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "dashboard.block_added_via_chat",
        payload: expect.objectContaining({ blockCountAfter: 1 }),
      }),
    );
    logSpy.mockClear();
    const replay = await applyChatModelTurnResponse(baseOptions);
    expect(logSpy).not.toHaveBeenCalled();
    expect(replay.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringMatching(/already on your dashboard/i),
    });
    logSpy.mockRestore();
  });
});
