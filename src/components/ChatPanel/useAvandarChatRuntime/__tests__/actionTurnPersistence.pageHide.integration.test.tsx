import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  ACTION_SESSION_ID as SESSION_ID,
  ACTION_USER_ID as USER_ID,
  ACTION_WORKSPACE_ID as WORKSPACE_ID,
  ActionTurnLifecycleHarness,
  type ActionTurnHarnessHandle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHarness";
import { seedSavedClarificationThread } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHelpers";
import { detachActiveChatSession } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { render, screen } from "@/test-utils";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";

const { apiPostMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

function _mountHarness(options: {
  adapter: ChatModelAdapter;
  sessionKind?: ChatSessionKind;
}): {
  getHandle: () => ActionTurnHarnessHandle;
  unmount: () => void;
} {
  const { adapter, sessionKind = "data" } = options;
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
        sessionKind={sessionKind}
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

  it("flushes an in-flight turn with pending hosted consent on pagehide", async () => {
    seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      adapter: {
        run: async () => {
          return deferred.promise;
        },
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

    deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    harness.unmount();
  });

  it("skips the pagehide write when the active session owner does not match", async () => {
    seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      adapter: {
        run: async () => {
          return deferred.promise;
        },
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

    deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    harness.unmount();
  });

  it("skips the pagehide write after the active session is detached", async () => {
    seedSavedClarificationThread();
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    const harness = _mountHarness({
      adapter: {
        run: async () => {
          return deferred.promise;
        },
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

    act(() => {
      detachActiveChatSession({ refs, runtime });
    });
    window.localStorage.clear();
    window.dispatchEvent(new Event("pagehide"));
    expect(_readStoredRecord().messages).toEqual([]);

    deferred.resolve({ content: [{ type: "text", text: "Late" }] });
    harness.unmount();
  });

  it("skips pagehide persistence during the initial case-design kickoff run so reload restarts the wizard", async () => {
    const firstKickoff = Promise.withResolvers<ChatModelRunResult>();
    const firstRun = vi.fn<ChatModelAdapter["run"]>(async () => {
      return firstKickoff.promise;
    });
    const firstHarness = _mountHarness({
      adapter: { run: firstRun },
      sessionKind: "case-design",
    });
    const { runtime } = firstHarness.getHandle();

    await waitFor(() => {
      expect(runtime.thread.getState().isRunning).toBe(true);
      expect(firstRun).toHaveBeenCalledTimes(1);
    });
    const firstCallMessages = firstRun.mock.calls[0]?.[0]?.messages ?? [];
    expect(
      firstCallMessages.some((message) => {
        return message.content.some((part) => {
          return (
            part.type === "text" && part.text === CaseDesignKickoff.CONTENT
          );
        });
      }),
    ).toBe(true);

    window.dispatchEvent(new Event("pagehide"));
    const snapshot = Object.entries(window.localStorage);
    firstHarness.unmount();
    window.localStorage.clear();
    snapshot.forEach(([key, value]) => {
      window.localStorage.setItem(key, value);
    });

    expect(_readStoredRecord().messages).toEqual([]);

    const secondRun = vi.fn(async () => {
      return {
        content: [{ type: "text" as const, text: "What cases do you track?" }],
      };
    });
    const reloaded = _mountHarness({
      adapter: { run: secondRun },
      sessionKind: "case-design",
    });

    expect(await screen.findByText("What cases do you track?")).toBeVisible();
    expect(secondRun).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(
        "Avandar could not answer this time. Try again in a moment.",
      ),
    ).toBeNull();
    reloaded.unmount();
  });

  it("still flushes an in-flight user turn on pagehide after a case-design kickoff completes", async () => {
    const userTurnDeferred = Promise.withResolvers<ChatModelRunResult>();
    let runCount = 0;
    const harness = _mountHarness({
      adapter: {
        run: async () => {
          runCount += 1;
          if (runCount === 1) {
            return {
              content: [{ type: "text", text: "What cases do you track?" }],
            };
          }
          return userTurnDeferred.promise;
        },
      },
      sessionKind: "case-design",
    });
    const { runtime } = harness.getHandle();

    expect(await screen.findByText("What cases do you track?")).toBeVisible();
    await waitFor(() => {
      expect(runtime.thread.getState().isRunning).toBe(false);
    });

    act(() => {
      runtime.thread.append({
        role: "user",
        content: [{ type: "text", text: "Track measles" }],
      });
    });

    await waitFor(() => {
      expect(runtime.thread.getState().isRunning).toBe(true);
    });

    window.dispatchEvent(new Event("pagehide"));

    const flushed = _readStoredRecord().messages;
    expect(
      flushed.some((message) => {
        return (
          message.role === "user" &&
          Array.isArray(message.content) &&
          message.content.some((part) => {
            return part.type === "text" && part.text === "Track measles";
          })
        );
      }),
    ).toBe(true);
    expect(flushed.at(-1)?.role).toBe("assistant");
    expect(flushed.at(-1)?.status).toEqual({
      type: "incomplete",
      reason: "cancelled",
    });

    userTurnDeferred.resolve({ content: [{ type: "text", text: "Got it." }] });
    harness.unmount();
  });
});
