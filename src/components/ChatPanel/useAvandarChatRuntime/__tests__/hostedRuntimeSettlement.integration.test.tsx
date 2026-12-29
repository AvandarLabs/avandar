/**
 * Guards clean outgoing-run settlement (`runEnd`), zero unhandled rejections,
 * no ghost messages, and isolated abort controllers when switching sessions or
 * accounts while a chat turn is delayed on the real Assistant UI runtime.
 */
import { act } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  getProxyLastUserText,
  sendThreadMessage,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import {
  BIASED_PROMPT,
  BIASED_SUGGESTION,
  flushAsyncTasks,
  mockChatApiPost,
  mountHostedConsentLifecycle,
  sendMessageAndWaitForReply,
  settleLatestConsentModal,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/hostedConsentLifecycle.fixtures";
import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import type { AssistantRuntime } from "@assistant-ui/react";

type RunEndTracker = { getCount: () => number; unsubscribe: () => void };

const {
  openModalMock,
  recordConsentMock,
  streamProxyMock,
  apiPostMock,
  tokenState,
} = vi.hoisted(() => {
  return {
    openModalMock: vi.fn(),
    recordConsentMock: vi.fn(),
    streamProxyMock: vi.fn(),
    apiPostMock: vi.fn(),
    tokenState: { count: 0 },
  };
});

vi.mock("@earendil-works/pi-agent-core", async (importOriginal) => {
  return { ...(await importOriginal<object>()), streamProxy: streamProxyMock };
});
vi.mock("$/db/supabase/AvaSupabase", async () => {
  const { createMockAvaSupabase } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/__tests__/avaSupabase.fixtures");
  return { AvaSupabase: createMockAvaSupabase() };
});
vi.mock("@mantine/modals", () => {
  return { modals: { open: openModalMock, close: vi.fn() } };
});
vi.mock("@/components/privacy/ConsentModal/ConsentModal", () => {
  return { ConsentModal: vi.fn() };
});
vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordConsentMock },
    };
  },
);
vi.mock("@/components/privacy/privacy-helpers/SessionSecret", () => {
  return {
    SessionSecret: {
      hashTextPayload: vi.fn(async (text: string) => {
        return `hash:${text}`;
      }),
      issueAckToken: vi.fn(
        async (options: { workspaceId: string; userId: string }) => {
          tokenState.count += 1;
          return `tok-${tokenState.count}:${options.workspaceId}:${options.userId}`;
        },
      ),
    },
  };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAllDatasetsWithColumns: vi.fn().mockResolvedValue([]) },
  };
});
vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});
vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: vi.fn().mockReturnValue(true) } };
});
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs",
  { spy: true },
);

function _trackRunEnds(runtime: AssistantRuntime): RunEndTracker {
  let count = 0;
  const unsubscribe = runtime.thread.unstable_on("runEnd", () => {
    count += 1;
  });
  return {
    getCount: () => {
      return count;
    },
    unsubscribe,
  };
}

async function _expectRunSettled(
  options: Readonly<{ runtime: AssistantRuntime; runEnds: RunEndTracker }>,
): Promise<void> {
  await vi.waitFor(() => {
    expect(options.runEnds.getCount()).toBe(1);
    expect(options.runtime.thread.getState().isRunning).toBe(false);
  });
}

async function _startDelayedReadTurn(
  options: Readonly<{ runtime: AssistantRuntime; prompt: string }>,
): Promise<{ resolveRead: () => void; runEnds: RunEndTracker }> {
  const delayed = Promise.withResolvers<{ app: "other" }>();
  const runEnds = _trackRunEnds(options.runtime);
  const previousCalls = vi.mocked(readAgentPageContext).mock.calls.length;
  vi.mocked(readAgentPageContext).mockReturnValueOnce(delayed.promise);
  sendThreadMessage(options.runtime, options.prompt);
  await vi.waitFor(() => {
    expect(readAgentPageContext).toHaveBeenCalledTimes(previousCalls + 1);
  });
  return {
    resolveRead: () => {
      delayed.resolve({ app: "other" });
    },
    runEnds,
  };
}

async function _sendAndStopDelayedTurn(
  options: Readonly<{ runtime: AssistantRuntime; prompt: string }>,
): Promise<void> {
  const started = await _startDelayedReadTurn(options);
  try {
    act(() => {
      options.runtime.thread.cancelRun();
    });
    await _expectRunSettled({
      runtime: options.runtime,
      runEnds: started.runEnds,
    });
  } finally {
    started.resolveRead();
    started.runEnds.unsubscribe();
  }
}

function _expectApprovedFollowUp(): void {
  const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
  expect(sent).toContain(BIASED_SUGGESTION);
  expect(sent).not.toContain(BIASED_PROMPT);
}

describe("hosted runtime settlement and switch isolation", () => {
  const onUnhandled = vi.fn();

  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    tokenState.count = 0;
    onUnhandled.mockReset();
    process.on("unhandledRejection", onUnhandled);
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
    openModalMock.mockReturnValue("consent-modal");
    recordConsentMock.mockResolvedValue(undefined);
    apiPostMock.mockImplementation(mockChatApiPost);
    streamProxyMock.mockImplementation((model, context, options) => {
      return scriptedStream([textMessage("Agent reply.")])(
        model,
        context,
        options,
      );
    });
  });

  afterEach(() => {
    process.off("unhandledRejection", onUnhandled);
    PendingAcks.clearAll();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("emits runEnd on switch while the page read is held and lets session B stop a delayed turn", async () => {
    const harness = mountHostedConsentLifecycle({
      workspaceId: "ws-settle",
      userId: "u-1",
      sessionId: "s1",
    });
    const outgoingRuntime = harness.getRuntime();
    const outgoing = await _startDelayedReadTurn({
      runtime: outgoingRuntime,
      prompt: "Summarize sales",
    });
    try {
      harness.switchTo({
        workspaceId: "ws-settle",
        userId: "u-1",
        sessionId: "s2",
      });
      const nextRuntime = harness.getRuntime();
      expect(nextRuntime === outgoingRuntime).toBe(false);
      expect(
        JSON.stringify(nextRuntime.thread.getState().messages),
      ).not.toContain("Summarize sales");
      // Start and stop on session B before awaiting session A's settlement so
      // a late abort-controller clear would break Stop if cores were shared.
      await _sendAndStopDelayedTurn({
        runtime: nextRuntime,
        prompt: "Inspect session two",
      });
      await _expectRunSettled({
        runtime: outgoingRuntime,
        runEnds: outgoing.runEnds,
      });
      outgoing.resolveRead();
      await flushAsyncTasks();
      expect(onUnhandled).not.toHaveBeenCalled();
      expect(streamProxyMock).not.toHaveBeenCalled();
    } finally {
      outgoing.resolveRead();
      outgoing.runEnds.unsubscribe();
      harness.unmount();
    }
  });

  it("emits runEnd on switch while the consent audit write is held and keeps the approved suggestion", async () => {
    const pendingAudit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(pendingAudit.promise);
    const owner = {
      workspaceId: "ws-audit-settle",
      userId: "u-1",
      sessionId: "s1",
    };
    const harness = mountHostedConsentLifecycle(owner);
    const outgoingRuntime = harness.getRuntime();
    const outgoingRunEnds = _trackRunEnds(outgoingRuntime);
    try {
      sendThreadMessage(outgoingRuntime, BIASED_PROMPT);
      await settleLatestConsentModal({
        openModalMock,
        decision: { action: "send", useSuggestion: true },
      });
      await vi.waitFor(() => {
        expect(recordConsentMock).toHaveBeenCalledTimes(1);
      });
      harness.switchTo({ ...owner, sessionId: "s2" });
      await _expectRunSettled({
        runtime: outgoingRuntime,
        runEnds: outgoingRunEnds,
      });
      harness.switchTo(owner);
      await sendMessageAndWaitForReply(
        harness.getRuntime(),
        "Only California?",
      );
      _expectApprovedFollowUp();
      expect(onUnhandled).not.toHaveBeenCalled();
    } finally {
      pendingAudit.resolve();
      outgoingRunEnds.unsubscribe();
      harness.unmount();
    }
  });

  it("handles rapid A -> B -> A without clobbering consent or the returned session abort controller", async () => {
    const delayedPage = Promise.withResolvers<{ app: "other" }>();
    const harness = mountHostedConsentLifecycle({
      workspaceId: "ws-aba",
      userId: "u-1",
      sessionId: "s1",
    });
    const firstRuntime = harness.getRuntime();
    const firstRunEnds = _trackRunEnds(firstRuntime);
    try {
      vi.mocked(readAgentPageContext).mockReturnValueOnce(delayedPage.promise);
      sendThreadMessage(firstRuntime, BIASED_PROMPT);
      await settleLatestConsentModal({
        openModalMock,
        decision: { action: "send", useSuggestion: true },
      });
      await vi.waitFor(() => {
        expect(readAgentPageContext).toHaveBeenCalledTimes(1);
      });
      harness.switchTo({
        workspaceId: "ws-aba",
        userId: "u-1",
        sessionId: "s2",
      });
      harness.switchTo({
        workspaceId: "ws-aba",
        userId: "u-1",
        sessionId: "s1",
      });
      const returnedRuntime = harness.getRuntime();
      expect(returnedRuntime === firstRuntime).toBe(false);
      await _sendAndStopDelayedTurn({
        runtime: returnedRuntime,
        prompt: "Hold and stop",
      });
      await _expectRunSettled({ runtime: firstRuntime, runEnds: firstRunEnds });
      await sendMessageAndWaitForReply(returnedRuntime, "Only California?");
      _expectApprovedFollowUp();
      expect(onUnhandled).not.toHaveBeenCalled();
    } finally {
      delayedPage.resolve({ app: "other" });
      firstRunEnds.unsubscribe();
      harness.unmount();
    }
  });

  it("settles outgoing runs and clears prior account state on account switch and logout", async () => {
    const harness = mountHostedConsentLifecycle({
      workspaceId: "ws-a",
      userId: "u-a",
      sessionId: "s1",
    });
    const runtimeA = harness.getRuntime();
    const turnA = await _startDelayedReadTurn({
      runtime: runtimeA,
      prompt: "Account A secret",
    });
    let turnB: { resolveRead: () => void; runEnds: RunEndTracker } | undefined;
    try {
      harness.switchTo({ workspaceId: "ws-b", userId: "u-b", sessionId: "s1" });
      const runtimeB = harness.getRuntime();
      expect(runtimeB === runtimeA).toBe(false);
      expect(JSON.stringify(runtimeB.thread.getState().messages)).not.toContain(
        "Account A secret",
      );
      await _expectRunSettled({ runtime: runtimeA, runEnds: turnA.runEnds });
      expect(
        ChatThreadStore.readRecord({
          workspaceId: "ws-b",
          userId: "u-b",
          sessionId: "s1",
        }).messages,
      ).toEqual([]);
      turnB = await _startDelayedReadTurn({
        runtime: runtimeB,
        prompt: "Account B secret",
      });
      const dispatch = harness.chatPanelDispatch;
      dispatch.setContextTray.mockClear();
      dispatch.setPendingClarification.mockClear();
      dispatch.setPendingCaseTypeDraft.mockClear();
      harness.switchTo({
        workspaceId: "ws-b",
        userId: undefined,
        sessionId: undefined,
      });
      await _expectRunSettled({ runtime: runtimeB, runEnds: turnB.runEnds });
      expect(harness.getRuntime().thread.getState().messages).toEqual([]);
      expect(dispatch.setContextTray).toHaveBeenCalledWith([]);
      expect(dispatch.setPendingClarification).toHaveBeenCalledWith(undefined);
      expect(dispatch.setPendingCaseTypeDraft).toHaveBeenCalledWith(undefined);
      expect(onUnhandled).not.toHaveBeenCalled();
    } finally {
      turnA.resolveRead();
      turnB?.resolveRead();
      turnA.runEnds.unsubscribe();
      turnB?.runEnds.unsubscribe();
      harness.unmount();
    }
  });
});
