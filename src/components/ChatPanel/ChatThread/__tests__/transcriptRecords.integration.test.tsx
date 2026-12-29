/**
 * Draws saved threads with the real chat runtime and checks what the user
 * reads: a record for each answered question, the question once, and a
 * reply that failed.
 */
import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { act, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatSessionContext } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { makeLikesFromThreadMessages } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers";
import { render, screen, within } from "@/test-utils";
import type { ChatActionRecordData } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import type { StoredPendingClarification } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";
import type { ReactNode } from "react";

const QUESTION = "Which region do you mean?";
const WIRE_ANSWER = "[Clarification answer: North]";
const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";
const PENDING_CLARIFICATION: StoredPendingClarification = {
  question: QUESTION,
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
};

function Transcript(props: {
  messages?: ThreadMessageLike[];
  adapter?: ChatModelAdapter;
  pendingClarification?: StoredPendingClarification;
  onRuntime?: (runtime: AssistantRuntime) => void;
}): ReactNode {
  const runtime = useLocalRuntime(
    props.adapter ?? { run: vi.fn() },
    props.messages ? { initialMessages: props.messages } : undefined,
  );
  useEffect(() => {
    props.onRuntime?.(runtime);
  }, [props.onRuntime, runtime]);
  return (
    <ChatPanelStateManager.Provider
      initialStateOverrides={{
        isOpen: true,
        isAvailable: true,
        layout: "docked",
        pendingClarification: props.pendingClarification,
        pendingCaseTypeDraft: undefined,
        contextTray: [],
      }}
    >
      <ChatSessionContext.Provider value={undefined}>
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadPrimitive.Messages
            components={{ UserMessage, AssistantMessage }}
          />
        </AssistantRuntimeProvider>
      </ChatSessionContext.Provider>
    </ChatPanelStateManager.Provider>
  );
}

function _renderLiveTranscript(options: {
  result: ChatModelRunResult;
  pendingClarification?: StoredPendingClarification;
}): { getRuntime: () => AssistantRuntime } {
  let activeRuntime: AssistantRuntime | undefined;
  const adapter: ChatModelAdapter = {
    run: async () => {
      return options.result;
    },
  };
  render(
    <Transcript
      adapter={adapter}
      pendingClarification={options.pendingClarification}
      onRuntime={(runtime) => {
        activeRuntime = runtime;
      }}
    />,
  );
  return {
    getRuntime: () => {
      if (!activeRuntime) {
        throw new Error("Expected live chat runtime to be mounted");
      }
      return activeRuntime;
    },
  };
}

function _reply(text: string): ThreadMessageLike {
  return { role: "assistant", content: [{ type: "text", text }] };
}

function _answer(
  answer: Extract<
    ChatActionRecordData,
    { kind: "clarification-answer" }
  >["answer"],
): ThreadMessageLike {
  return {
    role: "user",
    content: [{ type: "text", text: WIRE_ANSWER }],
    metadata: ChatActionRecord.toMetadata({
      version: 1,
      kind: "clarification-answer",
      question: QUESTION,
      answer,
    }),
  };
}

const PICKED_NORTH = _answer({ kind: "picked", text: "North" });

afterEach(() => {
  window.localStorage.clear();
});

describe("records in the transcript", () => {
  it.each([
    ["picked", PICKED_NORTH, 'You chose "North"'],
    [
      "typed",
      _answer({ kind: "typed", text: "West corridor" }),
      'You answered "West corridor"',
    ],
    [
      "none-of-above",
      _answer({ kind: "none-of-above" }),
      'You chose "None of the above"',
    ],
  ])(
    "shows the question above a %s answer",
    async (_kind, message, expected) => {
      render(<Transcript messages={[message]} />);

      const record = await screen.findByTestId("chat-action-record");
      expect(within(record).getByText(QUESTION)).toBeVisible();
      expect(within(record).getByText(expected)).toBeVisible();
    },
  );

  it.each([
    ["different-lookup", "You asked to search your data a different way"],
    ["fix-failed-query", "You asked to fix the error"],
  ] as const)(
    "shows a %s message in plain words instead of what it sent",
    async (kind, expected) => {
      const sentText = "Please fix the SQL and try again.";
      render(
        <Transcript
          messages={[
            {
              role: "user",
              content: [{ type: "text", text: sentText }],
              metadata: ChatActionRecord.toMetadata({ version: 1, kind }),
            },
          ]}
        />,
      );

      expect(await screen.findByText(expected)).toBeVisible();
      expect(screen.queryByText(sentText)).toBeNull();
    },
  );

  it("shows an answer saved without its question by its answer line", async () => {
    render(
      <Transcript
        messages={[
          { role: "user", content: [{ type: "text", text: WIRE_ANSWER }] },
        ]}
      />,
    );

    const record = await screen.findByTestId("chat-action-record");
    expect(record).toHaveTextContent(/^You chose "North"$/);
  });

  it("shows the same record after the chat is saved and read again", async () => {
    const thread = { workspaceId: "ws-records", userId: "user-1" };
    ChatThreadStore.write({
      ...thread,
      messages: [_reply("Checking."), PICKED_NORTH],
    });

    render(<Transcript messages={[...ChatThreadStore.read(thread)]} />);

    const record = await screen.findByTestId("chat-action-record");
    expect(within(record).getByText(QUESTION)).toBeVisible();
    expect(within(record).getByText('You chose "North"')).toBeVisible();
  });

  it("keeps an incomplete answer line in the user's bubble", async () => {
    const text = "[Clarification answer: incomplete";
    render(
      <Transcript
        messages={[{ role: "user", content: [{ type: "text", text }] }]}
      />,
    );

    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.queryByTestId("chat-action-record")).toBeNull();
  });
});

describe("a question its answer shows", () => {
  it("shows a question once when the reply before the answer repeats it", async () => {
    render(<Transcript messages={[_reply(QUESTION), PICKED_NORTH]} />);

    await screen.findByTestId("chat-action-record");
    expect(screen.getAllByText(QUESTION)).toHaveLength(1);
  });

  it("keeps a reply that said something else before the question", async () => {
    render(
      <Transcript messages={[_reply("Two regions match."), PICKED_NORTH]} />,
    );

    expect(await screen.findByText("Two regions match.")).toBeVisible();
    expect(screen.getByText(QUESTION)).toBeVisible();
  });

  it("shows nothing for a blank reply that asked it", async () => {
    render(
      <Transcript
        messages={[{ role: "assistant", content: [] }, PICKED_NORTH]}
      />,
    );

    await screen.findByTestId("chat-action-record");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("a reply that failed", () => {
  it("says so and offers to try again", async () => {
    render(
      <Transcript
        messages={[
          { role: "user", content: [{ type: "text", text: "How many?" }] },
          { role: "assistant", content: [] },
        ]}
      />,
    );

    expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("still shows the failure notice after reload when no clarification is pending", async () => {
    const thread = { workspaceId: "ws-failed-reload", userId: "user-1" };
    ChatThreadStore.writeRecord({
      ...thread,
      messages: [
        { role: "user", content: [{ type: "text", text: "How many?" }] },
        _reply(""),
      ],
    });
    const stored = ChatThreadStore.readRecord(thread);

    render(
      <Transcript
        messages={stored.messages}
        pendingClarification={stored.pendingClarification}
      />,
    );

    expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

describe("a blank reply above a pending clarification", () => {
  it("hides the blank trailing reply saved alongside a pending clarification", async () => {
    const thread = { workspaceId: "ws-pending-clarify", userId: "user-1" };
    ChatThreadStore.writeRecord({
      ...thread,
      messages: [
        { role: "user", content: [{ type: "text", text: "How many?" }] },
        _reply(""),
      ],
      pendingClarification: PENDING_CLARIFICATION,
    });
    const stored = ChatThreadStore.readRecord(thread);

    render(
      <Transcript
        messages={stored.messages}
        pendingClarification={stored.pendingClarification}
      />,
    );

    expect(await screen.findByText("How many?")).toBeVisible();
    expect(screen.queryByText(/Avandar could not answer this time/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("hides a blank reply followed only by a view change while a clarification is pending", async () => {
    render(
      <Transcript
        messages={[
          { role: "user", content: [{ type: "text", text: "How many?" }] },
          _reply(""),
          ChatViewEvent.makeThreadMessageLikeFromSnapshot({
            app: "other",
            route: "/acme",
          }),
        ]}
        pendingClarification={PENDING_CLARIFICATION}
      />,
    );

    expect(await screen.findByText("How many?")).toBeVisible();
    expect(screen.queryByText(/Avandar could not answer this time/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("live blank and data-part replies", () => {
  it.each([
    ["empty text", ""],
    ["whitespace-only text", " \n "],
  ])(
    "shows the failure notice for a live %s reply and keeps it after reset",
    async (_label, text) => {
      const { getRuntime } = _renderLiveTranscript({
        result: { content: [{ type: "text", text }] },
      });

      await act(async () => {
        getRuntime().thread.append({
          role: "user",
          content: [{ type: "text", text: "How many?" }],
        });
      });

      await waitFor(() => {
        expect(getRuntime().thread.getState().isRunning).toBe(false);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();

      const savedLikes = makeLikesFromThreadMessages(
        getRuntime().thread.getState().messages,
      );
      await act(async () => {
        getRuntime().thread.reset(savedLikes);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  );

  it("hides a live blank text reply when a clarification is pending", async () => {
    const { getRuntime } = _renderLiveTranscript({
      result: { content: [{ type: "text", text: "" }] },
      pendingClarification: PENDING_CLARIFICATION,
    });

    await act(async () => {
      getRuntime().thread.append({
        role: "user",
        content: [{ type: "text", text: "How many?" }],
      });
    });

    await waitFor(() => {
      expect(getRuntime().thread.getState().isRunning).toBe(false);
    });

    expect(await screen.findByText("How many?")).toBeVisible();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("renders a query result card when live text is empty alongside a data part", async () => {
    const queryResult = AgentQueryResult.create({
      sql: "SELECT 1 AS count",
      title: "Case count",
    });
    const { getRuntime } = _renderLiveTranscript({
      result: {
        content: [
          { type: "text", text: "" },
          AgentQueryResult.toDataPart(queryResult),
        ],
      },
    });

    await act(async () => {
      getRuntime().thread.append({
        role: "user",
        content: [{ type: "text", text: "Show the count" }],
      });
    });

    await waitFor(() => {
      expect(getRuntime().thread.getState().isRunning).toBe(false);
    });

    expect(await screen.findByRole("group")).toBeVisible();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
  });
});

describe("unfinished replies serialized alongside a pending clarification", () => {
  it.each([
    ["legacy card without assistantMessageId", PENDING_CLARIFICATION],
    [
      "owned card with assistantMessageId",
      { ...PENDING_CLARIFICATION, assistantMessageId: "card-owner-id" },
    ],
  ])(
    "keeps a failed reply visible after reset with a %s and strips status error text",
    async (_label, pendingClarification) => {
      let activeRuntime: AssistantRuntime | undefined;
      const adapter: ChatModelAdapter = {
        run: async () => {
          throw new Error("secret backend error");
        },
      };
      render(
        <Transcript
          adapter={adapter}
          pendingClarification={pendingClarification}
          onRuntime={(runtime) => {
            activeRuntime = runtime;
          }}
        />,
      );

      await act(async () => {
        activeRuntime!.thread.append({
          role: "user",
          content: [{ type: "text", text: "Retry this question" }],
          startRun: false,
        });
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().messages).toHaveLength(1);
      });

      const parentId = activeRuntime!.thread.getState().messages[0]!.id;
      await act(async () => {
        await expect(
          Promise.resolve(activeRuntime!.thread.startRun({ parentId })),
        ).rejects.toThrow("secret backend error");
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().isRunning).toBe(false);
      });

      const savedLikes = makeLikesFromThreadMessages(
        activeRuntime!.thread.getState().messages,
      );
      const serialized = JSON.stringify(savedLikes);
      expect(serialized).not.toContain("secret backend error");

      const restored: ThreadMessageLike[] = JSON.parse(serialized);
      await act(async () => {
        activeRuntime!.thread.reset(restored);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  );

  it("keeps a reply serialized while running visible after reset even with a pending clarification", async () => {
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    let activeRuntime: AssistantRuntime | undefined;
    const adapter: ChatModelAdapter = {
      run: async () => {
        return deferred.promise;
      },
    };
    render(
      <Transcript
        adapter={adapter}
        pendingClarification={PENDING_CLARIFICATION}
        onRuntime={(runtime) => {
          activeRuntime = runtime;
        }}
      />,
    );

    await act(async () => {
      activeRuntime!.thread.append({
        role: "user",
        content: [{ type: "text", text: "Still running question" }],
      });
    });

    await waitFor(() => {
      expect(activeRuntime!.thread.getState().isRunning).toBe(true);
    });

    const savedLikes = makeLikesFromThreadMessages(
      activeRuntime!.thread.getState().messages,
    );
    const restored: ThreadMessageLike[] = JSON.parse(
      JSON.stringify(savedLikes),
    );
    await act(async () => {
      activeRuntime!.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Too late" }] });
    });
    await act(async () => {
      activeRuntime!.thread.reset(restored);
    });

    expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});
