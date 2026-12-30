/** Behavioral tests for assistant transcript message visibility. */
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardBlockPartLazy } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPartLazy";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AgentQueryResultPartLazy } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPartLazy";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { render } from "@/test-utils";
import { AssistantMessage } from "./AssistantMessage";
import type { StoredPendingClarification } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type { ReactNode } from "react";

type MockMessage = {
  id: string;
  index: number;
  role: "assistant" | "user";
  content: Array<
    | { type: "text"; text: string }
    | { type: "data"; name: string; data: unknown }
  >;
  status?: { type: "running" | "complete" | "incomplete"; reason?: string };
  metadata: { custom: Record<string, unknown> };
};

const { messageState, threadMessages, partsProps } = vi.hoisted(() => {
  const initialMessage: MockMessage = {
    id: "assistant-1",
    index: 0,
    role: "assistant",
    content: [{ type: "text", text: "Two rows." }],
    status: { type: "complete" },
    metadata: { custom: {} },
  };
  return {
    partsProps: { current: undefined as unknown },
    messageState: initialMessage,
    threadMessages: {
      current: [initialMessage] as readonly MockMessage[],
    },
  };
});

vi.mock("@assistant-ui/react", () => {
  return {
    useMessage: <Selected,>(
      selector: (message: MockMessage) => Selected,
    ): Selected => {
      return selector(messageState);
    },
    useThread: <Selected,>(
      selector: (thread: { messages: readonly MockMessage[] }) => Selected,
    ): Selected => {
      return selector({ messages: threadMessages.current });
    },
    MessagePrimitive: {
      Root: ({ children }: { children: ReactNode }) => {
        return <div data-testid="message-root">{children}</div>;
      },
      Parts: (props: unknown) => {
        partsProps.current = props;
        return <span>Message content</span>;
      },
    },
    ActionBarPrimitive: {
      Root: ({ children }: { children: ReactNode }) => {
        return <div>{children}</div>;
      },
      Reload: ({ children }: { children: ReactNode }) => {
        return <button type="button">{children}</button>;
      },
    },
  };
});

const PENDING_CLARIFICATION: StoredPendingClarification = {
  question: "Which region?",
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
};

function _renderWithPendingClarification(
  pendingClarification: StoredPendingClarification = PENDING_CLARIFICATION,
): void {
  render(
    <ChatPanelStateManager.Provider
      initialStateOverrides={{
        isOpen: true,
        isAvailable: true,
        layout: "docked",
        pendingClarification,
        pendingCaseTypeDraft: undefined,
        contextTray: [],
      }}
    >
      <AssistantMessage />
    </ChatPanelStateManager.Provider>,
  );
}

describe("AssistantMessage", () => {
  beforeEach(() => {
    messageState.id = "assistant-1";
    messageState.index = 0;
    messageState.role = "assistant";
    messageState.content = [{ type: "text", text: "Two rows." }];
    messageState.status = { type: "complete" };
    messageState.metadata = { custom: {} };
    threadMessages.current = [messageState];
  });

  it("omits an internal discovery continuation", () => {
    messageState.metadata = {
      custom: { isDiscoveryContinuation: true },
    };

    render(<AssistantMessage />);

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it("omits an internal view-change message", () => {
    messageState.metadata = {
      custom: { isViewChange: true },
    };

    render(<AssistantMessage />);

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it("renders an ordinary transcript message", () => {
    render(<AssistantMessage />);

    expect(screen.getByTestId("message-root")).toBeVisible();
  });

  it("draws agent query results with the lazily loaded result part", () => {
    render(<AssistantMessage />);

    const props = partsProps.current as {
      components: { data: { by_name: Record<string, unknown> } };
    };
    expect(props.components.data.by_name[AgentQueryResult.PART_NAME]).toBe(
      AgentQueryResultPartLazy,
    );
  });

  it("draws dashboard cards with the lazily loaded card part", () => {
    render(<AssistantMessage />);

    const props = partsProps.current as {
      components: { data: { by_name: Record<string, unknown> } };
    };
    expect(props.components.data.by_name[AgentDashboardBlock.PART_NAME]).toBe(
      AgentDashboardBlockPartLazy,
    );
  });

  it("omits a blank trailing completed reply when a clarification is pending", () => {
    messageState.content = [];
    messageState.status = { type: "complete" };

    _renderWithPendingClarification();

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it("omits a blank reply before a trailing view change when a clarification is pending", () => {
    messageState.content = [];
    messageState.status = { type: "complete" };
    threadMessages.current = [
      messageState,
      {
        id: "view-1",
        index: 1,
        role: "user",
        content: [
          {
            type: "text",
            text: "[View changed: app=other; route=/acme; dataset=none; dashboard=none]",
          },
        ],
        metadata: ChatViewEvent.metadata,
      },
    ];

    _renderWithPendingClarification();

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it("keeps a blank incomplete reply visible even when a clarification is pending", () => {
    messageState.content = [];
    messageState.status = { type: "incomplete", reason: "error" };

    _renderWithPendingClarification();

    expect(screen.getByTestId("message-root")).toBeVisible();
    expect(
      screen.getByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeVisible();
  });

  it("keeps an earlier blank reply visible when a later message follows it", () => {
    messageState.content = [];
    messageState.status = { type: "complete" };
    threadMessages.current = [
      messageState,
      {
        id: "user-1",
        index: 1,
        role: "user",
        content: [{ type: "text", text: "What else?" }],
        metadata: { custom: {} },
      },
    ];

    _renderWithPendingClarification();

    expect(screen.getByTestId("message-root")).toBeVisible();
  });

  it.each([
    ["empty text", [{ type: "text" as const, text: "" }]],
    ["whitespace-only text", [{ type: "text" as const, text: " \n\t " }]],
  ])(
    "omits a live %s trailing reply when a clarification is pending",
    (_label, content) => {
      messageState.content = content;
      messageState.status = { type: "complete" };

      _renderWithPendingClarification();

      expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
    },
  );

  it("shows the failure notice for a live whitespace-only reply with no pending clarification", () => {
    messageState.content = [{ type: "text", text: "  \n" }];
    messageState.status = { type: "complete" };

    render(<AssistantMessage />);

    expect(
      screen.getByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeVisible();
  });

  it("keeps a reply with empty text and a query result part visible as content", () => {
    messageState.content = [
      { type: "text", text: "" },
      { type: "data", name: AgentQueryResult.PART_NAME, data: {} },
    ];
    messageState.status = { type: "complete" };

    render(<AssistantMessage />);

    expect(screen.getByText("Message content")).toBeVisible();
    expect(
      screen.queryByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeNull();
  });

  it("omits a blank settled reply whose id matches pendingClarification.assistantMessageId", () => {
    messageState.id = "assistant-1";
    messageState.content = [];
    messageState.status = { type: "complete" };
    threadMessages.current = [
      messageState,
      {
        id: "user-2",
        index: 1,
        role: "user",
        content: [{ type: "text", text: "Another question" }],
        metadata: { custom: {} },
      },
    ];

    _renderWithPendingClarification({
      ...PENDING_CLARIFICATION,
      assistantMessageId: "assistant-1",
    });

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it("keeps a blank settled reply visible when another assistant message owns the pending clarification", () => {
    messageState.id = "assistant-2";
    messageState.content = [];
    messageState.status = { type: "complete" };
    threadMessages.current = [messageState];

    _renderWithPendingClarification({
      ...PENDING_CLARIFICATION,
      assistantMessageId: "assistant-1",
    });

    expect(screen.getByTestId("message-root")).toBeVisible();
    expect(
      screen.getByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeVisible();
  });

  it("falls back to matching the last non-view-change reply when assistantMessageId is absent", () => {
    messageState.id = "assistant-legacy";
    messageState.content = [];
    messageState.status = { type: "complete" };
    threadMessages.current = [messageState];

    _renderWithPendingClarification(PENDING_CLARIFICATION);

    expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
  });

  it.each([
    ["empty content", []],
    ["live empty text", [{ type: "text" as const, text: "" }]],
  ])(
    "omits a blank settled %s reply marked askedOnCard when skipped with no pending clarification",
    (_label, content) => {
      messageState.content = content;
      messageState.status = { type: "complete" };
      messageState.metadata = { custom: { askedOnCard: true } };
      threadMessages.current = [
        messageState,
        {
          id: "user-2",
          index: 1,
          role: "user",
          content: [{ type: "text", text: "Show something else" }],
          metadata: { custom: {} },
        },
      ];

      render(<AssistantMessage />);

      expect(screen.queryByTestId("message-root")).not.toBeInTheDocument();
    },
  );

  it.each(["error", "cancelled"] as const)(
    "keeps a blank %s incomplete reply visible even when marked askedOnCard",
    (reason) => {
      messageState.content = [];
      messageState.status = { type: "incomplete", reason };
      messageState.metadata = { custom: { askedOnCard: true } };

      render(<AssistantMessage />);

      expect(screen.getByTestId("message-root")).toBeVisible();
      expect(
        screen.getByText(
          "Avandar could not answer this time. Try again in a moment.",
        ),
      ).toBeVisible();
    },
  );

  it("keeps a reply with non-blank text visible even when marked askedOnCard", () => {
    messageState.content = [{ type: "text", text: "Which region?" }];
    messageState.status = { type: "complete" };
    messageState.metadata = { custom: { askedOnCard: true } };

    render(<AssistantMessage />);

    expect(screen.getByText("Message content")).toBeVisible();
  });

  it("keeps a reply with a query result part visible even when marked askedOnCard", () => {
    messageState.content = [
      { type: "text", text: "" },
      { type: "data", name: AgentQueryResult.PART_NAME, data: {} },
    ];
    messageState.status = { type: "complete" };
    messageState.metadata = { custom: { askedOnCard: true } };

    render(<AssistantMessage />);

    expect(screen.getByText("Message content")).toBeVisible();
    expect(
      screen.queryByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeNull();
  });
});
