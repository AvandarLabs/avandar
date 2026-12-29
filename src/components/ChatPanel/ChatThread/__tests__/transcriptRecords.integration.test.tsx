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
import { describe, expect, it, vi } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { render, screen, within } from "@/test-utils";
import type { ChatActionRecordData } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import type { ThreadMessageLike } from "@assistant-ui/react";
import type { ReactNode } from "react";

const QUESTION = "Which region do you mean?";
const WIRE_ANSWER = "[Clarification answer: North]";
const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";

function Transcript(props: { messages: ThreadMessageLike[] }): ReactNode {
  const runtime = useLocalRuntime(
    { run: vi.fn() },
    { initialMessages: props.messages },
  );
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Messages
        components={{ UserMessage, AssistantMessage }}
      />
    </AssistantRuntimeProvider>
  );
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
});
