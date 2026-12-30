import { describe, expect, it, vi } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { applyHostedDashboardEdit } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
import { createHostedDashboardNameMasker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/agentTurnDashboardHelpers/agentTurnDashboardHelpers";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { createConversationAgentHost } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { createPlaceholderRestoringHost } from "../createPlaceholderRestoringHost";
import { createInnerHost } from "./createPlaceholderRestoringHost.fixtures";
import type { ApplyHostedDashboardEditOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";
const DASHBOARD_NAME = "Cases_Alice";

function _context(name = DASHBOARD_NAME) {
  const turn = createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: "workspace-dashboard-names",
    chatGeneration: 1,
    apiMessages: [
      {
        __type: "ChatClientMessage",
        role: "user",
        content: "Describe this dashboard",
      },
    ],
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    copy: { chartNotBuilt: "No chart" },
    pageContext: {
      app: "dashboard",
      dashboard: { id: DASHBOARD_ID, name, tiles: [] },
    },
  });
  const conversation = createPartialDoubleForTest<DataAgentConversation>({
    turnRef: { current: turn },
    sqlVault: createSqlPlaceholderVault(),
    datasets: [],
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    dataAgent: {
      ask: vi.fn().mockResolvedValue({ text: "Done." }),
      agent: { abort: vi.fn(), state: { messages: [] } },
    },
  });
  const masker = createHostedDashboardNameMasker({
    conversation,
    mask: conversation.sqlVault.maskText,
  });
  masker.formatDashboardName({ dashboardId: DASHBOARD_ID, name });
  return { turn, conversation, masker };
}

describe("local dashboard alias restoration", () => {
  it("persists the current dashboard name inside an embedded rename reference", async () => {
    const { conversation, masker } = _context();
    let savedTitle = "";
    const renameDashboard = vi.fn(
      async (request: { dashboard: string; title: string }) => {
        savedTitle = request.title;
        return { kind: "added_to_editor" as const };
      },
    );
    const host = createPlaceholderRestoringHost(
      createInnerHost({ renameDashboard }),
      conversation.sqlVault,
      {
        makeUnmaskedTextFromAliasedText: masker.makeUnmaskedTextFromAliasedText,
      },
    );
    expect(
      await host.renameDashboard!({
        dashboard: "current",
        title: "[dashboard 1] Q4",
      }),
    ).toEqual({ kind: "added_to_editor" });
    expect(renameDashboard).toHaveBeenCalledWith({
      dashboard: "current",
      title: "Cases_Alice Q4",
    });
    expect(savedTitle).toBe("Cases_Alice Q4");
  });

  it("persists a heading with its active dashboard reference expanded locally", async () => {
    const { conversation, masker } = _context();
    const addDashboardBlock = vi.fn().mockResolvedValue({ kind: "card_shown" });
    const host = createPlaceholderRestoringHost(
      createInnerHost({ addDashboardBlock }),
      conversation.sqlVault,
      {
        makeUnmaskedTextFromAliasedText: masker.makeUnmaskedTextFromAliasedText,
      },
    );
    await host.addDashboardBlock!({
      dashboard: "[dashboard 1]",
      block: { kind: "HeadingBlock", text: "About [dashboard 1]" },
    });
    expect(addDashboardBlock).toHaveBeenCalledWith({
      dashboard: "[dashboard 1]",
      block: { kind: "HeadingBlock", text: "About Cases_Alice" },
    });
  });

  it("reads the latest local name through a conversation host created before activation", async () => {
    const { turn, conversation } = _context();
    conversation.dashboardAliases?.activeByAlias.clear();
    conversation.dashboardAliases?.nameById.clear();
    const queuePendingEdit = vi.fn();
    turn.dashboardEditor = createPartialDoubleForTest<
      DataAgentTurnOptions["dashboardEditor"]
    >({
      activeDashboardId: DASHBOARD_ID,
      route: { dashboardId: DASHBOARD_ID, epoch: 1 },
      dispatch: { queuePendingEdit },
      getState: () => {
        return {
          editorData: {
            root: { props: { title: "Current_Cases" } },
            content: [],
          },
        };
      },
    });
    const host = createConversationAgentHost(conversation);
    turn.pageContext = {
      app: "dashboard",
      dashboard: { id: DASHBOARD_ID, name: "Current_Cases", tiles: [] },
    };
    buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      pageContext: turn.pageContext,
      privacy: "hosted",
    });
    expect(
      await host.renameDashboard!({
        dashboard: "current",
        title: "[dashboard 1] Q4",
      }),
    ).toEqual({ kind: "added_to_editor" });
    expect(queuePendingEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        edit: { kind: "rename", title: "Current_Cases Q4" },
      }),
    );
  });

  it.each(["[dashboard 9] Q4", "[dashboard 1]"])(
    "rejects a title with an unknown alias or made only of an alias without calling the host: %s",
    async (title) => {
      const { conversation, masker } = _context();
      const renameDashboard = vi
        .fn()
        .mockResolvedValue({ kind: "added_to_editor" });
      const host = createPlaceholderRestoringHost(
        createInnerHost({ renameDashboard }),
        conversation.sqlVault,
        {
          makeUnmaskedTextFromAliasedText:
            masker.makeUnmaskedTextFromAliasedText,
        },
      );
      expect(
        await host.renameDashboard!({ dashboard: "current", title }),
      ).toEqual({ kind: "invalid" });
      expect(renameDashboard).not.toHaveBeenCalled();
    },
  );

  it("rejects a title that exceeds the chat limit after its local name is restored", async () => {
    const { conversation, masker } = _context("A".repeat(199));
    const renameDashboard = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const host = createPlaceholderRestoringHost(
      createInnerHost({ renameDashboard }),
      conversation.sqlVault,
      {
        makeUnmaskedTextFromAliasedText: masker.makeUnmaskedTextFromAliasedText,
      },
    );
    expect(
      await host.renameDashboard!({
        dashboard: "current",
        title: "[dashboard 1] Q4",
      }),
    ).toEqual({ kind: "invalid" });
    expect(renameDashboard).not.toHaveBeenCalled();
  });

  it("shows active names and a generic unknown reference while retaining private model text", async () => {
    const { turn, conversation } = _context();
    const modelText = "Open [dashboard 1]; missing [dashboard 9].";
    conversation.dataAgent.ask = vi.fn().mockResolvedValue({ text: modelText });
    const result = await askConversationDataAgent({
      conversations: new Map(),
      turn,
      createConversation: async () => {
        return conversation;
      },
      buildTurnInputs: (current, context) => {
        return buildAgentTurnInputs({
          conversation: current,
          turn,
          datasets: [],
          pageContext: turn.pageContext,
          privacy: "hosted",
          isNewConversation: context?.isNew,
        });
      },
    });
    expect(result.content).toEqual([
      { type: "text", text: "Open Cases_Alice; missing [dashboard]." },
    ]);
    expect(
      HostedAnswerText.getModelText({ text: "", metadata: result.metadata }),
    ).toBe(modelText);
    expect(JSON.stringify(result.metadata)).not.toContain(DASHBOARD_NAME);
  });

  it("rejects an unresolved alias-shaped hosted title before editor delivery", async () => {
    const queuePendingEdit = vi.fn();
    const result = await applyHostedDashboardEdit(
      createPartialDoubleForTest<ApplyHostedDashboardEditOptions>({
        response: { dashboardRename: { title: "[dashboard 9] Q4" } },
        currentPageContext: { app: "dashboards", dashboardId: DASHBOARD_ID },
        workspaceId: "workspace-dashboard-names",
        isGenerationStale: () => {
          return false;
        },
        dashboardEditorStateRef: {
          current: { editorData: { root: { props: {} }, content: [] } },
        },
        dashboardEditorDispatch: { queuePendingEdit },
      }),
    );
    expect(result.retrySource?.dashboardAction).toBe("rename:failed");
    expect(queuePendingEdit).not.toHaveBeenCalled();
  });
});
