/**
 * Verifies that cancelling a turn after it opens a question card preserves
 * `incomplete` cancelled status and keeps the stopped reply visible with retry
 * live and after reload, while completed blank card replies stay hidden.
 */
import { propEq } from "@avandar/utils";
import { act, waitFor } from "@testing-library/react";
import { type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  CLARIFY_USER_ID as USER_ID,
  CLARIFY_WORKSPACE_ID as WORKSPACE_ID,
  ClarificationLifecycleRuntimeHarness as SessionRuntimeInner,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ClarificationLifecycleRuntimeHarness";
import { buildChatSessionRuntimeKey } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { render, screen } from "@/test-utils";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { AssistantRuntime, ChatModelRunResult } from "@assistant-ui/react";

type AgentTurnInput = {
  chatPanelDispatch: CreateChatModelAdapterOptions["chatPanelDispatch"];
};

const { apiPostMock, runDataAgentTurnMock } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return {
    PendingAcks: {
      prepareAckForText: vi.fn().mockResolvedValue(() => {
        return undefined;
      }),
    },
  };
});

vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return {
    DataAgentFeature: {
      isEnabled: () => {
        return true;
      },
    },
  };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn",
  () => {
    return { runDataAgentTurn: runDataAgentTurnMock };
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

function HarnessShell({
  sessionId,
  onRuntime,
}: Readonly<{
  sessionId: string;
  onRuntime: (runtime: AssistantRuntime) => void;
}>): ReactNode {
  const key = buildChatSessionRuntimeKey({
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    sessionId,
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
      <SessionRuntimeInner
        key={key}
        sessionId={sessionId}
        onRuntime={onRuntime}
      />
    </ChatPanelStateManager.Provider>
  );
}

function _mountHarness(sessionId = "s1"): {
  getRuntime: () => AssistantRuntime;
  unmount: () => void;
} {
  let activeRuntime: AssistantRuntime | undefined;
  const onRuntime = (runtime: AssistantRuntime): void => {
    activeRuntime = runtime;
  };
  const view = render(
    <HarnessShell sessionId={sessionId} onRuntime={onRuntime} />,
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

function _expectCancelledStoredCard(): void {
  const stored = ChatThreadStore.readRecord({
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    sessionId: "s1",
  });
  const storedAssistant = stored.messages.findLast(propEq("role", "assistant"));
  expect(storedAssistant?.status).toEqual({
    type: "incomplete",
    reason: "cancelled",
  });
  expect(storedAssistant?.status).not.toHaveProperty("error");
  expect(storedAssistant?.metadata?.custom?.askedOnCard).toBeUndefined();
  expect(stored.pendingClarification?.assistantMessageId).toBe(
    storedAssistant?.id,
  );
  expect(JSON.stringify(stored)).not.toContain("aborted late");
}

async function _runCancelledCardTurn(
  outcome: "resolve" | "reject",
): Promise<void> {
  const cardOpened = Promise.withResolvers<void>();
  const deferred = Promise.withResolvers<ChatModelRunResult>();
  runDataAgentTurnMock.mockImplementationOnce(
    async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
      turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
      cardOpened.resolve();
      return deferred.promise;
    },
  );

  const harness = _mountHarness("s1");
  try {
    _appendUserText({
      runtime: harness.getRuntime(),
      text: "How many cases?",
    });
    await cardOpened.promise;
    await waitFor(() => {
      expect(harness.getRuntime().thread.getState().isRunning).toBe(true);
    });

    act(() => {
      harness.getRuntime().thread.cancelRun();
    });
    if (outcome === "resolve") {
      deferred.resolve({ content: [{ type: "text", text: "" }] });
    } else {
      deferred.reject(new Error("aborted late"));
    }

    await waitFor(() => {
      expect(harness.getRuntime().thread.getState().isRunning).toBe(false);
    });

    _expectCancelledStoredCard();
    expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  } finally {
    harness.unmount();
  }
}

describe("cancelled question-card turn lifecycle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    apiPostMock.mockReset().mockResolvedValue({ title: "Region check" });
    runDataAgentTurnMock.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("keeps a cancelled question-card reply visible with retry when the agent resolves after cancel", async () => {
    await _runCancelledCardTurn("resolve");
    const reloaded = _mountHarness("s1");
    try {
      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    } finally {
      reloaded.unmount();
    }
  });

  it("keeps a cancelled question-card reply visible without error text when the agent rejects after cancel", async () => {
    await _runCancelledCardTurn("reject");
    const reloaded = _mountHarness("s1");
    try {
      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    } finally {
      reloaded.unmount();
    }
  });

  it("hides a completed blank question-card reply live and after reload", async () => {
    runDataAgentTurnMock.mockImplementationOnce(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        return { content: [{ type: "text", text: "" }] };
      },
    );

    const harness = _mountHarness("s1");
    try {
      _appendUserText({
        runtime: harness.getRuntime(),
        text: "How many cases?",
      });
      await waitFor(() => {
        const state = harness.getRuntime().thread.getState();
        expect(state.messages.length).toBeGreaterThanOrEqual(2);
        expect(state.isRunning).toBe(false);
      });

      const stored = ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "s1",
      });
      const storedAssistant = stored.messages.findLast(
        propEq("role", "assistant"),
      );
      expect(storedAssistant?.metadata?.custom?.askedOnCard).toBe(true);
      expect(stored.pendingClarification?.assistantMessageId).toBe(
        storedAssistant?.id,
      );
      expect(screen.queryByText(FAILED_REPLY)).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    } finally {
      harness.unmount();
    }

    const reloaded = _mountHarness("s1");
    try {
      await waitFor(() => {
        expect(
          reloaded.getRuntime().thread.getState().messages.length,
        ).toBeGreaterThanOrEqual(2);
      });
      expect(screen.queryByText(FAILED_REPLY)).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    } finally {
      reloaded.unmount();
    }
  });
});
