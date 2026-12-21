// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";

const saveEditMock = vi.fn();
const canEditMock = vi.fn();

vi.mock("@/clients/dashboards/agentDashboards/agentDashboards", () => {
  return {
    saveDashboardEdit: (...args: unknown[]) => {
      return saveEditMock(...args);
    },
    canEditDashboard: (...args: unknown[]) => {
      return canEditMock(...args);
    },
  };
});

const IDENTITY = { workspaceId: "ws-1", userId: "u-1", sessionId: "s-1" };
const CARD = AgentDashboardBlock.createEdit({
  proposal: {
    kind: "insert",
    block: { kind: "HeadingBlock", text: "Summary" },
    placement: { edge: "bottom", fallback: false },
  },
  candidates: [{ id: "d-1", name: "Sales" }],
});

function _makeBridge(options: {
  outcome: "applied" | "unchanged";
  isDirty: boolean;
  claimed: Set<string>;
}): DashboardEditBridge {
  const { outcome, isDirty, claimed } = options;
  return {
    getRoute: () => {
      return { dashboardId: "d-1", epoch: 1 };
    },
    submit: vi.fn().mockResolvedValue(outcome),
    getReceipt: ({ pendingId }) => {
      return {
        pendingId,
        dashboardId: "d-1",
        outcome,
        blockCountAfter: 4,
      };
    },
    claimAnalytics: ({ epoch, pendingId }) => {
      const key = `${epoch}:${pendingId}`;
      if (claimed.has(key)) {
        return false;
      }
      claimed.add(key);
      return true;
    },
    isDirty: () => {
      return isDirty;
    },
  };
}

describe("confirmAgentDashboardCard idempotency and unchanged states", () => {
  beforeEach(() => {
    window.localStorage.clear();
    saveEditMock.mockReset();
    canEditMock.mockReset().mockResolvedValue(true);
    vi.spyOn(AnalyticsClient, "logEvent").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes DataViz item id and columnBindings.scopeKey identically across lost-response retry", async () => {
    const dataVizCard = AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block: {
          kind: "DataViz",
          vizType: "bar",
          sql: "SELECT 1",
          prompt: "Count rows",
        },
        placement: { edge: "bottom", fallback: false },
      },
      candidates: [{ id: "d-1", name: "Sales" }],
    });
    saveEditMock
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "unchanged" });

    const closedEditor = {
      activeDashboardId: undefined,
      editorData: undefined,
      dispatch: { queuePendingBlock: vi.fn() },
    };
    const firstStatus = await confirmAgentDashboardCard({
      card: dataVizCard,
      dashboard: dataVizCard.candidates[0]!,
      identity: IDENTITY,
      editor: closedEditor,
    });
    const secondStatus = await confirmAgentDashboardCard({
      card: dataVizCard,
      dashboard: dataVizCard.candidates[0]!,
      identity: IDENTITY,
      editor: closedEditor,
    });

    const firstItem = saveEditMock.mock.calls[0]?.[0]?.edit?.item;
    const secondItem = saveEditMock.mock.calls[1]?.[0]?.edit?.item;
    expect(firstStatus).toEqual({ status: "failed", reason: "network" });
    expect(secondStatus).toMatchObject({
      status: "confirmed",
      isUnsaved: false,
      unchanged: true,
    });
    expect(firstItem.props.id).toBe(firstItem.props.columnBindings.scopeKey);
    expect(secondItem.props.id).toBe(firstItem.props.id);
    expect(secondItem.props.columnBindings.scopeKey).toBe(firstItem.props.id);
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("dedupes bridge analytics across concurrent deliveries and distinguishes dirty vs clean unchanged", async () => {
    const claimed = new Set<string>();
    const appliedBridge = _makeBridge({
      outcome: "applied",
      isDirty: true,
      claimed,
    });
    await Promise.all([
      confirmAgentDashboardCard({
        card: CARD,
        dashboard: CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
          editorData: undefined,
          dispatch: { queuePendingBlock: vi.fn() },
          bridge: appliedBridge,
        },
      }),
      confirmAgentDashboardCard({
        card: CARD,
        dashboard: CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
          editorData: undefined,
          dispatch: { queuePendingBlock: vi.fn() },
          bridge: appliedBridge,
        },
      }),
    ]);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ blockCountAfter: 4 }),
      }),
    );

    const dirtyUnchanged = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: undefined,
        isDirty: true,
        dispatch: { queuePendingBlock: vi.fn() },
        bridge: _makeBridge({ outcome: "unchanged", isDirty: true, claimed }),
      },
    });
    expect(dirtyUnchanged).toMatchObject({
      status: "confirmed",
      isUnsaved: true,
      unchanged: true,
    });
    expect(AgentDashboardCardStore.listUnreported(IDENTITY)[0]?.status).toEqual(
      dirtyUnchanged,
    );

    const cleanUnchanged = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: undefined,
        isDirty: false,
        dispatch: { queuePendingBlock: vi.fn() },
        bridge: _makeBridge({ outcome: "unchanged", isDirty: false, claimed }),
      },
    });
    expect(cleanUnchanged).toMatchObject({
      status: "confirmed",
      isUnsaved: false,
      unchanged: true,
    });
  });
});
