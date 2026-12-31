/**
 * Covers remaining consent-boundary edge cases: duplicate approved messages
 * assigning the single-use ack to the newest index, suggestion dispatch and
 * retry on the hosted agent path, cancellation after approval recovering the
 * suggestion, restoring mention tokens inside an agent-path rewrite, and which
 * stopped or overtaken questions the next prompt brings along.
 */
import { Model } from "@avandar/models";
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
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import {
  getProxyLastUserText,
  makeTestChatAdapter,
  mountLocalRuntime,
  sendThreadMessage,
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import { delayNextPageRead } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/delayedPageRead.fixtures";
import { sendMessageAndWaitForReply } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/hostedConsentLifecycle.fixtures";
import { restoreMentionTokensFromLocalText } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/hostedTurnConsentHelpers";
import { readAgentPageContextWithLocalDashboard } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ConsentDecision } from "@/components/privacy/ConsentModal/ConsentModal";

type OpenedModal = {
  onClose: () => void;
  children: { props: { onClose: (decision: ConsentDecision) => void } };
};

const { openModalMock, streamProxyMock, apiPostMock } = vi.hoisted(() => {
  return {
    openModalMock: vi.fn<(modal: OpenedModal) => string>(),
    streamProxyMock: vi.fn(),
    apiPostMock: vi.fn(),
  };
});

vi.mock("@earendil-works/pi-agent-core", async (importOriginal) => {
  return { ...(await importOriginal<object>()), streamProxy: streamProxyMock };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: async () => {
              return { data: { session: null } };
            },
          },
        };
      },
      getEdgeFunctionsURL: () => {
        return "https://example.test";
      },
    },
  };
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
      ConsentAuditEntryClient: {
        recordConsentDecision: vi.fn().mockResolvedValue(undefined),
      },
    };
  },
);
vi.mock("@/components/privacy/privacy-helpers/SessionSecret", () => {
  return {
    SessionSecret: {
      hashTextPayload: vi.fn(async (text: string) => {
        return `hash:${text}`;
      }),
      issueAckToken: vi.fn(async (options: { payloadHash: string }) => {
        return `token:${options.payloadHash}`;
      }),
    },
  };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getAllDatasetsWithColumns: vi.fn().mockResolvedValue([]),
    },
  };
});
vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});
vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: vi.fn().mockReturnValue(true) } };
});
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs",
  { spy: true },
);

const BIASED = "Why are women in rural areas poor?";
const SUGGESTION = detectBias(BIASED).hits[0]!.suggestion!;
let counter = 0;

function _decide(decision?: ConsentDecision): void {
  const modal = openModalMock.mock.calls.at(-1)![0];
  act(() => {
    if (decision) {
      modal.children.props.onClose(decision);
    } else {
      modal.onClose();
    }
  });
}

describe("agent consent edge cases", () => {
  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
    openModalMock.mockReturnValue("consent-modal");
    apiPostMock.mockResolvedValue(
      Model.make("ChatResponse", { assistantText: "Legacy reply." }),
    );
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

  it("assigns the fresh ack token to the newest occurrence when the same text was approved twice", async () => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
    counter += 1;
    const { adapter } = makeTestChatAdapter({
      workspaceId: `ws-edge-${counter}`,
      userId: "user-1",
      sessionId: `s-${counter}`,
    });
    const { runtime, unmount } = await mountLocalRuntime(adapter);
    try {
      sendThreadMessage(runtime, BIASED);
      await vi.waitFor(() => {
        expect(openModalMock).toHaveBeenCalledTimes(1);
      });
      _decide({ action: "send" });
      await waitForThreadIdle(runtime);

      sendThreadMessage(runtime, BIASED);
      await vi.waitFor(() => {
        expect(openModalMock).toHaveBeenCalledTimes(2);
      });
      _decide({ action: "send" });
      await waitForThreadIdle(runtime);

      expect(apiPostMock.mock.calls[1]![0].body.consentAcks).toEqual([
        {
          ackToken: `token:hash:${BIASED}`,
          scope: { kind: "message_index", index: 2 },
        },
      ]);
    } finally {
      unmount();
    }
  });

  it("recovers an approved suggestion cancelled during delayed page read and allows retrying a denied turn anew", async () => {
    const delayedPage = Promise.withResolvers<{
      pageContext: { app: "other" };
    }>();
    counter += 1;
    const { adapter } = makeTestChatAdapter({
      workspaceId: `ws-edge-${counter}`,
      userId: "user-1",
      sessionId: `s-${counter}`,
    });
    const { runtime, unmount } = await mountLocalRuntime(adapter);
    try {
      sendThreadMessage(runtime, BIASED);
      await vi.waitFor(() => {
        expect(openModalMock).toHaveBeenCalledTimes(1);
      });
      _decide();
      await waitForThreadIdle(runtime);
      expect(streamProxyMock).not.toHaveBeenCalled();

      vi.mocked(readAgentPageContextWithLocalDashboard).mockReturnValueOnce(
        delayedPage.promise,
      );
      const deniedAssistantId = runtime.thread.getState().messages.at(-1)!.id;
      act(() => {
        runtime.thread.getMessageById(deniedAssistantId).reload();
      });
      await vi.waitFor(() => {
        expect(openModalMock).toHaveBeenCalledTimes(2);
      });
      _decide({ action: "send", useSuggestion: true });
      await vi.waitFor(() => {
        expect(readAgentPageContextWithLocalDashboard).toHaveBeenCalledTimes(1);
      });
      act(() => {
        runtime.thread.cancelRun();
      });
      await waitForThreadIdle(runtime);
      expect(streamProxyMock).not.toHaveBeenCalled();

      sendThreadMessage(runtime, "Only California?");
      await waitForThreadIdle(runtime);

      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain(SUGGESTION);
      expect(sent).not.toContain(BIASED);
    } finally {
      delayedPage.resolve({ pageContext: { app: "other" } });
      unmount();
    }
  });

  it("brings along a clean question overtaken before the model had it", async () => {
    counter += 1;
    const { adapter } = makeTestChatAdapter({
      workspaceId: `ws-edge-${counter}`,
      userId: "user-1",
      sessionId: `s-${counter}`,
    });
    const { runtime, unmount } = await mountLocalRuntime(adapter);
    const delayedPage = delayNextPageRead();
    try {
      sendThreadMessage(runtime, "Count clinic visits");
      await delayedPage.waitUntilStarted();
      await sendMessageAndWaitForReply(runtime, "Only California?");
      const sent = getProxyLastUserText(streamProxyMock.mock.calls[0]![1]);
      expect(sent).toContain("Count clinic visits");
      expect(sent).toContain("Only California?");
    } finally {
      delayedPage.finish();
      unmount();
    }
  });

  it.each(["stopped", "overtaken"] as const)(
    "leaves a question %s while the model was answering out of the next prompt",
    async (end) => {
      counter += 1;
      const { adapter } = makeTestChatAdapter({
        workspaceId: `ws-edge-${counter}`,
        userId: "user-1",
        sessionId: `s-${counter}`,
      });
      const { runtime, unmount } = await mountLocalRuntime(adapter);
      try {
        // A conversation's first ask is guarded apart, so keep one first.
        await sendMessageAndWaitForReply(runtime, "How many clinics?");
        streamProxyMock.mockImplementationOnce((model, context, options) => {
          if (end === "stopped") {
            runtime.thread.cancelRun();
          } else {
            void runtime.thread.append("Only California?");
          }
          return scriptedStream([textMessage("Late reply.")])(
            model,
            context,
            options,
          );
        });
        sendThreadMessage(runtime, "Count clinic visits");
        await vi.waitFor(() => {
          expect(streamProxyMock.mock.calls.length).toBeGreaterThan(1);
        });
        if (end === "stopped") {
          await waitForThreadIdle(runtime);
          await sendMessageAndWaitForReply(runtime, "Only California?");
        }
        await vi.waitFor(() => {
          expect(streamProxyMock).toHaveBeenCalledTimes(3);
        });
        await waitForThreadIdle(runtime);

        const payload = JSON.stringify(
          streamProxyMock.mock.calls[2]![1].messages,
        );
        expect(payload).toContain("How many clinics?");
        expect(payload).toContain("Only California?");
        expect(payload).not.toContain("Count clinic visits");
        expect(payload).not.toContain("Late reply.");
      } finally {
        unmount();
      }
    },
  );

  it("restores raw mention tokens when a suggestion echoes a local gadget mention name", () => {
    const ref: Gadget.Ref = {
      gadgetType: "dashboard_tile",
      gadgetId: "ffffffff-6666-4666-8666-ffffffffffff",
      subId: "block-1",
    };
    const token = ChatMentionToken.buildToken(ref);
    const restored = restoreMentionTokensFromLocalText({
      text: 'Ask about @"Visits by Jane Doe" neutrally',
      originalTokenText: `Why are women in ${token} poor?`,
      gadgetContext: {
        attachedRefs: [],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(ref),
            {
              kind: "dashboard_tile",
              ref,
              dashboardName: "Clinic",
              tile: {
                title: "Visits by Jane Doe",
                chartType: "bar",
                sql: "SELECT 1",
              },
            },
          ],
        ]),
      },
    });
    expect(restored).toBe(`Ask about ${token} neutrally`);
    expect(restored).not.toContain("Jane Doe");
  });
});
