// @vitest-environment happy-dom
/** Behavioral tests for the reset payload built from live thread messages. */
import { useThreadRuntime } from "@assistant-ui/react";
import { useRouterState } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { useChatPageContext } from "@/components/ChatPanel/useChatPageContext";
import { renderHook } from "@/test-utils";
import {
  makeNewChatThreadMessagesFromPageContext,
  makeThreadMessagesFromSnapshot,
} from "./makeThreadMessagesFromSnapshot";
import {
  makeLikeFromThreadMessage,
  makeLikesFromThreadMessages,
} from "./threadMessageHelpers";
import { useChatViewTranscript } from "./useChatViewTranscript";

const { getStateMock, resetMock } = vi.hoisted(() => {
  return {
    getStateMock: vi.fn(() => {
      return { messages: [] };
    }),
    resetMock: vi.fn(),
  };
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: () => {
      return false;
    },
    useThreadRuntime: vi.fn(),
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useRouterState: vi.fn(),
  };
});

vi.mock("@/components/ChatPanel/useChatPageContext", () => {
  return {
    useChatPageContext: vi.fn(),
  };
});

const EXPLORER = ChatViewEvent.makeSnapshotFromPageContext({
  pageContext: ChatPageContext.createDataExplorerViewContext({
    openDatasetId: "ds-1",
    lastSql: "select 1",
    lastError: "boom",
  }),
  route: "/acme/data-explorer",
});

const DASHBOARD = ChatViewEvent.makeSnapshotFromPageContext({
  pageContext: ChatPageContext.createDashboardsViewContext({
    dashboardId: "11111111-1111-4111-8111-111111111111",
  }),
  route: "/acme/dashboards/edit/11111111-1111-4111-8111-111111111111",
});

function _fakeThreadMessage(options: {
  id: string;
  text: string;
  custom?: Record<string, unknown>;
}): {
  id: string;
  role: "user";
  content: [{ type: "text"; text: string }];
  metadata: { custom: Record<string, unknown> };
} {
  return {
    id: options.id,
    role: "user",
    content: [{ type: "text", text: options.text }],
    metadata: { custom: options.custom ?? {} },
  };
}

describe("makeNewChatThreadMessagesFromPageContext", () => {
  it("reseeds a pending view event onto an empty thread from the current page", () => {
    const messages = makeNewChatThreadMessagesFromPageContext({
      pageContext: {
        app: "data-explorer",
        openDatasetId: "ds-1",
      },
      pathname: "/acme/data-explorer",
    });

    expect(messages).toHaveLength(1);
    expect(messages[0]?.content).toBe(ChatViewEvent.format(EXPLORER));
    expect(messages[0]?.metadata).toEqual(ChatViewEvent.metadata);
  });
});

describe("makeThreadMessagesFromSnapshot", () => {
  it("appends one view message onto an empty thread", () => {
    const nextMessages = makeThreadMessagesFromSnapshot({
      messages: [],
      snapshot: EXPLORER,
    });

    expect(nextMessages).toHaveLength(1);
    expect(nextMessages[0]?.role).toBe("user");
    expect(nextMessages[0]?.content).toBe(ChatViewEvent.format(EXPLORER));
    expect(nextMessages[0]?.metadata).toEqual(ChatViewEvent.metadata);
  });

  it("replaces a trailing explorer view with a dashboard snapshot", () => {
    const current = makeLikesFromThreadMessages([
      _fakeThreadMessage({
        id: "view-1",
        text: ChatViewEvent.format(EXPLORER),
        custom: { isViewChange: true },
      }),
    ]);
    const nextMessages = makeThreadMessagesFromSnapshot({
      messages: current,
      snapshot: DASHBOARD,
    });

    expect(nextMessages).toHaveLength(1);
    expect(nextMessages[0]?.content).toBe(ChatViewEvent.format(DASHBOARD));
    expect(nextMessages[0]?.metadata).toEqual(ChatViewEvent.metadata);
  });

  it("appends a view message after a user text message", () => {
    const current = makeLikesFromThreadMessages([
      _fakeThreadMessage({
        id: "view-1",
        text: ChatViewEvent.format(EXPLORER),
        custom: { isViewChange: true },
      }),
      _fakeThreadMessage({
        id: "user-1",
        text: "count rows",
        custom: { isDiscoveryContinuation: true },
      }),
    ]);
    const nextMessages = makeThreadMessagesFromSnapshot({
      messages: current,
      snapshot: DASHBOARD,
    });

    expect(nextMessages).toHaveLength(3);
    expect(nextMessages[0]?.id).toBe("view-1");
    expect(nextMessages[0]?.metadata?.custom).toEqual({ isViewChange: true });
    expect(nextMessages[1]?.content).toEqual([
      { type: "text", text: "count rows" },
    ]);
    expect(nextMessages[1]?.metadata?.custom).toEqual({
      isDiscoveryContinuation: true,
    });
    expect(nextMessages[2]?.content).toBe(ChatViewEvent.format(DASHBOARD));
  });
});

describe("useChatViewTranscript", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useThreadRuntime).mockReturnValue(
      createPartialDoubleForTest<ReturnType<typeof useThreadRuntime>>({
        getState: getStateMock,
        reset: resetMock,
      }),
    );
    vi.mocked(useRouterState).mockImplementation(((options?: {
      select?: (state: { location: { pathname: string } }) => unknown;
    }) => {
      const pathname = "/acme/data-explorer";
      const routerState = { location: { pathname } };
      if (options?.select) {
        return options.select(routerState);
      }
      return routerState;
    }) as typeof useRouterState);
  });

  it("does not re-sync when only lastSql changes", () => {
    const explorerContext = ChatPageContext.createDataExplorerViewContext({
      openDatasetId: "ds-1",
      lastSql: "select 1",
    });
    vi.mocked(useChatPageContext).mockReturnValue(explorerContext);

    const { rerender } = renderHook(() => {
      return useChatViewTranscript();
    });

    expect(getStateMock).toHaveBeenCalledTimes(1);
    expect(resetMock).toHaveBeenCalledTimes(1);

    getStateMock.mockClear();
    resetMock.mockClear();

    vi.mocked(useChatPageContext).mockReturnValue({
      ...explorerContext,
      lastSql: "select 2",
    });
    rerender();

    expect(getStateMock).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();
  });
});

describe("makeLikeFromThreadMessage", () => {
  it("preserves incomplete assistant status while stripping status error text", () => {
    const like = makeLikeFromThreadMessage({
      id: "assistant-err",
      role: "assistant",
      content: [],
      status: {
        type: "incomplete",
        reason: "error",
        error: "secret SQL or network detail",
      },
    });

    expect(like.status).toEqual({ type: "incomplete", reason: "error" });
    expect(JSON.stringify(like)).not.toContain("secret SQL or network detail");
  });

  it("converts a running assistant message to incomplete cancelled status", () => {
    const [like] = makeLikesFromThreadMessages([
      {
        id: "assistant-run",
        role: "assistant",
        content: [],
        status: { type: "running" },
      },
    ]);

    expect(like?.status).toEqual({ type: "incomplete", reason: "cancelled" });
  });

  it("omits status for completed assistant messages and for user messages", () => {
    const completedAssistant = makeLikeFromThreadMessage({
      id: "assistant-done",
      role: "assistant",
      content: [{ type: "text", text: "Done." }],
      status: { type: "complete", reason: "stop" },
    });
    const userMessage = makeLikeFromThreadMessage({
      id: "user-1",
      role: "user",
      content: [{ type: "text", text: "Hello" }],
      status: { type: "incomplete", reason: "error", error: "ignored" },
    });

    expect(completedAssistant.status).toBeUndefined();
    expect("status" in completedAssistant).toBe(false);
    expect(userMessage.status).toBeUndefined();
    expect("status" in userMessage).toBe(false);
  });
});
