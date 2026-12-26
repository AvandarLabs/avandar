/**
 * Guards hosted consent decision survival and durable pre-authorization
 * exclusion through the real `useLocalRuntime`, `useChatRuntimeRefs`,
 * `useChatSessionLifecycle`, `createChatModelAdapter`, `runDataAgentTurn`,
 * `decideIfDataCanCrossBoundary`, `PendingAcks`, and `ChatThreadStore`.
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
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import {
  BIASED_PROMPT,
  BIASED_SUGGESTION,
  flushAsyncTasks,
  mockChatApiPost,
  mountHostedConsentLifecycle,
  sendMessageAndWaitForReply,
  setMockChartTitle,
  settleLatestConsentModal,
  TEST_CHART_TOKEN,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/hostedConsentLifecycle.fixtures";
import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";

const {
  openModalMock,
  closeModalMock,
  recordConsentMock,
  streamProxyMock,
  apiPostMock,
  loadGadgetsMock,
  tokenState,
} = vi.hoisted(() => {
  return {
    openModalMock: vi.fn(),
    closeModalMock: vi.fn(),
    recordConsentMock: vi.fn(),
    streamProxyMock: vi.fn(),
    apiPostMock: vi.fn(),
    loadGadgetsMock: vi.fn(),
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
  return { modals: { open: openModalMock, close: closeModalMock } };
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
  "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader",
  () => {
    return {
      createAgentGadgetContextLoader: () => {
        return { load: loadGadgetsMock };
      },
    };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs",
  { spy: true },
);

function _expectFollowUpSuggestion(): void {
  const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
  expect(sent).toContain(BIASED_SUGGESTION);
  expect(sent).not.toContain(BIASED_PROMPT);
}

describe("hosted consent lifecycle integration", () => {
  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    tokenState.count = 0;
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
    setMockChartTitle(loadGadgetsMock, "Regions");
  });

  afterEach(() => {
    PendingAcks.clearAll();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it.each(["delayed", "immediate"] as const)(
    "recovers an approved suggestion after a %s session round-trip during delayed page read without storing tokens",
    async (timing) => {
      const delayedPage = Promise.withResolvers<{ app: "other" }>();
      const harness = mountHostedConsentLifecycle({
        workspaceId: "ws-1",
        userId: "u-1",
        sessionId: "s1",
      });
      try {
        vi.mocked(readAgentPageContext).mockReturnValueOnce(
          delayedPage.promise,
        );
        sendThreadMessage(harness.getRuntime(), BIASED_PROMPT);
        await settleLatestConsentModal({
          openModalMock,
          decision: { action: "send", useSuggestion: true },
        });
        await vi.waitFor(() => {
          expect(readAgentPageContext).toHaveBeenCalledTimes(1);
        });
        harness.switchTo({
          workspaceId: "ws-1",
          userId: "u-1",
          sessionId: "s2",
        });
        if (timing === "delayed") {
          await flushAsyncTasks();
        }
        const saved = ChatThreadStore.readRecord({
          workspaceId: "ws-1",
          userId: "u-1",
          sessionId: "s1",
        });
        expect(JSON.stringify(saved)).not.toContain("tok-");

        harness.switchTo({
          workspaceId: "ws-1",
          userId: "u-1",
          sessionId: "s1",
        });
        await flushAsyncTasks();
        expect(
          JSON.stringify(harness.getRuntime().thread.getState().messages),
        ).toContain(BIASED_PROMPT);

        await sendMessageAndWaitForReply(
          harness.getRuntime(),
          "Only California?",
        );
        _expectFollowUpSuggestion();
      } finally {
        delayedPage.resolve({ app: "other" });
        harness.unmount();
      }
    },
  );

  it.each(["stop", "switch"] as const)(
    "preserves an approved suggestion on %s while the consent audit write is pending",
    async (action) => {
      const pendingAudit = Promise.withResolvers<void>();
      recordConsentMock.mockReturnValueOnce(pendingAudit.promise);
      const harness = mountHostedConsentLifecycle({
        workspaceId: "ws-2",
        userId: "u-1",
        sessionId: "s1",
      });
      try {
        sendThreadMessage(harness.getRuntime(), BIASED_PROMPT);
        await settleLatestConsentModal({
          openModalMock,
          decision: { action: "send", useSuggestion: true },
        });
        await vi.waitFor(() => {
          expect(recordConsentMock).toHaveBeenCalledTimes(1);
        });
        if (action === "stop") {
          act(() => {
            harness.getRuntime().thread.cancelRun();
          });
          await waitForThreadIdle(harness.getRuntime());
        } else {
          harness.switchTo({
            workspaceId: "ws-2",
            userId: "u-1",
            sessionId: "s2",
          });
          await flushAsyncTasks();
          harness.switchTo({
            workspaceId: "ws-2",
            userId: "u-1",
            sessionId: "s1",
          });
        }
        expect(streamProxyMock).not.toHaveBeenCalled();

        await sendMessageAndWaitForReply(
          harness.getRuntime(),
          "Only California?",
        );
        _expectFollowUpSuggestion();
      } finally {
        pendingAudit.resolve();
        harness.unmount();
      }
    },
  );

  it.each([
    { cancelVia: "stop" as const, nextTitle: "Regions" },
    { cancelVia: "stop" as const, nextTitle: undefined },
    { cancelVia: "switch" as const, nextTitle: "Regions" },
  ])(
    "durably excludes a gadget prompt cancelled via $cancelVia before modal authorization when renamed to $nextTitle",
    async ({ cancelVia, nextTitle }) => {
      setMockChartTitle(loadGadgetsMock, "Primitive regions");
      const harness = mountHostedConsentLifecycle({
        workspaceId: "ws-3",
        userId: "u-1",
        sessionId: "s1",
      });
      try {
        sendThreadMessage(
          harness.getRuntime(),
          `Summarize ${TEST_CHART_TOKEN}`,
        );
        await vi.waitFor(() => {
          expect(openModalMock).toHaveBeenCalledTimes(1);
        });
        if (cancelVia === "stop") {
          act(() => {
            harness.getRuntime().thread.cancelRun();
          });
          await waitForThreadIdle(harness.getRuntime());
        } else {
          harness.switchTo({
            workspaceId: "ws-3",
            userId: "u-1",
            sessionId: "s2",
          });
          await flushAsyncTasks();
          harness.switchTo({
            workspaceId: "ws-3",
            userId: "u-1",
            sessionId: "s1",
          });
        }
        setMockChartTitle(loadGadgetsMock, nextTitle);
        await sendMessageAndWaitForReply(
          harness.getRuntime(),
          "Only California?",
        );
        const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
        expect(sent).toContain("Only California?");
        expect(sent).not.toContain("Summarize");
        expect(sent).not.toContain("Primitive");
        expect(sent).not.toContain("Regions");
        await vi.waitFor(() => {
          expect(apiPostMock).toHaveBeenCalledWith(
            expect.objectContaining({
              route: "chat/:workspaceId/title/:promptId",
            }),
          );
        });
        const titleExcerpt = apiPostMock.mock.calls.find(([request]) => {
          return request.route === "chat/:workspaceId/title/:promptId";
        })?.[0].body.excerpt;
        expect(titleExcerpt).toContain("Only California?");
        expect(titleExcerpt).not.toContain("Summarize");
      } finally {
        harness.unmount();
      }
    },
  );

  it("recovers an ordinary clean unsent gadget prompt switched away during delayed page read", async () => {
    const delayedPage = Promise.withResolvers<{ app: "other" }>();
    const target = { workspaceId: "ws-4", userId: "u-1", sessionId: "s1" };
    const harness = mountHostedConsentLifecycle(target);
    try {
      vi.mocked(readAgentPageContext).mockReturnValueOnce(delayedPage.promise);
      sendThreadMessage(harness.getRuntime(), `Summarize ${TEST_CHART_TOKEN}`);
      await vi.waitFor(() => {
        expect(readAgentPageContext).toHaveBeenCalledTimes(1);
      });
      harness.switchTo({ ...target, sessionId: "s2" });
      await flushAsyncTasks();
      harness.switchTo(target);
      await sendMessageAndWaitForReply(
        harness.getRuntime(),
        "Only California?",
      );
      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain("Summarize");
      expect(sent).toContain("Only California?");
    } finally {
      delayedPage.resolve({ app: "other" });
      harness.unmount();
    }
  });

  it("applies the pending approved suggestion when a follow-up supersedes the active turn immediately", async () => {
    const delayedPage = Promise.withResolvers<{ app: "other" }>();
    const runtime = mountHostedConsentLifecycle({
      workspaceId: "ws-5",
      userId: "u-1",
      sessionId: "s1",
    });
    try {
      vi.mocked(readAgentPageContext).mockReturnValueOnce(delayedPage.promise);
      sendThreadMessage(runtime.getRuntime(), BIASED_PROMPT);
      await settleLatestConsentModal({
        openModalMock,
        decision: { action: "send", useSuggestion: true },
      });
      await vi.waitFor(() => {
        expect(readAgentPageContext).toHaveBeenCalledTimes(1);
      });
      await sendMessageAndWaitForReply(
        runtime.getRuntime(),
        "Only California?",
      );
      _expectFollowUpSuggestion();
    } finally {
      delayedPage.resolve({ app: "other" });
      runtime.unmount();
    }
  });
});
