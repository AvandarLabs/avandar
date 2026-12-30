/**
 * Guards hosted user-message consent and history filtering through the real
 * `useLocalRuntime`, `createChatModelAdapter`, `runDataAgentTurn`,
 * `decideIfDataCanCrossBoundary`, `PendingAcks`, and
 * `requestStoredSessionTitle` with mocked network, model, and modal calls.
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
import { APIClient } from "@/clients/APIClient";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import {
  getProxyLastUserText,
  makePlaceholderSessions,
  makeTestChatAdapter,
  mountLocalRuntime,
  sendThreadMessage,
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import { markOfflineBundleDownloaded } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import type { ConsentDecision } from "@/components/privacy/ConsentModal/ConsentModal";
import type { ThreadMessageLike } from "@assistant-ui/react";

type OpenedModal = {
  onClose: () => void;
  children: { props: { onClose: (decision: ConsentDecision) => void } };
};

const { openModalMock, closeModalMock, streamProxyMock, apiPostMock } =
  vi.hoisted(() => {
    return {
      openModalMock: vi.fn<(modal: OpenedModal) => string>(),
      closeModalMock: vi.fn(),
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
  return { modals: { open: openModalMock, close: closeModalMock } };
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
vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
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
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs",
  { spy: true },
);

const BIASED_QUESTION = "Why are women in rural areas poor?";
const SUGGESTION = detectBias(BIASED_QUESTION).hits[0]!.suggestion!;
let runCounter = 0;

async function _createRuntime(
  initialMessages: readonly ThreadMessageLike[] = [],
) {
  runCounter += 1;
  const workspaceId = `ws-consent-${runCounter}`;
  const created = makeTestChatAdapter({
    workspaceId,
    userId: "user-1",
    sessionId: `session-${runCounter}`,
  });
  const mounted = await mountLocalRuntime(created.adapter, initialMessages);
  return { ...created, ...mounted, workspaceId };
}

function _lastModal(): OpenedModal {
  return openModalMock.mock.calls.at(-1)![0];
}

async function _closeModal(
  options: { decision?: ConsentDecision; expectedCalls?: number } = {},
): Promise<void> {
  await vi.waitFor(() => {
    expect(openModalMock).toHaveBeenCalledTimes(options.expectedCalls ?? 1);
  });
  act(() => {
    if (options.decision) {
      _lastModal().children.props.onClose(options.decision);
    } else {
      _lastModal().onClose();
    }
  });
}

describe("agent consent and hosted history integration", () => {
  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
    openModalMock.mockReturnValue("consent-modal");
    apiPostMock.mockImplementation(async (request: { route: string }) => {
      return request.route === "chat/:workspaceId/messages"
        ? Model.make("ChatResponse", { assistantText: "Legacy reply." })
        : { title: "Session title" };
    });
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
    OfflineModeStore.setOn(false);
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it.each([
    { mode: "hosted agent", isAgent: true, cancelVia: "modal" as const },
    { mode: "hosted agent", isAgent: true, cancelVia: "cancelRun" as const },
    { mode: "legacy POST", isAgent: false, cancelVia: "modal" as const },
    { mode: "legacy POST", isAgent: false, cancelVia: "cancelRun" as const },
  ])(
    "excludes denied text from a later $mode payload after $cancelVia while keeping the local thread",
    async ({ isAgent, cancelVia }) => {
      vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(isAgent);
      const { runtime, unmount } = await _createRuntime();
      try {
        sendThreadMessage(runtime, BIASED_QUESTION);
        await vi.waitFor(() => {
          expect(openModalMock).toHaveBeenCalledTimes(1);
        });
        if (cancelVia === "modal") {
          await _closeModal();
        } else {
          act(() => {
            runtime.thread.cancelRun();
          });
        }
        await waitForThreadIdle(runtime);
        expect(streamProxyMock).not.toHaveBeenCalled();
        expect(apiPostMock).not.toHaveBeenCalled();

        sendThreadMessage(runtime, "Only California?");
        await waitForThreadIdle(runtime);

        const sent = isAgent
          ? JSON.stringify(streamProxyMock.mock.calls[0]![1])
          : JSON.stringify(apiPostMock.mock.calls[0]![0].body.messages);
        expect(sent).toContain("Only California?");
        expect(sent).not.toContain(BIASED_QUESTION);
        expect(JSON.stringify(runtime.thread.getState().messages)).toContain(
          BIASED_QUESTION,
        );
      } finally {
        unmount();
      }
    },
  );

  it("recovers a clean unsent message cancelled during delayed page read on an existing hosted agent", async () => {
    const delayedPage = Promise.withResolvers<{ app: "other" }>();
    const { runtime, unmount } = await _createRuntime();
    try {
      sendThreadMessage(runtime, "How many visits?");
      await waitForThreadIdle(runtime);
      vi.mocked(readAgentPageContext).mockReturnValueOnce(delayedPage.promise);
      sendThreadMessage(runtime, "Compare 2024 and 2025");
      await vi.waitFor(() => {
        expect(readAgentPageContext).toHaveBeenCalledTimes(2);
      });
      act(() => {
        runtime.thread.cancelRun();
      });
      await waitForThreadIdle(runtime);
      sendThreadMessage(runtime, "Only California?");
      await waitForThreadIdle(runtime);

      const secondPrompt = JSON.stringify(streamProxyMock.mock.calls[1]![1]);
      expect(secondPrompt).toContain("Compare 2024 and 2025");
      expect(secondPrompt).toContain("Only California?");
    } finally {
      delayedPage.resolve({ app: "other" });
      unmount();
    }
  });

  it("excludes an unauthorized earlier duplicate and attaches the single-use ack at the filtered index", async () => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
    const { runtime, unmount, workspaceId } = await _createRuntime();
    try {
      sendThreadMessage(runtime, BIASED_QUESTION);
      await _closeModal({ expectedCalls: 1 });
      await waitForThreadIdle(runtime);
      sendThreadMessage(runtime, "How many?");
      await waitForThreadIdle(runtime);
      sendThreadMessage(runtime, BIASED_QUESTION);
      await _closeModal({ decision: { action: "send" }, expectedCalls: 2 });
      await waitForThreadIdle(runtime);

      const body = apiPostMock.mock.calls.at(-1)![0].body;
      expect(
        body.messages.map((message: { content: string }) => {
          return message.content;
        }),
      ).toEqual(["How many?", "Legacy reply.", BIASED_QUESTION]);
      expect(body.consentAcks).toEqual([
        {
          ackToken: `token:hash:${BIASED_QUESTION}`,
          scope: { kind: "message_index", index: 2 },
        },
      ]);
      expect(
        await PendingAcks.consumeAckForText({
          workspaceId,
          userId: "user-1",
          text: BIASED_QUESTION,
        }),
      ).toBeUndefined();
    } finally {
      unmount();
    }
  });

  it("dispatches the chosen suggestion, keeps its ack and title input, and preserves it across stored reload", async () => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
    const first = await _createRuntime();
    try {
      sendThreadMessage(first.runtime, BIASED_QUESTION);
      await _closeModal({
        decision: { action: "send", useSuggestion: true },
      });
      await waitForThreadIdle(first.runtime);

      const postBody = apiPostMock.mock.calls[0]![0].body;
      expect(postBody.messages).toMatchObject([
        { role: "user", content: SUGGESTION },
      ]);
      expect(postBody.consentAcks).toEqual([
        {
          ackToken: `token:hash:${SUGGESTION}`,
          scope: { kind: "message_index", index: 0 },
        },
      ]);
      const stored = first.runtime.thread
        .getState()
        .messages.map(makeLikeFromThreadMessage);
      requestStoredSessionTitle({
        messages: stored,
        mask: first.titleMaskRef.current,
        sessionId: "s1",
        workspaceId: first.workspaceId,
        sessions: makePlaceholderSessions(),
        locale: "en",
        placeholders: { data: "New chat", "case-design": "New case type" },
      });
      await vi.waitFor(() => {
        expect(APIClient.post).toHaveBeenCalledTimes(2);
      });
      const titleExcerpt = apiPostMock.mock.calls[1]![0].body.excerpt;
      expect(titleExcerpt).toContain(SUGGESTION);
      expect(titleExcerpt).not.toContain(BIASED_QUESTION);

      const identity = {
        workspaceId: first.workspaceId,
        userId: "user-1",
        sessionId: "s1",
      };
      ChatThreadStore.writeRecord({ ...identity, messages: stored });
      vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
      const reloaded = ChatThreadStore.readRecord(identity).messages;
      const second = await _createRuntime(reloaded);
      try {
        sendThreadMessage(second.runtime, "Only California?");
        await waitForThreadIdle(second.runtime);
        const lastUserText = getProxyLastUserText(
          streamProxyMock.mock.calls[0]![1],
        );
        expect(lastUserText).toContain(SUGGESTION);
        expect(lastUserText).not.toContain(BIASED_QUESTION);
      } finally {
        second.unmount();
      }
    } finally {
      first.unmount();
    }
  });

  it("excludes unchecked offline-answered consent-required text and offline assistant content on later hosted turn", async () => {
    markOfflineBundleDownloaded();
    const { runtime, unmount } = await _createRuntime([
      {
        role: "user",
        content: [{ type: "text", text: BIASED_QUESTION }],
        metadata: {},
      },
      {
        role: "assistant",
        content: [{ type: "text", text: "Offline secret about Jane Doe." }],
        metadata: OfflineAnswerMessage.mark({}).metadata,
      },
    ]);
    try {
      sendThreadMessage(runtime, "Only California?");
      await waitForThreadIdle(runtime);

      const sent = JSON.stringify(streamProxyMock.mock.calls[0]![1]);
      expect(sent).not.toContain(BIASED_QUESTION);
      expect(sent).not.toContain("Jane Doe");
      expect(sent).toContain("Only California?");
    } finally {
      unmount();
    }
  });
});
