import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentDashboardCardStore,
  useAgentDashboardCardStatus,
} from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardBlockPart } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPart";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@/test-utils";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

const {
  confirmMock,
  useAgentQueryResultViewMock,
  useChatSessionsMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    confirmMock: vi.fn(),
    useAgentQueryResultViewMock: vi.fn(),
    useChatSessionsMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

// Renders the link target into `href`, so a test can assert params
// without a router.
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const { createElement } = await import("react");
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      children,
      to,
      params = {},
      ...rest
    }: {
      children: ReactNode;
      to: string;
      params?: Record<string, string>;
    }) => {
      const path = Object.entries(params).reduce((href, [name, value]) => {
        return href.replace(`$${name}`, value);
      }, to);
      return createElement("a", { href: path, ...rest }, children);
    },
  };
});

vi.mock(
  "@/components/ChatPanel/ChatThread/AgentQueryResultPart/useAgentQueryResultView",
  () => {
    return { useAgentQueryResultView: useAgentQueryResultViewMock };
  },
);

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return { useCurrentWorkspace: () => {return { id: "ws-1", slug: "acme" }} };
});
vi.mock("@/components/VisualizationContainer/VisualizationContainer", () => {
  return { VisualizationContainer: () => {return <div data-testid="viz" />} };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return { useCurrentUser: () => {return { id: "user-1" }} };
});
vi.mock("@/components/ChatPanel/ChatSessionProvider/useChatSessions", () => {
  return { useChatSessions: useChatSessionsMock };
});
vi.mock(
  "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard",
  () => {
    return { confirmAgentDashboardCard: confirmMock };
  },
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager",
  () => {
    return {
      DashboardEditorStateManager: {
        useState: () => {return { activeDashboardId: undefined }},
        useDispatch: () => {return { queuePendingBlock: vi.fn() }},
      },
    };
  },
);

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };

const HEADING_CARD = AgentDashboardBlock.create({
  block: { kind: "HeadingBlock", text: "Deaths by month" },
  candidates: [{ id: "d-1", name: "COVID 2022" }],
});

const CHART_CARD = AgentDashboardBlock.create({
  block: {
    kind: "DataViz",
    prompt: "Deaths by month",
    sql: "SELECT 1 AS count",
    vizType: "bar",
  },
  candidates: [{ id: "d-1", name: "COVID 2022" }],
});

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDashboardCardStatus(IDENTITY, cardId);
  }).result.current;
}

function _props(card: AgentDashboardBlockData): DataMessagePartProps {
  return {
    type: "data",
    name: AgentDashboardBlock.PART_NAME,
    data: card,
    status: { type: "complete" },
  } as DataMessagePartProps;
}

function _withStatus(status: AgentDashboardCardStatus): void {
  AgentDashboardCardStore.setStatus(IDENTITY, HEADING_CARD.cardId, status);
}

beforeEach(() => {
  useChatSessionsMock.mockReturnValue({ index: { selectedId: "s-1" } });
  confirmMock.mockResolvedValue({ status: "cancelled", isReported: false });
});

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("AgentDashboardBlockPart pending card", () => {
  it("shows the block, the dashboard, and enabled Confirm and Cancel", () => {
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);

    expect(
      screen.getByRole("group", { name: "Add to dashboard" }),
    ).toBeVisible();
    expect(screen.getByText("Deaths by month")).toBeVisible();
    expect(screen.getByText("COVID 2022")).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  it("confirms once on rapid double-click and clears the in-flight guard after settlement", async () => {
    let settle!: () => void;
    confirmMock.mockImplementationOnce(() => {
      return new Promise<void>((resolve) => {
        settle = resolve;
      });
    });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    const button = screen.getByRole("button", { name: "Confirm" });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({
        card: HEADING_CARD,
        dashboard: HEADING_CARD.candidates[0],
        identity: IDENTITY,
      }),
    );
    await act(async () => {
      settle();
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(confirmMock).toHaveBeenCalledTimes(2);
    });
  });

  it("holds Confirm until one of several dashboards is picked", async () => {
    const card = AgentDashboardBlock.create({
      block: HEADING_CARD.block,
      candidates: [
        {
          id: "d-1",
          name: "COVID",
          chartCount: 12,
          updatedAt: "2022-03-03T12:00:00Z",
        },
        { id: "d-2", name: "COVID", chartCount: 1 },
      ],
    });
    render(<AgentDashboardBlockPart {..._props(card)} />);

    expect(
      screen.getByRole("radiogroup", { name: "Which dashboard?" }),
    ).toBeVisible();
    expect(screen.getByText(/12 charts/)).toBeVisible();
    expect(screen.getByText(/1 chart$/)).toBeVisible();
    expect(screen.getByText(/edited/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();

    fireEvent.click(screen.getAllByRole("radio")[1]!);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(confirmMock).toHaveBeenCalledWith(
        expect.objectContaining({ dashboard: card.candidates[1] }),
      );
    });
  });

  it("stores a cancelled status and says nothing was added", () => {
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(_statusOf(HEADING_CARD.cardId)).toEqual({
      status: "cancelled",
      isReported: false,
    });
    expect(screen.getByText("Nothing was added.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();
  });

  it("draws a chart block from its result and says when it has no rows", () => {
    useAgentQueryResultViewMock.mockReturnValue({ status: "ready", data: [] });
    render(<AgentDashboardBlockPart {..._props(CHART_CARD)} />);

    expect(screen.getByText("This chart has no rows yet.")).toBeVisible();
    expect(useAgentQueryResultViewMock).toHaveBeenCalledWith(
      expect.objectContaining({ sql: "SELECT 1 AS count", chartType: "bar" }),
      "ws-1",
    );
  });

  it("draws a chart block's preview when the result has rows", () => {
    useAgentQueryResultViewMock.mockReturnValue({
      status: "ready",
      data: [{ count: 1 }],
    });
    render(<AgentDashboardBlockPart {..._props(CHART_CARD)} />);

    expect(screen.getByTestId("viz")).toBeInTheDocument();
    expect(screen.queryByText("This chart has no rows yet.")).toBeNull();
  });
});

describe("AgentDashboardBlockPart card with no chat session", () => {
  const NOTE = "This can't be added right now. Reload the page or ask again.";

  it("explains why there is nothing to confirm when no chat is loaded", () => {
    useChatSessionsMock.mockReturnValue(undefined);
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.getByText("Deaths by month")).toBeVisible();
    expect(screen.getByText(NOTE)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("explains it when the chat has no selected session", () => {
    useChatSessionsMock.mockReturnValue({ index: { selectedId: undefined } });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.getByText(NOTE)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows no note once the card can be confirmed", () => {
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

describe("AgentDashboardBlockPart resolved card", () => {
  it("links to the dashboard and drops the buttons once confirmed", () => {
    _withStatus({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByRole("link", { name: "Open COVID 2022" }),
    ).toHaveAttribute("href", "/acme/dashboards/edit/d-1");
    expect(screen.getByText("Added to the dashboard.")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/Save the dashboard/)).toBeNull();
  });
  it("says an unsaved block still needs saving in the open editor", () => {
    _withStatus({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: true,
      isReported: false,
    });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText(
        "It is in the open editor. Save the dashboard to keep it.",
      ),
    ).toBeVisible();
  });
  it("offers Retry after a network failure and makes the card pending", () => {
    _withStatus({ status: "failed", reason: "network" });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("Couldn't save. Check your connection and try again."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(_statusOf(HEADING_CARD.cardId)).toBeUndefined();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
  });
  it("offers Retry after a stale save", () => {
    _withStatus({ status: "failed", reason: "stale" });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("The dashboard changed while saving. Try again."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
  it("announces only the message, not the Retry button or the link", () => {
    _withStatus({ status: "failed", reason: "network" });
    const { unmount } = render(
      <AgentDashboardBlockPart {..._props(HEADING_CARD)} />,
    );
    const failedRegion = screen.getByRole("status");
    expect(failedRegion).toHaveTextContent(
      "Couldn't save. Check your connection and try again.",
    );
    expect(failedRegion).not.toContainElement(
      screen.getByRole("button", { name: "Retry" }),
    );
    unmount();
    _withStatus({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);

    expect(screen.getByRole("status")).not.toContainElement(
      screen.getByRole("link", { name: "Open COVID 2022" }),
    );
  });
  it("moves focus to the status once Cancel removes the buttons", () => {
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("status")).toHaveFocus();
  });
  it("leaves focus alone while a card is first drawn", () => {
    _withStatus({ status: "cancelled", isReported: false });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.getByRole("status")).not.toHaveFocus();
  });
  it("offers no Retry when the dashboard is gone", () => {
    _withStatus({ status: "failed", reason: "unavailable" });
    render(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("This dashboard is no longer available."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  it("draws nothing for data it cannot read", () => {
    render(<AgentDashboardBlockPart {..._props({ cardId: 3 } as never)} />);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
  it("renders a Map card using readChatMap, ignores spoofed names, and hides Retry on map_unavailable", async () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const ready = { kind: "ready" as const, map: { id: M1, name: "Origins" } };
    readChatMapMock.mockResolvedValueOnce(ready);
    const rawCard = {
      ...AgentDashboardBlock.create({
        block: { kind: "Map", mapId: M1 },
        candidates: [{ id: "d-1", name: "COVID 2022" }],
      }),
      block: { kind: "Map", mapId: M1, name: "Fake" },
    };
    const mapProps = _props(rawCard as AgentDashboardBlockData);
    const { rerender } = render(<AgentDashboardBlockPart {...mapProps} />);
    expect(await screen.findByText("Origins")).toBeVisible();
    expect(screen.queryByText("Fake")).toBeNull();
    expect(useAgentQueryResultViewMock).not.toHaveBeenCalled();

    act(() => {
      _withStatus({ status: "failed", reason: "map_unavailable" });
    });
    rerender(<AgentDashboardBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.getByText("This map is no longer available.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
});
