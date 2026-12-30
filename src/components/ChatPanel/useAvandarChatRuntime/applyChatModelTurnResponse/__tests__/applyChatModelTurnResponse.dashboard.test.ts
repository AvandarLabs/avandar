import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { activateDashboardRenameLocale } from "../../__tests__/dashboardRenameHistory.fixtures";
import { applyChatModelTurnResponse } from "../applyChatModelTurnResponse";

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
afterEach(async () => {
  return activateDashboardRenameLocale("en");
});

describe("applyChatModelTurnResponse dashboard edits", () => {
  beforeEach(async () => {
    await AvaDexie.DB.ClarificationAuditEntry.clear();
    const actual = await vi.importActual<
      typeof import("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse")
    >("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse");
    applyChatTurnResponseMock.mockImplementation(actual.applyChatTurnResponse);
  });
  it("confirms an applied hosted rename with a Save reminder", async () => {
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
        copyRef: { current: {} },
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
  });

  it("reports the dashboard unavailable without submitting when the editor route is for another dashboard", async () => {
    const dashboardId = "11111111-1111-4111-8111-111111111111";
    const submit = vi.fn().mockResolvedValue("applied");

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
        copyRef: { current: {} },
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
  });

  it("returns no content for a hosted rename from a stale generation", async () => {
    const dashboardId = "11111111-1111-4111-8111-111111111111";
    const submit = vi.fn().mockResolvedValue("applied");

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
        copyRef: { current: {} },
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
      copyRef: {
        current: {
          formatDashboardBlockAdded: () => {
            return "Added the block.";
          },
        },
      },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: {
        current: {
          activeDashboardId: dashboardId,
          editorData: {
            content: [{ type: "HeadingBlock", props: { id: "h1" } }],
          },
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
