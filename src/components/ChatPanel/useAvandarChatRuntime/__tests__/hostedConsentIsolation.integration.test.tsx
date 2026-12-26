/**
 * Guards hosted consent isolation across user/workspace switches, unmount,
 * reload reruns, audit rejection, and cross-owner/concurrent chat ack claims.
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
  makeTestChatAdapter,
  makeUserRunOptions,
  sendThreadMessage,
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import {
  BIASED_PROMPT,
  BIASED_SUGGESTION,
  CLEAN_SUGGESTION,
  DESCRIPTOR_PROMPT,
  flushAsyncTasks,
  mockChatApiPost,
  mountHostedConsentLifecycle,
  sendMessageAndWaitForReply,
  settleLatestConsentModal,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/hostedConsentLifecycle.fixtures";
import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";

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

async function _startDelayedApprovedTurn(workspaceId: string) {
  const delayedPage = Promise.withResolvers<{ app: "other" }>();
  const harness = mountHostedConsentLifecycle({
    workspaceId,
    userId: "u-a",
    sessionId: "s1",
  });
  vi.mocked(readAgentPageContext).mockReturnValueOnce(delayedPage.promise);
  sendThreadMessage(harness.getRuntime(), BIASED_PROMPT);
  await settleLatestConsentModal({
    openModalMock,
    decision: { action: "send", useSuggestion: true },
  });
  await vi.waitFor(() => {
    expect(readAgentPageContext).toHaveBeenCalledTimes(1);
  });
  return { delayedPage, harness };
}

describe("hosted consent isolation and chat ack ownership", () => {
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
  });

  afterEach(() => {
    PendingAcks.clearAll();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("isolates prior identity threads across same-id, diff-id, and logout switches", async () => {
    const ownerA = { workspaceId: "ws-a", userId: "u-a", sessionId: "s1" };
    const { delayedPage, harness } = await _startDelayedApprovedTurn("ws-a");
    try {
      harness.switchTo({ workspaceId: "ws-b", userId: "u-b", sessionId: "s1" });
      await flushAsyncTasks();
      const storedB = ChatThreadStore.readRecord({
        workspaceId: "ws-b",
        userId: "u-b",
        sessionId: "s1",
      });
      expect(storedB.messages).toEqual([]);
      expect(
        JSON.stringify(harness.getRuntime().thread.getState().messages),
      ).not.toContain(BIASED_PROMPT);

      harness.switchTo({ workspaceId: "ws-b", userId: "u-b", sessionId: "s2" });
      harness.switchTo({
        workspaceId: "ws-b",
        userId: undefined,
        sessionId: undefined,
      });
      expect(harness.getRuntime().thread.getState().messages).toEqual([]);
      expect(apiPostMock).not.toHaveBeenCalled();

      harness.switchTo(ownerA);
      await sendMessageAndWaitForReply(
        harness.getRuntime(),
        "Only California?",
      );
      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain(BIASED_SUGGESTION);
      expect(sent).not.toContain(BIASED_PROMPT);
    } finally {
      delayedPage.resolve({ app: "other" });
      harness.unmount();
    }
  });

  it("persists an approved suggestion under workspace A when unmounting mid-run", async () => {
    const { delayedPage, harness } =
      await _startDelayedApprovedTurn("ws-unmount");
    try {
      act(() => {
        harness.unmount();
      });
      const saved = ChatThreadStore.readRecord({
        workspaceId: "ws-unmount",
        userId: "u-a",
        sessionId: "s1",
      });
      expect(saved.messages.at(-1)?.metadata?.custom).toEqual({
        hostedUserMessage: { status: "approved", text: BIASED_SUGGESTION },
      });
      expect(JSON.stringify(saved)).not.toContain("tok-");
    } finally {
      delayedPage.resolve({ app: "other" });
    }
  });

  it("does not reuse an aborted approval when a reloaded rerun is declined", async () => {
    const { delayedPage, harness } =
      await _startDelayedApprovedTurn("ws-reload");
    try {
      act(() => {
        harness.getRuntime().thread.cancelRun();
      });
      await waitForThreadIdle(harness.getRuntime());
      const assistantId = harness
        .getRuntime()
        .thread.getState()
        .messages.at(-1)!.id;
      act(() => {
        harness.getRuntime().thread.getMessageById(assistantId).reload();
      });
      await settleLatestConsentModal({ openModalMock, expectedCalls: 2 });
      await waitForThreadIdle(harness.getRuntime());

      await sendMessageAndWaitForReply(
        harness.getRuntime(),
        "Only California?",
      );
      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain("Only California?");
      expect(sent).not.toContain(BIASED_SUGGESTION);
      expect(sent).not.toContain(BIASED_PROMPT);
    } finally {
      delayedPage.resolve({ app: "other" });
      harness.unmount();
    }
  });

  it("reverts pending approval to excluded when the consent audit rejects without aborting", async () => {
    recordConsentMock.mockRejectedValueOnce(new Error("audit unavailable"));
    const harness = mountHostedConsentLifecycle({
      workspaceId: "ws-audit-err",
      userId: "u-a",
      sessionId: "s1",
    });
    const onUnhandled = vi.fn();
    process.on("unhandledRejection", onUnhandled);
    try {
      const before = harness.getRuntime().thread.getState().messages.length;
      sendThreadMessage(harness.getRuntime(), DESCRIPTOR_PROMPT);
      await settleLatestConsentModal({
        openModalMock,
        decision: { action: "send", useSuggestion: true },
      });
      await vi.waitFor(() => {
        const state = harness.getRuntime().thread.getState();
        expect(state.messages.length).toBeGreaterThan(before + 1);
        expect(state.messages.at(-1)?.status?.type).toBe("incomplete");
      });
      await sendMessageAndWaitForReply(
        harness.getRuntime(),
        "Only California?",
      );
      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain("Only California?");
      expect(sent).not.toContain(CLEAN_SUGGESTION);
      expect(sent).not.toContain(DESCRIPTOR_PROMPT);
    } finally {
      process.off("unhandledRejection", onUnhandled);
      harness.unmount();
    }
  });

  it.each([
    { workspaceId: "ws-b", userId: "u-a", label: "different workspace" },
    { workspaceId: "ws-a", userId: "u-b", label: "different user" },
  ])(
    "does not attach owner A's unused agent-path suggestion ack to a legacy post for a $label",
    async ({ workspaceId, userId }) => {
      expect(detectBias(CLEAN_SUGGESTION).hits).toEqual([]);
      const harness = mountHostedConsentLifecycle({
        workspaceId: "ws-a",
        userId: "u-a",
        sessionId: "s1",
      });
      try {
        sendThreadMessage(harness.getRuntime(), DESCRIPTOR_PROMPT);
        await settleLatestConsentModal({
          openModalMock,
          decision: { action: "send", useSuggestion: true },
        });
        await vi.waitFor(() => {
          expect(streamProxyMock).toHaveBeenCalledTimes(1);
        });
        await waitForThreadIdle(harness.getRuntime());

        vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
        harness.switchTo({ workspaceId, userId, sessionId: "s2" });
        await sendMessageAndWaitForReply(
          harness.getRuntime(),
          CLEAN_SUGGESTION,
        );
        const postCall = apiPostMock.mock.calls.find(([request]) => {
          return request.route === "chat/:workspaceId/messages";
        });
        expect(postCall?.[0].body.consentAcks).toBeUndefined();
        expect(
          await PendingAcks.consumeAckForText({
            workspaceId: "ws-a",
            userId: "u-a",
            text: CLEAN_SUGGESTION,
          }),
        ).toBe("tok-1:ws-a:u-a");
      } finally {
        harness.unmount();
      }
    },
  );

  it("keeps concurrent same-user same-text legacy chat turns on their own ack tokens", async () => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
    const firstAudit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(firstAudit.promise);
    const make = (sessionId: string) => {
      return makeTestChatAdapter({
        workspaceId: "ws-c",
        userId: "u-1",
        sessionId,
      });
    };
    const first = make("s1");
    const second = make("s2");
    const firstRun = Promise.resolve(
      first.adapter.run(makeUserRunOptions({ text: DESCRIPTOR_PROMPT })),
    );
    await settleLatestConsentModal({
      openModalMock,
      decision: { action: "send" },
      expectedCalls: 1,
    });
    await vi.waitFor(() => {
      expect(recordConsentMock).toHaveBeenCalledTimes(1);
    });
    const secondRun = Promise.resolve(
      second.adapter.run(makeUserRunOptions({ text: DESCRIPTOR_PROMPT })),
    );
    await settleLatestConsentModal({
      openModalMock,
      decision: { action: "send" },
      expectedCalls: 2,
    });
    await secondRun;
    firstAudit.resolve();
    await firstRun;

    const chatPosts = apiPostMock.mock.calls.filter(([request]) => {
      return request.route === "chat/:workspaceId/messages";
    });
    expect(
      chatPosts.map(([request]) => {
        return request.body.consentAcks;
      }),
    ).toEqual([
      [
        {
          ackToken: "tok-2:ws-c:u-1",
          scope: { kind: "message_index", index: 0 },
        },
      ],
      [
        {
          ackToken: "tok-1:ws-c:u-1",
          scope: { kind: "message_index", index: 0 },
        },
      ],
    ]);
  });
});
