// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { renderHook } from "@/test-utils";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const {
  saveEditMock,
  canEditMock,
  canEditWorkspaceDashboardMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    saveEditMock: vi.fn(),
    canEditMock: vi.fn(),
    canEditWorkspaceDashboardMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      saveDashboardEdit: saveEditMock,
      canEditDashboard: canEditMock,
      canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
    },
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

/** Editor content with two blocks. */
const EDITOR_DATA = {
  content: [
    { type: "Card", props: { id: "block-1", content: [], title: "First" } },
    { type: "Card", props: { id: "block-2", content: [], title: "Second" } },
  ],
} as DashboardEditorAppState["editorData"];

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const CARD = {
  version: 1 as const,
  cardId: "card-1",
  block: { kind: "HeadingBlock", text: "Deaths" } as const,
  proposal: {
    kind: "insert" as const,
    block: { kind: "HeadingBlock", text: "Deaths" } as const,
    placement: { edge: "bottom" as const, fallback: false },
  },
  candidates: [{ id: "d-1", name: "COVID 2022" }],
};

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDashboardCardStatus(IDENTITY, cardId);
  }).result.current;
}

function _closedEditor(): {
  activeDashboardId: undefined;
  editorData: undefined;
  dispatch: { queuePendingBlock: ReturnType<typeof vi.fn> };
} {
  return {
    activeDashboardId: undefined,
    editorData: undefined,
    dispatch: { queuePendingBlock: vi.fn() },
  };
}

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("confirmAgentDashboardCard", () => {
  it("saves to the dashboard and records it confirmed", async () => {
    saveEditMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(saveEditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "ws-1",
        dashboardId: "d-1",
      }),
    );
    expect(_statusOf("card-1")).toEqual({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
  });

  it("queues into the editor when the dashboard is open there now", async () => {
    canEditMock.mockResolvedValue(true);
    const queuePendingBlock = vi.fn();

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
      },
    });

    expect(saveEditMock).not.toHaveBeenCalled();
    expect(queuePendingBlock).toHaveBeenCalledWith(
      expect.objectContaining({ dashboardId: "d-1" }),
    );
    expect(_statusOf("card-1")).toEqual(
      expect.objectContaining({ status: "confirmed", isUnsaved: true }),
    );
  });

  it("refuses a revoked target even when open in the editor", async () => {
    canEditMock.mockResolvedValue(false);
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
      },
    });

    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(status).toEqual({ status: "failed", reason: "unavailable" });
  });

  it("redirects to the newly open editor when saveDashboardEdit reports editor", async () => {
    saveEditMock.mockResolvedValue({ kind: "editor" });
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: undefined,
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
      },
    });

    expect(status).toMatchObject({ status: "confirmed", isUnsaved: true });
    expect(queuePendingBlock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ kind: "stale" }, "stale"],
    [{ kind: "failed" }, "network"],
    [{ kind: "unavailable" }, "unavailable"],
  ])("records %j as a failure", async (result, reason) => {
    saveEditMock.mockResolvedValue(result);

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(_statusOf("card-1")).toEqual({
      status: "failed",
      reason,
    });
  });
  it("logs a block confirmed into the editor with the editor's count", async () => {
    canEditMock.mockResolvedValue(true);
    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock: vi.fn() },
      },
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
      event: "dashboard.block_added_via_chat",
      workspaceId: "ws-1",
      app: "dashboards",
      payload: {
        blockKind: "HeadingBlock",
        dashboardId: "d-1",
        blockCountAfter: 3,
      },
    });
  });

  it("logs a saved block with no count", async () => {
    saveEditMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { blockKind: "HeadingBlock", dashboardId: "d-1" },
      }),
    );
  });

  it("logs nothing for a failed save, and once for the Retry that succeeds", async () => {
    saveEditMock.mockResolvedValueOnce({ kind: "failed" });
    const confirm = () => {
      return confirmAgentDashboardCard({
        card: CARD,
        dashboard: CARD.candidates[0]!,
        identity: IDENTITY,
        editor: _closedEditor(),
      });
    };

    await confirm();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    saveEditMock.mockResolvedValueOnce({ kind: "saved" });
    await confirm();

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
  });

  it("rejects editor confirm as stale when visit epoch changed during permission check", async () => {
    let route = { dashboardId: "d-1", epoch: 1 };
    canEditMock.mockImplementation(async () => {
      route = { dashboardId: "d-1", epoch: 3 };
      return true;
    });
    const submit = vi.fn().mockResolvedValue("applied");
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
        bridge: {
          getRoute: () => {
            return route;
          },
          submit,
        },
      },
    });

    expect(status).toEqual({ status: "failed", reason: "stale" });
    expect(submit).not.toHaveBeenCalled();
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("records a retryable network failure when canEditDashboard rejects", async () => {
    canEditMock.mockRejectedValueOnce(new TypeError("offline"));

    const status = await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock: vi.fn() },
      },
    });

    expect(status).toEqual({ status: "failed", reason: "network" });
  });

  it("derives the same stable item ID across retries for idempotent insert", async () => {
    saveEditMock
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "unchanged" });

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });
    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    const firstEdit = saveEditMock.mock.calls[0]?.[0]?.edit;
    const secondEdit = saveEditMock.mock.calls[1]?.[0]?.edit;
    expect(firstEdit?.item?.props?.id).toBe(secondEdit?.item?.props?.id);
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });
});
