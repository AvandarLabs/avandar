/**
 * Guards immediate persistence of user action turns on run start and `pagehide`
 * flushing of in-flight runs across real `ChatPanelStateManager.Provider`,
 * `useLocalRuntime`, `useChatRuntimeRefs`, `useChatSessionLifecycle`, and
 * `ChatThreadStore`.
 */
import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { Model } from "@avandar/models";
import { act, waitFor } from "@testing-library/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatSessionContext } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import {
  ChatThreadStore,
  type StoredPendingClarification,
} from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { detachActiveChatSession } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import {
  useChatRuntimeRefs,
  type ChatRuntimeDependencies,
  type ChatRuntimeRefs,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import { useChatSessionLifecycle } from "@/components/ChatPanel/useAvandarChatRuntime/useChatSessionLifecycle";
import { render, screen, within } from "@/test-utils";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";

const { apiPostMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

const WORKSPACE_ID = "ws-action-persist";
const USER_ID = "user-action-1";
const SESSION_ID = "s1";
const QUESTION = "Which region do you mean?";
const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";

const PENDING_CARD: StoredPendingClarification = {
  question: QUESTION,
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
  auditId: "audit-card-1",
  assistantMessageId: "assistant-card-1",
};

type HarnessHandle = {
  runtime: AssistantRuntime;
  refs: ChatRuntimeRefs;
  dispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
};

type HarnessProps = {
  adapter: ChatModelAdapter;
  onHandle: (handle: HarnessHandle) => void;
};

function _makeSessions(selectedId: string): ChatSessionActions {
  return {
    index: {
      selectedId,
      openIds: [selectedId],
      archivedIds: [],
      sessions: {
        [selectedId]: {
          id: selectedId,
          kind: "data",
          titleIsPlaceholder: true,
        },
      },
    },
    startDataSession: vi.fn(),
    startCaseDesignSession: vi.fn(),
    selectSession: vi.fn(),
    archiveSession: vi.fn(),
    reopenSession: vi.fn(),
    deleteArchivedSession: vi.fn(),
    setSessionTitle: vi.fn(),
  };
}

function _seedSavedClarificationThread(): void {
  ChatThreadStore.writeRecord({
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    sessionId: SESSION_ID,
    messages: [
      {
        id: "user-q1",
        role: "user",
        content: [{ type: "text", text: "How many cases?" }],
      },
      {
        id: "assistant-card-1",
        role: "assistant",
        content: [{ type: "text", text: QUESTION }],
      },
    ],
    pendingClarification: PENDING_CARD,
  });
}

function LifecycleHarnessInner(props: Readonly<HarnessProps>): ReactNode {
  const { adapter, onHandle } = props;
  const chatPanelState = ChatPanelStateManager.useState();
  const chatPanelDispatch = ChatPanelStateManager.useDispatch();
  const workspace = useMemo(() => {
    return createPartialDoubleForTest<Workspace.T>({
      id: WORKSPACE_ID,
      slug: WORKSPACE_ID,
    });
  }, []);
  const user = useMemo(() => {
    return createPartialDoubleForTest<User.T>({ id: USER_ID });
  }, []);
  const sessions = useMemo(() => {
    return _makeSessions(SESSION_ID);
  }, []);
  const [initialMessages] = useState(() => {
    return ChatThreadStore.readRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: SESSION_ID,
    }).messages;
  });
  const deps = useMemo(() => {
    return createPartialDoubleForTest<ChatRuntimeDependencies>({
      workspace,
      user,
      pageContext: Model.make("ChatPageContext", { app: "other" }),
      pathname: `/${WORKSPACE_ID}/settings`,
      dashboardEditorState: {},
      parseSql: vi.fn(),
      contextTray: chatPanelState.contextTray,
      pendingClarification: chatPanelState.pendingClarification,
      pendingCaseTypeDraft: chatPanelState.pendingCaseTypeDraft,
      sessions,
      activePlugins: [],
      copy: { messageNotSent: "(Not sent.)", agentUnavailable: "Unavailable." },
      titleRequestCopy: {
        locale: "en",
        placeholders: { data: "New chat", "case-design": "New case type" },
      },
    });
  }, [
    chatPanelState.contextTray,
    chatPanelState.pendingCaseTypeDraft,
    chatPanelState.pendingClarification,
    sessions,
    user,
    workspace,
  ]);
  const refs = useChatRuntimeRefs(deps);
  const runtime = useLocalRuntime(adapter, { initialMessages });
  useChatSessionLifecycle({
    runtime,
    refs,
    workspaceId: workspace.id,
    user,
    sessions,
    contextTray: chatPanelState.contextTray,
    chatPanelDispatch,
  });
  useEffect(() => {
    onHandle({ runtime, refs, dispatch: chatPanelDispatch });
  }, [chatPanelDispatch, onHandle, refs, runtime]);
  return (
    <ChatSessionContext.Provider value={sessions}>
      <AssistantRuntimeProvider runtime={runtime}>
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
      </AssistantRuntimeProvider>
    </ChatSessionContext.Provider>
  );
}

function ReloadedTranscript(
  props: Readonly<{
    messages: ThreadMessageLike[];
    pendingClarification?: StoredPendingClarification;
  }>,
): ReactNode {
  const runtime = useLocalRuntime(
    { run: vi.fn() },
    { initialMessages: props.messages },
  );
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

function _mountHarness(adapter: ChatModelAdapter): {
  getHandle: () => HarnessHandle;
  unmount: () => void;
} {
  let latest: HarnessHandle | undefined;
  const view = render(
    <ChatPanelStateManager.Provider
      initialStateOverrides={{
        isOpen: true,
        isAvailable: true,
        layout: "docked",
        pendingClarification: undefined,
        pendingCaseTypeDraft: undefined,
        contextTray: [],
      }}
    >
      <LifecycleHarnessInner
        adapter={adapter}
        onHandle={(handle) => {
          latest = handle;
        }}
      />
    </ChatPanelStateManager.Provider>,
  );
  return {
    getHandle: () => {
      if (!latest) {
        throw new Error("Expected lifecycle harness to mount");
      }
      return latest;
    },
    unmount: view.unmount,
  };
}

function _readStoredRecord() {
  return ChatThreadStore.readRecord({
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    sessionId: SESSION_ID,
  });
}

function _expectRetryableInterruptedReply(): void {
  const notice = screen.getByText(FAILED_REPLY);
  expect(notice).toBeVisible();
  const row = notice.closest("[data-message-id]");
  if (!(row instanceof HTMLElement)) {
    throw new Error("Expected interrupted reply row element");
  }
  expect(within(row).getByRole("button", { name: "Try again" })).toBeVisible();
}

describe("action turn immediate persistence and pagehide flush", () => {
  beforeEach(() => {
    window.localStorage.clear();
    apiPostMock.mockReset().mockResolvedValue({ title: "Unexpected title" });
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("persists a clarification-answer turn immediately on run start and keeps it retryable across reload", async () => {
    _seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      run: async () => {
        return deferred.promise;
      },
    });
    const { runtime, dispatch } = harness.getHandle();
    await waitFor(() => {
      expect(runtime.thread.getState().messages).toHaveLength(2);
    });

    dispatch.setPendingClarification(undefined);
    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "[Clarification answer: North]" }],
      metadata: ChatActionRecord.toMetadata({
        version: 1,
        kind: "clarification-answer",
        question: QUESTION,
        answer: { kind: "picked", text: "North" },
      }),
    });

    const immediateStored = _readStoredRecord();
    expect(immediateStored.pendingClarification).toBeUndefined();
    expect(immediateStored.messages).toHaveLength(4);
    expect(immediateStored.messages[2]?.metadata?.custom).toEqual({
      actionRecord: {
        version: 1,
        kind: "clarification-answer",
        question: QUESTION,
        answer: { kind: "picked", text: "North" },
      },
    });
    expect(immediateStored.messages[3]?.role).toBe("assistant");
    expect(immediateStored.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(JSON.stringify(immediateStored)).not.toContain("using-answer");
    expect(apiPostMock).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pagehide"));
    const afterPageHide = _readStoredRecord();
    expect(afterPageHide.pendingClarification).toBeUndefined();
    expect(afterPageHide.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(apiPostMock).not.toHaveBeenCalled();

    act(() => {
      runtime.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    });
    harness.unmount();

    const reloaded = render(
      <ReloadedTranscript
        messages={afterPageHide.messages}
        pendingClarification={afterPageHide.pendingClarification}
      />,
    );
    const record = await screen.findByTestId("chat-action-record");
    expect(within(record).getByText(QUESTION)).toBeVisible();
    expect(within(record).getByText('You chose "North"')).toBeVisible();
    expect(screen.getAllByText(QUESTION)).toHaveLength(1);
    _expectRetryableInterruptedReply();
    reloaded.unmount();
  });

  it("persists a different-lookup turn immediately and clears the consumed clarification card", async () => {
    _seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      run: async () => {
        return deferred.promise;
      },
    });
    const { runtime, dispatch } = harness.getHandle();
    await waitFor(() => {
      expect(runtime.thread.getState().messages).toHaveLength(2);
    });

    dispatch.setPendingClarification(undefined);
    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "[The local discovery lookup failed.]" }],
      metadata: ChatActionRecord.toMetadata({
        version: 1,
        kind: "different-lookup",
      }),
    });

    const stored = _readStoredRecord();
    expect(stored.pendingClarification).toBeUndefined();
    expect(stored.messages).toHaveLength(4);
    expect(stored.messages[2]?.metadata?.custom).toEqual({
      actionRecord: { version: 1, kind: "different-lookup" },
    });
    expect(stored.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(apiPostMock).not.toHaveBeenCalled();

    act(() => {
      runtime.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    });
    harness.unmount();

    const reloaded = render(
      <ReloadedTranscript
        messages={stored.messages}
        pendingClarification={stored.pendingClarification}
      />,
    );
    expect(
      await screen.findByText("You asked to search your data a different way"),
    ).toBeVisible();
    _expectRetryableInterruptedReply();
    reloaded.unmount();
  });

  it("persists a fix-failed-query turn immediately while preserving an unrelated pending clarification", async () => {
    _seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      run: async () => {
        return deferred.promise;
      },
    });
    const { runtime } = harness.getHandle();
    await waitFor(() => {
      expect(runtime.thread.getState().messages).toHaveLength(2);
    });

    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "Please fix the SQL and try again." }],
      metadata: ChatActionRecord.toMetadata({
        version: 1,
        kind: "fix-failed-query",
      }),
    });

    const stored = _readStoredRecord();
    expect(stored.pendingClarification).toEqual(PENDING_CARD);
    expect(stored.messages).toHaveLength(4);
    expect(stored.messages[2]?.metadata?.custom).toEqual({
      actionRecord: { version: 1, kind: "fix-failed-query" },
    });
    expect(stored.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(apiPostMock).not.toHaveBeenCalled();

    act(() => {
      runtime.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    });
    harness.unmount();

    const reloaded = render(
      <ReloadedTranscript
        messages={stored.messages}
        pendingClarification={stored.pendingClarification}
      />,
    );
    expect(await screen.findByText("You asked to fix the error")).toBeVisible();
    _expectRetryableInterruptedReply();
    reloaded.unmount();
  });

  it("clears pendingClarification in storage immediately when an automatic discovery continuation starts", async () => {
    _seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      run: async () => {
        return deferred.promise;
      },
    });
    const { runtime, dispatch } = harness.getHandle();
    await waitFor(() => {
      expect(runtime.thread.getState().messages).toHaveLength(2);
    });

    dispatch.setPendingClarification(undefined);
    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "[Clarification answer: North]" }],
      metadata: DiscoveryContinuationMessage.metadata,
    });

    const stored = _readStoredRecord();
    expect(stored.pendingClarification).toBeUndefined();
    expect(stored.messages).toHaveLength(4);
    expect(
      DiscoveryContinuationMessage.isInternal(stored.messages[2]?.metadata),
    ).toBe(true);
    expect(stored.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(apiPostMock).not.toHaveBeenCalled();

    act(() => {
      runtime.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    });
    harness.unmount();
  });

  it("flushes an in-flight turn with pending hosted consent on pagehide and skips writes after detach or owner mismatch", async () => {
    _seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      run: async () => {
        return deferred.promise;
      },
    });
    const { runtime, refs } = harness.getHandle();
    await waitFor(() => {
      expect(runtime.thread.getState().messages).toHaveLength(2);
    });

    act(() => {
      runtime.thread.append({
        role: "user",
        content: [{ type: "text", text: "Ordinary in-flight prompt" }],
      });
    });

    await waitFor(() => {
      expect(runtime.thread.getState().isRunning).toBe(true);
    });

    const messages = runtime.thread.getState().messages;
    const userMsg = messages[2]!;
    const assistantMsg = messages[3]!;
    refs.pendingHostedConsentRef.current.set(assistantMsg.id, {
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: SESSION_ID,
      generation: refs.chatGenerationRef.current,
      assistantMessageId: assistantMsg.id,
      userMessageId: userMsg.id,
      decision: { status: "approved", text: "Approved neutral wording" },
    });

    // Ordinary turns wait for pagehide or completion rather than writing on start.
    expect(_readStoredRecord().messages).toHaveLength(2);

    window.dispatchEvent(new Event("pagehide"));

    const flushed = _readStoredRecord();
    expect(flushed.messages).toHaveLength(4);
    expect(flushed.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(HostedUserMessage.getDecision(flushed.messages[3]?.metadata)).toEqual(
      {
        status: "approved",
        text: "Approved neutral wording",
      },
    );
    expect(apiPostMock).not.toHaveBeenCalled();

    // Owner mismatch blocks pagehide from writing to another session slot.
    refs.activeSessionIdRef.current = "other-session";
    window.localStorage.clear();
    window.dispatchEvent(new Event("pagehide"));
    expect(_readStoredRecord().messages).toEqual([]);
    expect(
      ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "other-session",
      }).messages,
    ).toEqual([]);

    // Detaching clears active ownership so subsequent pagehide events do not write.
    refs.activeSessionIdRef.current = SESSION_ID;
    act(() => {
      detachActiveChatSession({ refs, runtime });
    });
    window.localStorage.clear();
    window.dispatchEvent(new Event("pagehide"));
    expect(_readStoredRecord().messages).toEqual([]);

    deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    harness.unmount();
  });
});
