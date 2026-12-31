/**
 * Shared helpers for real `useLocalRuntime`, `useChatRuntimeRefs`, and
 * `useChatSessionLifecycle` consent and settlement integration tests.
 */
import { Model } from "@avandar/models";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import { expect, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { sendThreadMessage } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import {
  HostedConsentLifecycleHarness,
  type LifecycleDispatchMocks,
  type LifecycleTarget,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/HostedConsentLifecycleHarness";
import { buildChatSessionRuntimeKey } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ConsentDecision } from "@/components/privacy/ConsentModal/ConsentModal";
import type { AssistantRuntime } from "@assistant-ui/react";

export type { LifecycleDispatchMocks, LifecycleTarget };

type OpenedModal = {
  onClose: () => void;
  children: { props: { onClose: (decision: ConsentDecision) => void } };
};

/** Prompt triggering bias consent whose suggestion replaces the prompt. */
export const BIASED_PROMPT = "Why are women in rural areas poor?";
/** Suggestion returned by `detectBias` for `BIASED_PROMPT`. */
export const BIASED_SUGGESTION = detectBias(BIASED_PROMPT).hits[0]!.suggestion!;
/** Prompt whose `detectBias` suggestion is clean under `detectBias`. */
export const DESCRIPTOR_PROMPT = "Summarize primitive regions";
/** Clean suggestion returned by `detectBias` for `DESCRIPTOR_PROMPT`. */
export const CLEAN_SUGGESTION =
  detectBias(DESCRIPTOR_PROMPT).hits[0]!.suggestion!;

/** Dashboard tile reference used to test mention-name renames. */
export const TEST_CHART_REF: Gadget.Ref = {
  gadgetType: "dashboard_tile",
  gadgetId: "cccccccc-3333-4333-8333-cccccccccccc",
  subId: "tile-1",
};
/** Raw mention token for `TEST_CHART_REF`. */
export const TEST_CHART_TOKEN = ChatMentionToken.buildToken(TEST_CHART_REF);

/** Mounts the keyed real runtime + lifecycle hooks with rerender switching. */
export function mountHostedConsentLifecycle(
  initial: Readonly<LifecycleTarget>,
): {
  getRuntime: () => AssistantRuntime;
  switchTo: (target: Readonly<LifecycleTarget>) => void;
  unmount: () => void;
  chatPanelDispatch: LifecycleDispatchMocks;
} {
  let runtime: AssistantRuntime | undefined;
  const chatPanelDispatch: LifecycleDispatchMocks = {
    setOpenChat: vi.fn(),
    setContextTray: vi.fn(),
    setPendingClarification: vi.fn(),
    setPendingCaseTypeDraft: vi.fn(),
  };
  const onRuntime = (value: AssistantRuntime): void => {
    runtime = value;
  };
  const renderElement = (target: Readonly<LifecycleTarget>) => {
    return createElement(HostedConsentLifecycleHarness, {
      key: buildChatSessionRuntimeKey({
        workspaceId: target.workspaceId,
        userId: target.userId,
        sessionId: target.sessionId,
      }),
      ...target,
      chatPanelDispatch,
      onRuntime,
    });
  };
  const view = render(renderElement(initial));
  return {
    getRuntime: () => {
      return runtime!;
    },
    switchTo: (target) => {
      act(() => {
        view.rerender(renderElement(target));
      });
    },
    unmount: view.unmount,
    chatPanelDispatch,
  };
}

/** Programs a mock gadget loader with `title`, or rejects when undefined. */
export function setMockChartTitle(
  loadGadgetsMock: ReturnType<typeof vi.fn>,
  title: string | undefined,
): void {
  if (title === undefined) {
    loadGadgetsMock.mockRejectedValue(new Error("unavailable"));
    return;
  }
  const entry: AgentGadgetContext = {
    kind: "dashboard_tile",
    ref: TEST_CHART_REF,
    dashboardName: "Overview",
    tile: { title, chartType: "bar", sql: "SELECT 1" },
  };
  loadGadgetsMock.mockResolvedValue(
    new Map([[ChatMentionToken.buildRefKey(TEST_CHART_REF), entry]]),
  );
}

/** Waits for `openModalMock` and submits `decision` (or closes). */
export async function settleLatestConsentModal(
  options: Readonly<{
    openModalMock: ReturnType<typeof vi.fn>;
    decision?: ConsentDecision;
    expectedCalls?: number;
  }>,
): Promise<void> {
  const { openModalMock, decision, expectedCalls = 1 } = options;
  await vi.waitFor(() => {
    expect(openModalMock).toHaveBeenCalledTimes(expectedCalls);
  });
  const modal: OpenedModal = openModalMock.mock.calls.at(-1)![0];
  act(() => {
    if (decision) {
      modal.children.props.onClose(decision);
    } else {
      modal.onClose();
    }
  });
}

/** Appends a user message and waits until its assistant turn finishes. */
export async function sendMessageAndWaitForReply(
  runtime: AssistantRuntime,
  text: string,
): Promise<void> {
  const previousCount = runtime.thread.getState().messages.length;
  sendThreadMessage(runtime, text);
  await vi.waitFor(() => {
    const state = runtime.thread.getState();
    const last = state.messages.at(-1);
    expect(state.messages.length).toBeGreaterThan(previousCount + 1);
    expect(last?.role).toBe("assistant");
    expect(last?.status?.type).not.toBe("running");
    expect(state.isRunning).toBe(false);
  });
}

/** Flushes queued macrotasks and microtasks inside `act`. */
export async function flushAsyncTasks(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  });
}

/** Default `APIClient.post` handler returning stub chat and title replies. */
export async function mockChatApiPost(request: {
  route: string;
}): Promise<unknown> {
  return request.route === "chat/:workspaceId/messages"
    ? Model.make("ChatResponse", { assistantText: "Legacy reply." })
    : { title: "Title" };
}
