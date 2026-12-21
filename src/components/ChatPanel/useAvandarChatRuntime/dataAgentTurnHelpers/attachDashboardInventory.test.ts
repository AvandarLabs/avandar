import { describe, expect, it, vi } from "vitest";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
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
  });
});
