import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { createPlaceholderRestoringHost } from "@/lib/agent/dataAgent/pagePrivacy/createPlaceholderRestoringHost/createPlaceholderRestoringHost";
import { resetRestoredDashboardTitlesForTest } from "@/lib/agent/dataAgent/pagePrivacy/restoredDashboardNames";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

function _makeTurn(content: string): DataAgentTurnOptions {
  return {
    apiMessages: [{ __type: "ChatClientMessage", role: "user", content }],
    workspaceId: "ws-1" as Workspace.Id,
    currentUser: undefined,
    chatGeneration: 1,
    parseSqlRef: { current: (() => {}) as never },
    dataExplorerDispatch: {} as never,
    chatPanelDispatch: {} as never,
    copy: { chartNotBuilt: "Chart could not be built." },
  };
}

describe("buildAgentTurnInputs per-turn dashboard inventory", () => {
  it("allocates fresh non-recycled tokens across turns without leaking saved text", () => {
    const allocateDashboardToken = createDashboardTokenAllocator();
    const turn1 = _makeTurn("Add after Summary");
    const turn2 = _makeTurn("Add before Summary");
    const conversation: DataAgentConversation = {
      sqlVault: createSqlPlaceholderVault(),
      turnRef: { current: turn1 },
      allocateDashboardToken,
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {} as never,
    };
    const localDashboard = {
      dashboardId: "d-1",
      data: upgradeAvaPageData({
        root: { props: { title: "Overview" } },
        content: [
          {
            type: "HeadingBlock",
            props: { id: "live-heading", text: "Summary SECRET_HEADING" },
          },
        ],
      }),
    };
    const pageContext = {
      app: "dashboard" as const,
      dashboard: { id: "d-1", name: "Overview", tiles: [] },
    };

    const first = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn: turn1,
      privacy: "hosted",
    });
    conversation.turnRef.current = turn2;
    const second = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn: turn2,
      privacy: "hosted",
    });

    expect(first.hasFreshInventory).toBe(true);
    expect(second.hasFreshInventory).toBe(true);
    expect(first.blocks.pageBlock).toContain("b1: #1 heading");
    expect(second.blocks.pageBlock).toContain("b2: #1 heading");
    expect(second.blocks.pageBlock).not.toContain("b1:");
    expect(first.blocks.pageBlock).not.toContain("SECRET_HEADING");
    expect(first.blocks.attachedBlock ?? "").not.toContain("b1");
    expect(turn1.dashboardSnapshot?.anchors.get("b1")?.anchorId).toBe(
      "live-heading",
    );
    expect(turn2.dashboardSnapshot?.anchors.get("b2")?.anchorId).toBe(
      "live-heading",
    );
    expect(turn2.dashboardSnapshot?.anchors.get("b1")).toBeUndefined();
  });

  it("redacts SQL only once per turn even when building a dashboard inventory and hides underscore-joined sensitive names", () => {
    const vault = createSqlPlaceholderVault();
    const redactSpy = vi.spyOn(vault, "redact");
    const turn = _makeTurn("Add after Summary");
    const conversation: DataAgentConversation = {
      sqlVault: vault,
      turnRef: { current: turn },
      allocateDashboardToken: createDashboardTokenAllocator(),
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {} as never,
    };
    const localDashboard = {
      dashboardId: "d-1",
      data: upgradeAvaPageData({
        root: { props: { title: "Cases_jane.doe@example.com" } },
        content: [
          {
            type: "HeadingBlock",
            props: { id: "live-heading", text: "Summary" },
          },
        ],
      }),
    };
    const pageContext = {
      app: "dashboard" as const,
      dashboard: {
        id: "d-1",
        name: "Cases_jane.doe@example.com",
        tiles: [
          {
            title: "Chart",
            chartType: "bar",
            sql: `SELECT * FROM "t0" WHERE "patient_name" = 'Alice'`,
          },
        ],
      },
    };

    const inputs = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn,
      privacy: "hosted",
    });

    expect(redactSpy).toHaveBeenCalledTimes(1);
    expect(inputs.blocks.pageBlock).toContain("b1: #1 heading");
    expect(inputs.blocks.pageBlock).not.toContain("jane.doe@example.com");
    expect(inputs.blocks.pageBlock).toContain("Dashboard #1");
  });

  afterEach(() => {
    resetRestoredDashboardTitlesForTest();
  });

  it("hides restored non-pattern names across fresh empty-vault chats, attachments, mentions, tiles, recaps, and titles while preserving offline names", async () => {
    const oldVault = createSqlPlaceholderVault();
    oldVault.redact(`SELECT * FROM "t0" WHERE "patient_name" = 'Alice'`, {
      isSensitiveColumn: (c) => {
        return c === "patient_name";
      },
      isSensitiveValue: () => {
        return false;
      },
      knownColumnNames: new Set(["patient_name"]),
    });
    const innerRename = vi.fn().mockResolvedValue({ kind: "added_to_editor" });
    const restoringHost = createPlaceholderRestoringHost(
      {
        showQuery: vi.fn(),
        readColumnValues: vi.fn(),
        askUser: vi.fn(),
        approveValuesForModel: vi.fn(),
        renameDashboard: innerRename,
      },
      oldVault,
    );
    await restoringHost.renameDashboard!({
      dashboard: "current",
      title: "Cases_<value 1>",
    });
    expect(innerRename).toHaveBeenCalledWith({
      dashboard: "current",
      title: "Cases_Alice",
    });

    // Fresh chat with EMPTY vault (no original SQL).
    const freshVault = createSqlPlaceholderVault();
    const dashRef = {
      __type: "GadgetRef" as const,
      gadgetType: "dashboard" as const,
      gadgetId: "11111111-1111-4111-8111-111111111111",
      subId: null,
    };
    const tileRef = {
      __type: "GadgetRef" as const,
      gadgetType: "dashboard_tile" as const,
      gadgetId: "22222222-2222-4222-8222-222222222222",
      subId: null,
    };
    const mentionToken = ChatMentionToken.buildToken(dashRef);
    const titleMaskRef: { current: ((text: string) => string) | undefined } = {
      current: undefined,
    };
    const turn: DataAgentTurnOptions = {
      ..._makeTurn(`Compare ${mentionToken}`),
      titleMaskRef,
      gadgetContext: {
        attachedRefs: [tileRef],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(dashRef),
            {
              kind: "dashboard" as const,
              ref: dashRef,
              name: "Cases_Alice",
              tiles: [],
            },
          ],
          [
            ChatMentionToken.buildRefKey(tileRef),
            {
              kind: "dashboard_tile" as const,
              ref: tileRef,
              dashboardName: "Cases_Alice",
              tile: { title: "Trend", chartType: "line", sql: "" },
            },
          ],
        ]),
      },
    };
    const freshConv: DataAgentConversation = {
      sqlVault: freshVault,
      turnRef: { current: turn },
      allocateDashboardToken: createDashboardTokenAllocator(),
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {} as never,
    };

    const hosted = buildAgentTurnInputs({
      conversation: freshConv,
      datasets: [],
      pageContext: {
        app: "dashboard",
        dashboard: { id: "d-open", name: "Untitled dashboard", tiles: [] },
      },
      turn,
      privacy: "hosted",
    });

    const serialized = JSON.stringify({
      blocks: hosted.blocks,
      mention: hosted.nameOf(dashRef),
      recap: hosted.maskAssistantText("Updated Cases_Alice"),
      title: titleMaskRef.current?.("Cases_Alice summary"),
    });
    expect(serialized).not.toContain("Alice");
    expect(hosted.blocks.pageBlock).toContain('"Untitled dashboard"');
    expect(hosted.nameOf(dashRef)).toBe("Dashboard #1");
    expect(hosted.blocks.attachedBlock).toContain('"Dashboard #1"');
    expect(hosted.blocks.mentionedBlock).toContain('"Dashboard #1"');
    expect(freshConv.dashboardAliases?.byAlias.get("dashboard #1")).toBe(
      "11111111-1111-4111-8111-111111111111",
    );

    // Offline / device mode keeps real local names unchanged.
    const offline = buildAgentTurnInputs({
      conversation: freshConv,
      datasets: [],
      pageContext: {
        app: "dashboard",
        dashboard: { id: "d-sensitive", name: "Cases_Alice", tiles: [] },
      },
      turn,
      privacy: "device",
    });
    expect(offline.blocks.pageBlock).toContain('"Cases_Alice"');
  });
});
