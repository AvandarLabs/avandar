// @vitest-environment happy-dom
/**
 * Verifies that `createChatModelAdapter` marks completed blank question-card
 * replies across all five chat paths while leaving unmarked, non-blank,
 * aborted, failed, and cleared-card turns unmarked and keeping `askedOnCard`
 * out of hosted requests and analytics.
 */
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  createTestAdapter,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";

type AgentTurnInput = {
  chatPanelDispatch: CreateChatModelAdapterOptions["chatPanelDispatch"];
};

const {
  analyticsLogEventMock,
  apiPostMock,
  decideConsentMock,
  detectBiasMock,
  isAgentEnabledMock,
  offerOfflineFallbackMock,
  recordClarificationShownMock,
  runDataAgentTurnMock,
  runOfflineChatTurnMock,
  runOfflineDataAgentTurnMock,
} = vi.hoisted(() => {
  return {
    analyticsLogEventMock: vi.fn(),
    apiPostMock: vi.fn(),
    decideConsentMock: vi.fn(),
    detectBiasMock: vi.fn(),
    isAgentEnabledMock: vi.fn(),
    offerOfflineFallbackMock: vi.fn(),
    recordClarificationShownMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
    runOfflineChatTurnMock: vi.fn(),
    runOfflineDataAgentTurnMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: analyticsLogEventMock } };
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

vi.mock("@/components/privacy/privacy-helpers/detectBias/detectBias", () => {
  return { detectBias: detectBiasMock };
});

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: decideConsentMock };
  },
);

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: isAgentEnabledMock } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn",
  () => {
    return { runDataAgentTurn: runDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn",
  () => {
    return { runOfflineDataAgentTurn: runOfflineDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn",
  () => {
    return { runOfflineChatTurn: runOfflineChatTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback",
  () => {
    return { offerOfflineChatFallback: offerOfflineFallbackMock };
  },
);

vi.mock(
  "@/components/ChatPanel/recordClarificationShown/recordClarificationShown",
  () => {
    return { recordClarificationShown: recordClarificationShownMock };
  },
);

const CLARIFICATION: ChatClarifyRequest = {
  question: "Which region?",
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
};

const BLANK_REPLY: ChatModelRunResult = {
  content: [{ type: "text", text: "" }],
};

async function _runTurn(
  options: Readonly<{
    sessionKind?: ChatSessionKind;
    signal?: AbortSignal;
    messages?: Parameters<ChatModelAdapter["run"]>[0]["messages"];
    overrides?: Partial<CreateChatModelAdapterOptions>;
  }> = {},
): Promise<ChatModelRunResult> {
  const sessionKind = options.sessionKind ?? "data";
  const adapter = createTestAdapter("dashboards", {
    sessionKindRef: { current: sessionKind },
    ...options.overrides,
  });
  return (await adapter.run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      abortSignal: options.signal,
      unstable_assistantMessageId: "reply-1",
      messages: options.messages ?? [
        {
          role: "user",
          content: [{ type: "text", text: "How many cases?" }],
          metadata: {},
        },
      ],
    }),
  )) as ChatModelRunResult;
}

describe("createChatModelAdapter question-card reply marking", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    OfflineModeStore.setOn(false);
    analyticsLogEventMock.mockReset();
    isAgentEnabledMock.mockReset().mockReturnValue(true);
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    decideConsentMock.mockReset();
    offerOfflineFallbackMock.mockReset().mockResolvedValue(true);
    recordClarificationShownMock.mockReset().mockResolvedValue("audit-1");
    apiPostMock.mockReset().mockResolvedValue(
      Model.make("ChatResponse", {
        assistantText: "",
        clarification: CLARIFICATION,
      }),
    );
    runDataAgentTurnMock.mockReset().mockResolvedValue(BLANK_REPLY);
    runOfflineDataAgentTurnMock.mockReset().mockResolvedValue(BLANK_REPLY);
    runOfflineChatTurnMock.mockReset().mockResolvedValue({
      assistantText: "",
      clarification: CLARIFICATION,
    });
    markOfflineBundleDownloaded();
  });

  afterEach(() => {
    OfflineModeStore.setOn(false);
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it.each([
    {
      label: "data agent online",
      isAgentEnabled: true,
      isOffline: false,
      sessionKind: "data" as const,
      expectOfflineAnswer: false,
    },
    {
      label: "data agent offline",
      isAgentEnabled: true,
      isOffline: true,
      sessionKind: "data" as const,
      expectOfflineAnswer: true,
    },
    {
      label: "chat edge function",
      isAgentEnabled: false,
      isOffline: false,
      sessionKind: "data" as const,
      expectOfflineAnswer: false,
    },
    {
      label: "case type wizard online",
      isAgentEnabled: false,
      isOffline: false,
      sessionKind: "case-design" as const,
      expectOfflineAnswer: false,
    },
    {
      label: "case type wizard offline",
      isAgentEnabled: false,
      isOffline: true,
      sessionKind: "case-design" as const,
      expectOfflineAnswer: true,
    },
  ])(
    "marks a completed blank question-card reply on $label",
    async ({ isAgentEnabled, isOffline, sessionKind, expectOfflineAnswer }) => {
      isAgentEnabledMock.mockReturnValue(isAgentEnabled);
      OfflineModeStore.setOn(isOffline);
      const setPendingClarification = vi.fn();
      runDataAgentTurnMock.mockImplementation(
        async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
          turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
          return BLANK_REPLY;
        },
      );
      runOfflineDataAgentTurnMock.mockImplementation(
        async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
          turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
          return BLANK_REPLY;
        },
      );

      const result = await _runTurn({
        sessionKind,
        overrides: createPartialDoubleForTest<CreateChatModelAdapterOptions>({
          chatPanelDispatch: { setPendingClarification },
        }),
      });

      expect(setPendingClarification).toHaveBeenCalledWith(
        expect.objectContaining({
          question: CLARIFICATION.question,
          assistantMessageId: "reply-1",
        }),
      );
      expect(result.metadata?.custom?.askedOnCard).toBe(true);
      if (expectOfflineAnswer) {
        expect(result.metadata?.custom?.isOfflineAnswer).toBe(true);
      } else {
        expect(result.metadata?.custom?.isOfflineAnswer).toBeUndefined();
      }
    },
  );

  it("does not mark a blank reply when no question card was opened", async () => {
    const result = await _runTurn();

    expect(result.metadata?.custom?.askedOnCard).toBeUndefined();
  });

  it("does not mark a question-card reply that also includes prose text", async () => {
    runDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        return { content: [{ type: "text", text: "I need one detail." }] };
      },
    );

    const result = await _runTurn();

    expect(result.metadata?.custom?.askedOnCard).toBeUndefined();
  });

  it("does not mark a question-card reply that also includes a query result data part", async () => {
    const queryResult = AgentQueryResult.create({
      sql: "SELECT 1 AS count",
      title: "Case count",
    });
    runDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        return {
          content: [
            { type: "text", text: "" },
            AgentQueryResult.toDataPart(queryResult),
          ],
        };
      },
    );

    const result = await _runTurn();

    expect(result.metadata?.custom?.askedOnCard).toBeUndefined();
  });

  it("does not mark a turn stopped via abortSignal after opening a question card", async () => {
    const controller = new AbortController();
    runDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        controller.abort();
        return BLANK_REPLY;
      },
    );

    const result = await _runTurn({ signal: controller.signal });

    expect(result).toEqual({ content: [] });
    expect(result.metadata?.custom?.askedOnCard).toBeUndefined();
  });

  it("rejects without marking askedOnCard when a turn throws after opening a question card", async () => {
    OfflineModeStore.setOn(true);
    runOfflineDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        throw new Error("offline agent crashed");
      },
    );

    await expect(_runTurn()).rejects.toThrow("offline agent crashed");
  });

  it("does not mark askedOnCard when a turn clears its question card during offline fallback", async () => {
    runDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        throw new TypeError("Failed to fetch");
      },
    );
    runOfflineDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(undefined);
        return BLANK_REPLY;
      },
    );

    const result = await _runTurn();

    expect(result.metadata?.custom?.isOfflineAnswer).toBe(true);
    expect(result.metadata?.custom?.askedOnCard).toBeUndefined();
  });

  it("merges askedOnCard and isOfflineAnswer when offline fallback opens a blank question card", async () => {
    runDataAgentTurnMock.mockRejectedValue(new TypeError("Failed to fetch"));
    runOfflineDataAgentTurnMock.mockImplementation(
      async (turn: AgentTurnInput): Promise<ChatModelRunResult> => {
        turn.chatPanelDispatch.setPendingClarification(undefined);
        turn.chatPanelDispatch.setPendingClarification(CLARIFICATION);
        return BLANK_REPLY;
      },
    );

    const result = await _runTurn();

    expect(result.metadata?.custom?.isOfflineAnswer).toBe(true);
    expect(result.metadata?.custom?.askedOnCard).toBe(true);
  });

  it("keeps askedOnCard out of hosted chat POST requests and analytics", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    apiPostMock.mockResolvedValue(
      Model.make("ChatResponse", { assistantText: "42 visits." }),
    );

    await _runTurn({
      messages: createPartialDoubleForTest<
        Parameters<ChatModelAdapter["run"]>[0]["messages"]
      >([
        {
          role: "user",
          content: [{ type: "text", text: "Show cases" }],
          metadata: {},
        },
        {
          role: "assistant",
          content: [{ type: "text", text: "" }],
          metadata: { custom: { askedOnCard: true } },
        },
        {
          role: "user",
          content: [{ type: "text", text: "Show total visits" }],
          metadata: {},
        },
      ]),
    });

    expect(apiPostMock).toHaveBeenCalledOnce();
    expect(JSON.stringify(apiPostMock.mock.calls)).not.toContain("askedOnCard");
    expect(JSON.stringify(analyticsLogEventMock.mock.calls)).not.toContain(
      "askedOnCard",
    );
  });
});
