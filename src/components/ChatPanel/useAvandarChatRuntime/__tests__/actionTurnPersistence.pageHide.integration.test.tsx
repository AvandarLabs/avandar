import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  ACTION_SESSION_ID as SESSION_ID,
  ACTION_USER_ID as USER_ID,
  ACTION_WORKSPACE_ID as WORKSPACE_ID,
  ActionTurnLifecycleHarness,
  seedSavedClarificationThread,
  type ActionTurnHarnessHandle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHarness";
import { detachActiveChatSession } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { render } from "@/test-utils";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";

const { apiPostMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

function _mountHarness(adapter: ChatModelAdapter): {
  getHandle: () => ActionTurnHarnessHandle;
  unmount: () => void;
} {
  let latest: ActionTurnHarnessHandle | undefined;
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
      <ActionTurnLifecycleHarness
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

describe("in-flight turn pagehide persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    apiPostMock.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("flushes an in-flight turn with pending hosted consent on pagehide and skips writes after detach or owner mismatch", async () => {
    seedSavedClarificationThread();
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

    // Ordinary turns wait for pagehide or completion instead of writing early.
    expect(_readStoredRecord().messages).toHaveLength(2);

    window.dispatchEvent(new Event("pagehide"));

    const flushed = _readStoredRecord();
    expect(flushed.messages).toHaveLength(4);
    expect(flushed.messages[3]?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });
    expect(
      HostedUserMessage.getDecision(flushed.messages[3]?.metadata),
    ).toEqual({
      status: "approved",
      text: "Approved neutral wording",
    });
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

    // Detaching clears ownership so later pagehide events do not write.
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
