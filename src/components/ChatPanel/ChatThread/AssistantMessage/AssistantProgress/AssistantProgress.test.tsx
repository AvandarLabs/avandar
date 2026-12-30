/** Behavioral tests for the words a running reply shows. */
import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { act } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatSessionContext } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import { ChatTurnProgressStore } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnProgressStore";
import { createChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import { render, screen } from "@/test-utils";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";
import type { ReactNode } from "react";

const REPLY_ID = "reply-1";

const RUNNING_REPLY_MESSAGES: ThreadMessageLike[] = [
  { role: "user", content: [{ type: "text", text: "How many?" }] },
  {
    id: REPLY_ID,
    role: "assistant",
    content: [],
    status: { type: "running" },
  },
];

function ProgressTestThread({
  adapter,
  initialMessages,
  onRuntime,
}: Readonly<{
  adapter?: ChatModelAdapter;
  initialMessages?: ThreadMessageLike[];
  onRuntime?: (runtime: AssistantRuntime) => void;
}>): ReactNode {
  const runtime = useLocalRuntime(adapter ?? { run: vi.fn() }, {
    initialMessages,
  });
  useEffect(() => {
    onRuntime?.(runtime);
  }, [onRuntime, runtime]);
  return (
    <ChatSessionContext.Provider value={undefined}>
      <AssistantRuntimeProvider runtime={runtime}>
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
      </AssistantRuntimeProvider>
    </ChatSessionContext.Provider>
  );
}

/** The runtime draws its first messages a moment after it mounts. */
async function _renderRunningReply(): Promise<ReturnType<typeof render>> {
  const rendered = render(
    <ProgressTestThread initialMessages={RUNNING_REPLY_MESSAGES} />,
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return rendered;
}

function _reportStep(step: ChatTurnStep): void {
  act(() => {
    ChatTurnProgressStore.setStep({ messageId: REPLY_ID, step });
  });
}

function _wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("AssistantProgress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    ChatTurnProgressStore.clearStep(REPLY_ID);
    vi.useRealTimers();
  });

  it("opens with what the user just did", async () => {
    await _renderRunningReply();

    expect(screen.getByRole("status")).toHaveTextContent(
      /^Working on your question…$/,
    );
  });

  it("offers no way to try again while the reply is running", async () => {
    await _renderRunningReply();

    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("keeps the opening words for half a second", async () => {
    await _renderRunningReply();

    _reportStep("reading-datasets");
    _wait(499);
    expect(screen.getByText("Working on your question…")).toBeVisible();

    _wait(1);
    expect(screen.getByText("Looking at your datasets…")).toBeVisible();
  });

  it("shows only the latest of several quick steps", async () => {
    await _renderRunningReply();

    _reportStep("reading-datasets");
    _wait(200);
    _reportStep("deciding");
    _wait(200);
    _reportStep("getting-results");
    _wait(100);

    expect(screen.getByRole("status")).toHaveTextContent(
      /^Getting the results from your data…$/,
    );
  });

  it("returns to the opening words when the reported step is gone", async () => {
    await _renderRunningReply();
    _wait(500);
    _reportStep("waiting-for-user");
    _wait(500);
    expect(screen.getByText("Waiting for your OK…")).toBeVisible();

    act(() => {
      ChatTurnProgressStore.clearStep(REPLY_ID);
    });
    _wait(500);

    expect(screen.getByText("Working on your question…")).toBeVisible();
  });

  it("adds a second line when one line has shown for ten seconds", async () => {
    await _renderRunningReply();

    _wait(9_999);
    expect(screen.queryByText("Still working on this…")).toBeNull();

    _wait(1);
    expect(screen.getByText("Still working on this…")).toBeVisible();
  });

  it("removes the second line when the first line changes", async () => {
    await _renderRunningReply();
    _wait(10_000);

    _reportStep("deciding");
    _wait(0);

    expect(screen.getByText("Working out how to answer…")).toBeVisible();
    expect(screen.queryByText("Still working on this…")).toBeNull();
  });

  it("never adds the second line while it waits for the user", async () => {
    await _renderRunningReply();
    _reportStep("waiting-for-user");

    _wait(20_000);

    expect(screen.getByRole("status")).toHaveTextContent(
      /^Waiting for your OK…$/,
    );
  });

  it("holds the opening words for half a second even when a step arrives before mount", async () => {
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    let liveRuntime: AssistantRuntime | undefined;
    let assistantMessageId: string | undefined;
    const adapter: ChatModelAdapter = {
      run: async ({ unstable_assistantMessageId }) => {
        assistantMessageId = unstable_assistantMessageId;
        if (unstable_assistantMessageId) {
          ChatTurnProgressStore.setStep({
            messageId: unstable_assistantMessageId,
            step: "reading-datasets",
          });
        }
        return deferred.promise;
      },
    };

    render(
      <ProgressTestThread
        adapter={adapter}
        onRuntime={(runtime) => {
          liveRuntime = runtime;
        }}
      />,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      liveRuntime!.thread.append({
        role: "user",
        content: [{ type: "text", text: "[Clarification answer: North]" }],
        metadata: ChatActionRecord.toMetadata({
          version: 1,
          kind: "clarification-answer",
          question: "Which region?",
          answer: { kind: "picked", text: "North" },
        }),
      });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText("Using your answer…")).toBeVisible();

    _wait(499);
    expect(screen.getByText("Using your answer…")).toBeVisible();

    _wait(1);
    expect(screen.getByText("Looking at your datasets…")).toBeVisible();

    if (assistantMessageId) {
      ChatTurnProgressStore.clearStep(assistantMessageId);
    }
    deferred.resolve({ content: [{ type: "text", text: "Done." }] });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  });

  it("shows a finished reply immediately when it completes during the opening hold", async () => {
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    let liveRuntime: AssistantRuntime | undefined;
    let assistantMessageId: string | undefined;
    const adapter: ChatModelAdapter = {
      run: async ({ unstable_assistantMessageId }) => {
        assistantMessageId = unstable_assistantMessageId;
        if (unstable_assistantMessageId) {
          ChatTurnProgressStore.setStep({
            messageId: unstable_assistantMessageId,
            step: "reading-datasets",
          });
        }
        return deferred.promise;
      },
    };

    render(
      <ProgressTestThread
        adapter={adapter}
        onRuntime={(runtime) => {
          liveRuntime = runtime;
        }}
      />,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      liveRuntime!.thread.append({
        role: "user",
        content: [{ type: "text", text: "[Clarification answer: North]" }],
        metadata: ChatActionRecord.toMetadata({
          version: 1,
          kind: "clarification-answer",
          question: "Which region?",
          answer: { kind: "picked", text: "North" },
        }),
      });
      await vi.advanceTimersByTimeAsync(0);
    });

    _wait(100);
    expect(screen.getByText("Using your answer…")).toBeVisible();

    await act(async () => {
      deferred.resolve({ content: [{ type: "text", text: "Done." }] });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText("Done.")).toBeVisible();
    expect(screen.queryByText("Using your answer…")).toBeNull();
    if (assistantMessageId) {
      ChatTurnProgressStore.clearStep(assistantMessageId);
    }
  });

  it("resumes on the active reported step when remounting after the opening hold", async () => {
    const firstRender = await _renderRunningReply();
    _wait(500);
    _reportStep("getting-results");
    _wait(500);
    expect(
      screen.getByText("Getting the results from your data…"),
    ).toBeVisible();

    firstRender.unmount();

    await _renderRunningReply();

    expect(
      screen.getByText("Getting the results from your data…"),
    ).toBeVisible();
    expect(screen.queryByText("Working on your question…")).toBeNull();
  });

  it("resumes on the active step on remount after a pre-step waiting overlay closed", async () => {
    const reporter = createChatTurnProgressReporter({
      messageId: REPLY_ID,
      isAbandoned: () => {
        return false;
      },
    });
    reporter.setWaitingForUser(true);

    const firstRender = await _renderRunningReply();
    _wait(500);
    expect(screen.getByText("Waiting for your OK…")).toBeVisible();

    act(() => {
      reporter.setWaitingForUser(false);
    });
    act(() => {
      reporter.report("getting-results");
    });
    _wait(500);
    expect(
      screen.getByText("Getting the results from your data…"),
    ).toBeVisible();

    firstRender.unmount();

    await _renderRunningReply();

    expect(
      screen.getByText("Getting the results from your data…"),
    ).toBeVisible();
    expect(screen.queryByText("Working on your question…")).toBeNull();
    reporter.finish();
  });
});
