/**
 * Verifies whose attachments and open cards `ChatPanel` hands to a chat, and
 * when it lets a person start one.
 */
import { noop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPanel } from "@/components/ChatPanel/ChatPanel/ChatPanel";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatSessionIndexProvider } from "@/components/ChatPanel/ChatSessionProvider/ChatSessionIndexProvider";
import {
  ChatSessionContext,
  ChatSessionsLoadContext,
  useChatSessions,
} from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { act, fireEvent, render, screen } from "@/test-utils";
import type { ReactNode } from "react";

type PanelState = ReturnType<typeof ChatPanelStateManager.useState>;
type PanelDispatch = ReturnType<typeof ChatPanelStateManager.useDispatch>;
type ShownChat = Pick<
  PanelState,
  "contextTray" | "pendingCaseTypeDraft" | "pendingClarification"
> & { userId: string };

const refs = vi.hoisted(() => {
  return { userId: "ana" };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: refs.userId };
    },
  };
});

vi.mock(
  "@/components/Nux/NuxTour/useNuxOpenChatPanel/NuxOpenChatPanelEffect",
  () => {
    return {
      NuxOpenChatPanelEffect: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/useChatViewTranscript/ChatViewTranscriptSync",
  () => {
    return {
      ChatViewTranscriptSync: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/ChatSessionRuntimeProvider/ChatSessionRuntimeProvider",
  () => {
    return {
      ChatSessionRuntimeProvider: ({ children }: { children: ReactNode }) => {
        return children;
      },
    };
  },
);

const shownChats: ShownChat[] = [];

// Records every render of the chat, because state that is replaced right
// after the first one was still on screen.
vi.mock("@/components/ChatPanel/ChatThread/ChatThread", async () => {
  const { ChatPanelStateManager: Manager } =
    await import("@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager");
  return {
    ChatThread: () => {
      const { contextTray, pendingCaseTypeDraft, pendingClarification } =
        Manager.useState();
      shownChats.push({
        userId: refs.userId,
        contextTray,
        pendingCaseTypeDraft,
        pendingClarification,
      });
      return <p>{`Chat of ${refs.userId}`}</p>;
    },
  };
});

let dispatch: PanelDispatch;
let openSessionIds: readonly string[] | undefined;

function PanelProbe(): null {
  dispatch = ChatPanelStateManager.useDispatch();
  openSessionIds = useChatSessions()?.index.openIds;
  return null;
}

function _createPanel(): JSX.Element {
  return (
    <ChatPanelStateManager.Provider>
      <ChatSessionIndexProvider workspaceId="workspace-1">
        <PanelProbe />
        <ChatPanel />
      </ChatSessionIndexProvider>
    </ChatPanelStateManager.Provider>
  );
}

describe("ChatPanel", () => {
  beforeEach(() => {
    window.localStorage.clear();
    shownChats.length = 0;
    refs.userId = "ana";
  });

  it("never shows one person's attachments and open cards in the next person's chat", async () => {
    const { rerender } = render(_createPanel());
    await screen.findByText("Chat of ana");
    act(() => {
      dispatch.setContextTray([
        {
          gadgetType: "dataset",
          gadgetId: "11111111-1111-4111-8111-111111111111",
          subId: null,
        },
      ]);
      dispatch.setPendingClarification({
        question: "Which year?",
        responseShape: { kind: "free_text" },
        turnNumber: 1,
      });
      dispatch.setPendingCaseTypeDraft({
        name: "Measles",
        allowManualCreation: false,
        sourceDatasets: [],
        attributes: [],
        manualEntryAttributes: [],
      });
    });
    expect(shownChats.at(-1)).toMatchObject({
      userId: "ana",
      pendingClarification: { question: "Which year?" },
    });

    refs.userId = "ben";
    rerender(_createPanel());
    await screen.findByText("Chat of ben");

    const chatsOfBen = shownChats.filter(({ userId }) => {
      return userId === "ben";
    });
    expect(chatsOfBen).not.toEqual([]);
    chatsOfBen.forEach((chat) => {
      expect(chat).toEqual({
        userId: "ben",
        contextTray: [],
        pendingCaseTypeDraft: undefined,
        pendingClarification: undefined,
      });
    });
  });

  it("starts another chat from New chat once the chats are loaded", async () => {
    render(_createPanel());
    await screen.findByText("Chat of ana");
    expect(openSessionIds).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "New chat" }));

    expect(openSessionIds).toHaveLength(2);
  });

  it.each(["loading", "failed"] as const)(
    "disables New chat without loaded chats (%s)",
    (status) => {
      render(
        <ChatPanelStateManager.Provider>
          <ChatSessionsLoadContext.Provider value={{ status, retry: noop }}>
            <ChatSessionContext.Provider value={undefined}>
              <ChatPanel />
            </ChatSessionContext.Provider>
          </ChatSessionsLoadContext.Provider>
        </ChatPanelStateManager.Provider>,
      );

      expect(screen.getByRole("button", { name: "New chat" })).toBeDisabled();
    },
  );
});
