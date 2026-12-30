/**
 * Guards immediate persistence of user action turns on run start and `pagehide`
 * flushing of in-flight runs across real `ChatPanelStateManager.Provider`,
 * `useLocalRuntime`, `useChatRuntimeRefs`, `useChatSessionLifecycle`, and
 * `ChatThreadStore`.
 */
import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { TranscriptTestHarness as ReloadedTranscript } from "@/components/ChatPanel/ChatThread/__tests__/TranscriptTestHarness";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import {
  ACTION_PENDING_CARD as PENDING_CARD,
  ACTION_QUESTION as QUESTION,
  ACTION_SESSION_ID as SESSION_ID,
  ACTION_USER_ID as USER_ID,
  ACTION_WORKSPACE_ID as WORKSPACE_ID,
  ActionTurnLifecycleHarness as LifecycleHarnessInner,
  type ActionTurnHarnessHandle as HarnessHandle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHarness";
import { seedSavedClarificationThread as _seedSavedClarificationThread } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHelpers";
import { render, screen, within } from "@/test-utils";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";

const { apiPostMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";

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

  it("stores a clarification-answer turn immediately on run start", async () => {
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

    deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    harness.unmount();
  });

  it("keeps an interrupted clarification-answer reply retryable after reload", async () => {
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
});
