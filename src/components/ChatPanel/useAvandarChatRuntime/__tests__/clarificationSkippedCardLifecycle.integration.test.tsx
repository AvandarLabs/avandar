/**
 * Verifies that skipped blank question-card replies stay hidden live and after
 * reload while failed follow-ups still show a single failure notice.
 */
import { Model } from "@avandar/models";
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
    let chatPostCount = 0;
    apiPostMock.mockImplementation(async (request: { route: string }) => {
      if (request.route !== "chat/:workspaceId/messages") {
        return { title: "Total visits" };
      }
      chatPostCount += 1;
      if (chatPostCount === 1) {
        return Model.make("ChatResponse", {
          assistantText: "",
          clarification: CLARIFICATION,
        });
      }
      return Model.make("ChatResponse", { assistantText: "42 visits." });
    });

    const harness = _mountHarness("s1");
    _appendUserText({ runtime: harness.getRuntime(), text: "Show cases" });

    await waitFor(() => {
      const state = harness.getRuntime().thread.getState();
      expect(state.messages.length).toBeGreaterThanOrEqual(2);
      expect(state.isRunning).toBe(false);
    });

    _appendUserText({
      runtime: harness.getRuntime(),
      text: "Show total visits",
    });

    expect(await screen.findByText("42 visits.")).toBeVisible();
    await waitFor(() => {
      expect(harness.getRuntime().thread.getState().isRunning).toBe(false);
    });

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
    let chatPostCount = 0;
    apiPostMock.mockImplementation(async (request: { route: string }) => {
      if (request.route !== "chat/:workspaceId/messages") {
        return { title: "Region check" };
      }
      chatPostCount += 1;
      if (chatPostCount === 1) {
        return Model.make("ChatResponse", {
          assistantText: "",
          clarification: CLARIFICATION,
        });
      }
      throw new Error("follow-up failed");
    });

    const harness = _mountHarness("s1");
    _appendUserText({ runtime: harness.getRuntime(), text: "Show cases" });

    await waitFor(() => {
      const state = harness.getRuntime().thread.getState();
      expect(state.messages.length).toBeGreaterThanOrEqual(2);
      expect(state.isRunning).toBe(false);
    });

    await act(async () => {
      harness.getRuntime().thread.append({
        role: "user",
        content: [{ type: "text", text: "Show total visits" }],
        startRun: false,
      });
      const parentId =
        harness.getRuntime().thread.getState().messages.at(-1)?.id ?? null;
      await expect(
        Promise.resolve(harness.getRuntime().thread.startRun({ parentId })),
      ).rejects.toThrow("follow-up failed");
    });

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
    expect(screen.getAllByText(FAILED_REPLY)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
      1,
    );

    harness.unmount();

    const reloaded = _mountHarness("s1");
    expect(await screen.findAllByText(FAILED_REPLY)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
      1,
    );
    reloaded.unmount();
  });
});
