import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentDataPageCardStore,
  useAgentDataPageCardStatus,
} from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import { AgentDataPageBlockPart } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart";
import { act, fireEvent, render, renderHook, screen } from "@/test-utils";
import type { AgentDataPageCardStatus } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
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
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme" };
    },
  };
});
vi.mock("@/components/VisualizationContainer/VisualizationContainer", () => {
  return {
    VisualizationContainer: () => {
      return <div data-testid="viz" />;
    },
  };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user-1" };
    },
  };
});
vi.mock("@/components/ChatPanel/ChatSessionProvider/useChatSessions", () => {
  return { useChatSessions: useChatSessionsMock };
});
vi.mock(
  "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/confirmAgentDataPageCard/confirmAgentDataPageCard",
  () => {
    return { confirmAgentDataPageCard: confirmMock };
  },
);
vi.mock(
  "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager",
  () => {
    return {
      DataPageEditorStateManager: {
        useState: () => {
          return { activeDataPageId: undefined };
        },
        useDispatch: () => {
          return { queuePendingBlock: vi.fn() };
        },
      },
    };
  },
);

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };

const HEADING_CARD = AgentDataPageBlock.create({
  block: { kind: "HeadingBlock", text: "Deaths by month" },
  candidates: [{ id: "d-1", name: "COVID 2022" }],
});

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDataPageCardStatus(IDENTITY, cardId);
  }).result.current;
}

function _props(card: AgentDataPageBlockData): DataMessagePartProps {
  return {
    type: "data",
    name: AgentDataPageBlock.PART_NAME,
    data: card,
    status: { type: "complete" },
  } as DataMessagePartProps;
}

function _withStatus(
  options: Readonly<{
    cardStatus: AgentDataPageCardStatus;
    cardId?: string;
  }>,
): void {
  AgentDataPageCardStore.setStatus(
    IDENTITY,
    options.cardId ?? HEADING_CARD.cardId,
    options.cardStatus,
  );
}

beforeEach(() => {
  useChatSessionsMock.mockReturnValue({ index: { selectedId: "s-1" } });
  confirmMock.mockResolvedValue({ status: "cancelled", isReported: false });
});

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});
describe("AgentDataPageBlockPart resolved card", () => {
  it("links to the dashboard and drops the buttons once confirmed", () => {
    _withStatus({
      cardStatus: {
        status: "confirmed",
        dataPageId: "d-1",
        dataPageName: "COVID 2022",
        isUnsaved: false,
        isReported: false,
      },
    });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByRole("link", { name: "Open COVID 2022" }),
    ).toHaveAttribute("href", "/acme/dashboards/edit/d-1");
    expect(screen.getByText("Added to the dashboard.")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/Save the dashboard/)).toBeNull();
  });
  it("says an unsaved block still needs saving in the open editor", () => {
    _withStatus({
      cardStatus: {
        status: "confirmed",
        dataPageId: "d-1",
        dataPageName: "COVID 2022",
        isUnsaved: true,
        isReported: false,
      },
    });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText(
        "It is in the open editor. Save the dashboard to keep it.",
      ),
    ).toBeVisible();
  });
  it("offers Retry after a network failure and makes the card pending", () => {
    _withStatus({ cardStatus: { status: "failed", reason: "network" } });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("Couldn't save. Check your connection and try again."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(_statusOf(HEADING_CARD.cardId)).toBeUndefined();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
  });
  it("offers Retry after a stale save", () => {
    _withStatus({ cardStatus: { status: "failed", reason: "stale" } });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("The dashboard changed while saving. Try again."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
  it("announces only the message, not the Retry button or the link", () => {
    _withStatus({ cardStatus: { status: "failed", reason: "network" } });
    const { unmount } = render(
      <AgentDataPageBlockPart {..._props(HEADING_CARD)} />,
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
      cardStatus: {
        status: "confirmed",
        dataPageId: "d-1",
        dataPageName: "COVID 2022",
        isUnsaved: false,
        isReported: false,
      },
    });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);

    expect(screen.getByRole("status")).not.toContainElement(
      screen.getByRole("link", { name: "Open COVID 2022" }),
    );
  });
  it("moves focus to the status once Cancel removes the buttons", () => {
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("status")).toHaveFocus();
  });
  it("leaves focus alone while a card is first drawn", () => {
    _withStatus({ cardStatus: { status: "cancelled", isReported: false } });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(screen.getByRole("status")).not.toHaveFocus();
  });
  it("offers no Retry when the dashboard is gone", () => {
    _withStatus({ cardStatus: { status: "failed", reason: "unavailable" } });
    render(<AgentDataPageBlockPart {..._props(HEADING_CARD)} />);
    expect(
      screen.getByText("This dashboard is no longer available."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  it("draws nothing for data it cannot read", () => {
    render(<AgentDataPageBlockPart {..._props({ cardId: 3 } as never)} />);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
  it("shows the saved map name and ignores a spoofed Map name", async () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const ready = { kind: "ready" as const, map: { id: M1, name: "Origins" } };
    readChatMapMock.mockResolvedValueOnce(ready);
    const rawCard = {
      ...AgentDataPageBlock.create({
        block: { kind: "Map", mapId: M1 },
        candidates: [{ id: "d-1", name: "COVID 2022" }],
      }),
      block: { kind: "Map", mapId: M1, name: "Fake" },
    };
    render(
      <AgentDataPageBlockPart
        {..._props(rawCard as AgentDataPageBlockData)}
      />,
    );
    expect(await screen.findByText("Origins")).toBeVisible();
    expect(screen.queryByText("Fake")).toBeNull();
    expect(screen.queryByTestId("viz")).toBeNull();
    expect(screen.queryByText("This chart has no rows yet.")).toBeNull();
  });
  it("hides Retry on a Map card when the map is unavailable", async () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const ready = { kind: "ready" as const, map: { id: M1, name: "Origins" } };
    readChatMapMock.mockResolvedValueOnce(ready);
    const mapCard = {
      ...AgentDataPageBlock.create({
        block: { kind: "Map", mapId: M1 },
        candidates: [{ id: "d-1", name: "COVID 2022" }],
      }),
      block: { kind: "Map" as const, mapId: M1 },
    };
    const { rerender } = render(
      <AgentDataPageBlockPart {..._props(mapCard)} />,
    );
    expect(await screen.findByText("Origins")).toBeVisible();

    act(() => {
      _withStatus({
        cardStatus: { status: "failed", reason: "map_unavailable" },
        cardId: mapCard.cardId,
      });
    });
    rerender(<AgentDataPageBlockPart {..._props(mapCard)} />);
    expect(screen.getByText("This map is no longer available.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
});
