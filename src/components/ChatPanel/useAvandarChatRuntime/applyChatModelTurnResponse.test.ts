import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { applyChatModelTurnResponse } from "./applyChatModelTurnResponse";
import { dashboardEditCopy } from "./dashboardBlocks/dashboardEditCopy";
import {
  activateDashboardRenameLocale,
  readColdDashboardRenameReply,
  reloadDashboardRenameThread,
} from "./dataAgentTurnHelpers/__tests__/dashboardRenameHistory.fixtures";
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
afterEach(async () => {
  return activateDashboardRenameLocale("en");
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

  it.each([
    {
      locale: "es" as const,
      title: "Cases_Alice",
      outcome: "applied" as const,
    },
    {
      locale: "en" as const,
      title: 'Cases "Alice"',
      outcome: "unchanged" as const,
    },
    {
      locale: "en" as const,
      title: "[dashboard]",
      outcome: "applied" as const,
    },
  ])(
    "keeps tool-only $locale hosted rename titles out of metadata, recap, and title payloads",
    async ({ locale, title, outcome }) => {
      await activateDashboardRenameLocale(locale);
      const dashboardId = "11111111-1111-4111-8111-111111111111";
      const applied = await applyChatModelTurnResponse(
        createPartialDoubleForTest<
          Parameters<typeof applyChatModelTurnResponse>[0]
        >({
          response: Model.make("ChatResponse", {
            assistantText: "",
            dashboardRename: { title },
          }),
          apiMessages: [],
          currentUser: undefined,
          currentPageContext: Model.make("ChatPageContext", {
            app: "dashboards",
            dashboardId,
          }),
          workspaceId: "workspace-rename-history",
          turnId: "hosted-private-rename",
          editorRoute: { dashboardId, epoch: 1 },
          isGenerationStale: () => {
            return false;
          },
          copyRef: { current: {} as ChatRuntimeCopy },
          parseSqlRef: { current: vi.fn() },
          dashboardEditorStateRef: { current: {} },
          dataExplorerDispatch: {},
          dashboardEditorDispatch: {},
          dashboardEditBridge: { submit: vi.fn().mockResolvedValue(outcome) },
          chatPanelDispatch: { setPendingClarification: vi.fn() },
        }),
      );
      const shown = dashboardEditCopy({ kind: "rename", title, outcome });
      const safe = dashboardEditCopy({
        kind: "rename",
        title: "[dashboard]",
        outcome,
      });
      expect(applied.content).toEqual([{ type: "text", text: shown }]);
      expect(shown).toContain(title);
      expect
        .soft(
          HostedAnswerText.getModelText({
            text: shown,
            metadata: applied.metadata,
          }),
        )
        .toBe(safe);
      expect.soft(applied.metadata?.custom?.hostedText).toBe(safe);
      expect(JSON.stringify(applied.metadata ?? {})).not.toContain("Alice");
      if (locale === "es") {
        await activateDashboardRenameLocale("en");
      }
      const cold = await readColdDashboardRenameReply(applied);
      expect
        .soft(cold.prompt)
        .toBe(
          `Earlier in this conversation:\nUser: Rename this dashboard\nAssistant: ${safe}\n\nSummarize earlier change`,
        );
      const excerpt = buildChatSessionTitleExcerpt({
        messages: reloadDashboardRenameThread(applied),
        mask: cold.mask,
        offlineAnswerText: "[offline]",
      });
      expect(excerpt).toBe(`user: Rename this dashboard\nassistant: ${safe}`);
      expect(`${cold.prompt}\n${excerpt}`).not.toContain("Alice");
    },
  );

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
});
