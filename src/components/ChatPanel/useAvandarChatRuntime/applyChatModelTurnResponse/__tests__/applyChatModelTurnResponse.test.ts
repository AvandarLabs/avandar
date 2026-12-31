import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { applyChatModelTurnResponse } from "../applyChatModelTurnResponse";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

const { canEditWorkspaceDataPageMock, readChatMapMock } = vi.hoisted(() => {
  return {
    canEditWorkspaceDataPageMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/dataPages/AgentDataPages/AgentDataPages", () => {
  return {
    AgentDataPages: {
      canEditWorkspaceDataPage: canEditWorkspaceDataPageMock,
    },
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return { waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("failed") };
  },
);

beforeEach(() => {
  canEditWorkspaceDataPageMock.mockReset().mockResolvedValue(true);
  readChatMapMock.mockReset();
  vi.mocked(AnalyticsClient.logEvent).mockReset();
});

describe("applyChatModelTurnResponse", () => {
  it.each([
    {
      outcome: "confirms the block it queued when a dashboard is open",
      dataPageId: "data-page-1",
      expectedText: "Localized confirmation",
      expectedQueueCount: 1,
      expectedDataPageIds: ["data-page-1"],
    },
    {
      outcome: "asks to open a dashboard when none is open",
      dataPageId: undefined,
      expectedText: "Open a dashboard",
      expectedQueueCount: 0,
      expectedDataPageIds: [],
    },
  ])(
    "$outcome",
    async ({
      dataPageId,
      expectedText,
      expectedQueueCount,
      expectedDataPageIds,
    }) => {
      const queuePendingBlock = vi.fn();

      const result = await applyChatModelTurnResponse(
        createPartialDoubleForTest<
          Parameters<typeof applyChatModelTurnResponse>[0]
        >({
          response: Model.make("ChatResponse", {
            assistantText: "",
            dataPageBlock: { kind: "HeadingBlock", text: "Totals" },
          }),
          apiMessages: [],
          currentPageContext: Model.make("ChatPageContext", {
            app: "data_pages",
            dataPageId,
          }),
          workspaceId: "workspace-1",
          isGenerationStale: () => {
            return false;
          },
          copyRef: {
            current: createPartialDoubleForTest<ChatRuntimeCopy>({
              formatDataPageBlockAdded: () => {
                return "Localized confirmation";
              },
              dataPageOnlyBlock: "Open a dashboard",
            }),
          },
          dataPageEditorStateRef: { current: {} },
          dataPageEditorDispatch: { queuePendingBlock },
          chatPanelDispatch: { setPendingClarification: vi.fn() },
        }),
      );

      expect(result.content).toEqual([{ type: "text", text: expectedText }]);
      expect(queuePendingBlock).toHaveBeenCalledTimes(expectedQueueCount);
      expect(
        queuePendingBlock.mock.calls.map(([pending]) => {
          return pending.dataPageId;
        }),
      ).toEqual(expectedDataPageIds);
    },
  );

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
        dataPageEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql: vi.fn(),
          setNlPrompt,
          applySqlMapping: vi.fn(),
          applyChatQueryViz: vi.fn(),
        },
        dataPageEditorDispatch: {},
        chatPanelDispatch: { setPendingClarification: vi.fn() },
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
        dataPageEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql,
          setNlPrompt: vi.fn(),
          applySqlMapping: vi.fn(),
        },
        dataPageEditorDispatch: {},
        chatPanelDispatch: { setPendingClarification: vi.fn() },
      }),
    );

    expect(setRawSql).not.toHaveBeenCalled();
  });
});

describe("applyChatModelTurnResponse question cards", () => {
  beforeEach(async () => {
    await AvaDexie.DB.ClarificationAuditEntry.clear();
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
        dataPageEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dataPageEditorDispatch: {},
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
});
