/**
 * Verifies that skipped blank question-card replies stay hidden live and after
 * reload while failed follow-ups still show a single failure notice.
 */
import { Model } from "@avandar/models";
import { act, waitFor } from "@testing-library/react";
import { type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import {
  CLARIFY_USER_ID as USER_ID,
  CLARIFY_WORKSPACE_ID as WORKSPACE_ID,
  ClarificationLifecycleRuntimeHarness as SessionRuntimeInner,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ClarificationLifecycleRuntimeHarness";
import { buildChatSessionRuntimeKey } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { render, screen } from "@/test-utils";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type { AssistantRuntime } from "@assistant-ui/react";

const { apiPostMock, recordClarificationShownMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
    recordClarificationShownMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return { PendingAcks: { prepareAckForText: vi.fn() } };
});

vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return {
    DataAgentFeature: {
      isEnabled: () => {
        return false;
      },
    },
  };
});

vi.mock(
  "@/components/ChatPanel/recordClarificationShown/recordClarificationShown",
  () => {
    return {
      recordClarificationShown: recordClarificationShownMock,
    };
  },
);

const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";

const CLARIFICATION: ChatClarifyRequest = {
  question: "Which region?",
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
};

function HarnessShell(
  props: Readonly<{
    sessionId: string;
    onRuntime: (runtime: AssistantRuntime) => void;
  }>,
): ReactNode {
  const key = buildChatSessionRuntimeKey({
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    sessionId: props.sessionId,
  });
  return (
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
      <SessionRuntimeInner key={key} {...props} />
    </ChatPanelStateManager.Provider>
  );
}

function _mountHarness(sessionId = "s1"): {
  getRuntime: () => AssistantRuntime;
  unmount: () => void;
} {
  let activeRuntime: AssistantRuntime | undefined;
  const view = render(
    <HarnessShell
      sessionId={sessionId}
      onRuntime={(runtime) => {
        activeRuntime = runtime;
      }}
    />,
  );
  return {
    getRuntime: () => {
      if (!activeRuntime) {
        throw new Error("Expected runtime to be mounted");
      }
      return activeRuntime;
    },
    unmount: view.unmount,
  };
}

function _appendUserText(options: {
  runtime: AssistantRuntime;
  text: string;
}): void {
  act(() => {
    options.runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: options.text }],
    });
  });
}

function _appendAnswerToCard(runtime: AssistantRuntime): void {
  act(() => {
    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "[Clarification answer: North]" }],
      metadata: ChatActionRecord.toMetadata({
        version: 1,
        kind: "clarification-answer",
        question: CLARIFICATION.question,
        answer: { kind: "picked", text: "North" },
      }),
    });
  });
}

async function _waitForIdleMessages(
  runtime: AssistantRuntime,
  minCount = 2,
): Promise<void> {
  await waitFor(() => {
    const state = runtime.thread.getState();
    expect(state.messages.length).toBeGreaterThanOrEqual(minCount);
    expect(state.isRunning).toBe(false);
  });
}

function _mockChatTurnSequence(
  turns: readonly (() => Promise<unknown>)[],
): void {
  let chatPostCount = 0;
  apiPostMock.mockImplementation(async (request: { route: string }) => {
    if (request.route !== "chat/:workspaceId/messages") {
      return { title: "Region check" };
    }
    const handler = turns[chatPostCount];
    chatPostCount += 1;
    if (!handler) {
      throw new Error(`Unexpected chat post #${chatPostCount}`);
    }
    return handler();
  });
}

function _cardReply(): Promise<unknown> {
  return Promise.resolve(
    Model.make("ChatResponse", {
      assistantText: "",
      clarification: CLARIFICATION,
    }),
  );
}

function _textReply(assistantText: string): () => Promise<unknown> {
  return () => {
    return Promise.resolve(Model.make("ChatResponse", { assistantText }));
  };
}

async function _mountWithOpenCard(): Promise<ReturnType<typeof _mountHarness>> {
  const harness = _mountHarness("s1");
  _appendUserText({ runtime: harness.getRuntime(), text: "Show cases" });
  await _waitForIdleMessages(harness.getRuntime());
  return harness;
}

async function _appendFailedFollowUp(runtime: AssistantRuntime): Promise<void> {
  await act(async () => {
    runtime.thread.append({
      role: "user",
      content: [{ type: "text", text: "Show total visits" }],
      startRun: false,
    });
    const parentId = runtime.thread.getState().messages.at(-1)?.id ?? null;
    await expect(
      Promise.resolve(runtime.thread.startRun({ parentId })),
    ).rejects.toThrow("follow-up failed");
  });
}

function _expectFailureAndRetries(retryCount: number): void {
  expect(screen.getAllByText(FAILED_REPLY)).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
    retryCount,
  );
}

describe("skipped blank question-card reply lifecycle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    apiPostMock.mockReset();
    recordClarificationShownMock.mockReset().mockImplementation(async () => {
      await Promise.resolve();
      return "audit-1";
    });
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("keeps a skipped blank question-card reply hidden live and after reload", async () => {
    _mockChatTurnSequence([_cardReply, _textReply("42 visits.")]);

    const harness = await _mountWithOpenCard();
    _appendUserText({
      runtime: harness.getRuntime(),
      text: "Show total visits",
    });

    expect(await screen.findByText("42 visits.")).toBeVisible();
    await _waitForIdleMessages(harness.getRuntime());

    const stored = ChatThreadStore.readRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "s1",
    });
    const storedAssistants = stored.messages.filter((message) => {
      return message.role === "assistant";
    });
    expect(storedAssistants).toHaveLength(2);
    expect(storedAssistants[0]?.metadata?.custom?.askedOnCard).toBe(true);
    expect(stored.pendingClarification).toBeUndefined();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
      1,
    );

    harness.unmount();

    const reloaded = _mountHarness("s1");
    expect(await screen.findByText("42 visits.")).toBeVisible();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
      1,
    );
    reloaded.unmount();
  });

  it("keeps a skipped blank question-card reply hidden while showing one failure notice for a failed follow-up", async () => {
    _mockChatTurnSequence([
      _cardReply,
      () => {
        return Promise.reject(new Error("follow-up failed"));
      },
    ]);

    const harness = await _mountWithOpenCard();
    await _appendFailedFollowUp(harness.getRuntime());

    await waitFor(() => {
      const state = harness.getRuntime().thread.getState();
      const assistants = state.messages.filter((message) => {
        return message.role === "assistant";
      });
      expect(assistants).toHaveLength(2);
      expect(state.isRunning).toBe(false);
    });

    const stored = ChatThreadStore.readRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "s1",
    });
    const storedAssistants = stored.messages.filter((message) => {
      return message.role === "assistant";
    });
    expect(storedAssistants[0]?.metadata?.custom?.askedOnCard).toBe(true);
    expect(storedAssistants[1]?.metadata?.custom?.askedOnCard).toBeUndefined();
    _expectFailureAndRetries(1);

    harness.unmount();

    const reloaded = _mountHarness("s1");
    expect(await screen.findAllByText(FAILED_REPLY)).toHaveLength(1);
    _expectFailureAndRetries(1);
    reloaded.unmount();
  });

  it("keeps a failed follow-up visible after an intervening view change and answering the older card", async () => {
    _mockChatTurnSequence([
      _cardReply,
      () => {
        return Promise.reject(new Error("follow-up failed"));
      },
      _textReply("North has 12 cases."),
    ]);

    const harness = await _mountWithOpenCard();
    await _appendFailedFollowUp(harness.getRuntime());

    act(() => {
      harness.getRuntime().thread.append({
        role: "user",
        content: [
          {
            type: "text",
            text: "[View changed: app=other; route=/acme; dataset=none; dashboard=none]",
          },
        ],
        metadata: ChatViewEvent.metadata,
        startRun: false,
      });
    });
    _appendAnswerToCard(harness.getRuntime());

    expect(await screen.findByText("North has 12 cases.")).toBeVisible();
    await _waitForIdleMessages(harness.getRuntime());
    _expectFailureAndRetries(2);

    harness.unmount();

    const reloaded = _mountHarness("s1");
    expect(await screen.findByText("North has 12 cases.")).toBeVisible();
    _expectFailureAndRetries(2);
    reloaded.unmount();
  });

  it("keeps a pagehide-interrupted follow-up visible after reload and answering the older card", async () => {
    _mockChatTurnSequence([
      _cardReply,
      () => {
        return new Promise(() => {});
      },
      _textReply("North has 12 cases."),
    ]);

    const harness = await _mountWithOpenCard();
    _appendUserText({
      runtime: harness.getRuntime(),
      text: "Show total visits",
    });
    await waitFor(() => {
      expect(harness.getRuntime().thread.getState().isRunning).toBe(true);
    });

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    const snapshot = Object.entries(window.localStorage);
    harness.unmount();
    window.localStorage.clear();
    snapshot.forEach(([key, value]) => {
      window.localStorage.setItem(key, value);
    });

    const reloaded = _mountHarness("s1");
    expect(await screen.findAllByText(FAILED_REPLY)).toHaveLength(1);
    _appendAnswerToCard(reloaded.getRuntime());

    expect(await screen.findByText("North has 12 cases.")).toBeVisible();
    await _waitForIdleMessages(reloaded.getRuntime());
    _expectFailureAndRetries(2);
    reloaded.unmount();
  });
});
