// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  createTestAdapter,
  createThreadWithReply,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelRunResult } from "@assistant-ui/react";

const {
  apiPostMock,
  runOfflineDataAgentTurnMock,
  runOfflineChatTurnMock,
  runDataAgentTurnMock,
  isAgentEnabledMock,
  offerOfflineFallbackMock,
  loadGadgetsMock,
  detectBiasMock,
  decideConsentMock,
  applyResponseMock,
  createLoaderMock,
} = vi.hoisted(() => {
  return {
    applyResponseMock: vi.fn(),
    createLoaderMock: vi.fn(),
    loadGadgetsMock: vi.fn(),
    detectBiasMock: vi.fn(),
    decideConsentMock: vi.fn(),
    apiPostMock: vi.fn(),
    runOfflineDataAgentTurnMock: vi.fn(),
    runOfflineChatTurnMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
    isAgentEnabledMock: vi.fn(),
    offerOfflineFallbackMock: vi.fn(),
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
  "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn",
  () => {
    return { runDataAgentTurn: runDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback",
  () => {
    return { offerOfflineChatFallback: offerOfflineFallbackMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader",
  () => {
    return {
      createAgentGadgetContextLoader: (...args: unknown[]) => {
        createLoaderMock(...args);
        return { load: loadGadgetsMock };
      },
    };
  },
);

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
  "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse",
  () => {
    return {
      applyChatModelTurnResponse: async (options: {
        response: { assistantText: string };
      }) => {
        applyResponseMock(options);
        return {
          content: [{ type: "text", text: options.response.assistantText }],
        };
      },
    };
  },
);

describe("createChatModelAdapter stored replies in hosted requests", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    OfflineModeStore.setOn(false);
    apiPostMock
      .mockReset()
      .mockResolvedValue(
        Model.make("ChatResponse", { assistantText: "cloud reply" }),
      );
    runDataAgentTurnMock.mockReset().mockResolvedValue({
      content: [{ type: "text", text: "agent reply" }],
    });
    runOfflineDataAgentTurnMock.mockReset().mockResolvedValue({
      content: [{ type: "text", text: "offline agent reply" }],
    });
    runOfflineChatTurnMock
      .mockReset()
      .mockResolvedValue({ assistantText: "Jane Doe had two visits." });
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    loadGadgetsMock.mockReset().mockResolvedValue(new Map());
    markOfflineBundleDownloaded();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("marks the answer an offline turn produces", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    OfflineModeStore.setOn(true);

    const result = (await createTestAdapter("dashboards").run(
      createThreadWithReply({}),
    )) as ChatModelRunResult;

    expect(OfflineAnswerMessage.isOfflineAnswer(result.metadata)).toBe(true);
  });

  it("does not mark a hosted answer", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    const result = (await createTestAdapter("dashboards").run(
      createThreadWithReply({}),
    )) as ChatModelRunResult;

    expect(OfflineAnswerMessage.isOfflineAnswer(result.metadata)).toBe(false);
  });

  it("hands the agent's recap the fixed line for an offline answer", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await createTestAdapter("dashboards").run(
      createThreadWithReply({ custom: { isOfflineAnswer: true } }),
    );

    const turn = runDataAgentTurnMock.mock.calls[0]![0];
    expect(turn.apiMessages[1].content).toBe(
      OfflineAnswerMessage.hostedContent,
    );
    expect(JSON.stringify(turn.apiMessages)).not.toContain("jane.doe");
  });

  it("posts today's chat the fixed line for an offline answer", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    await createTestAdapter("dashboards").run(
      createThreadWithReply({ custom: { isOfflineAnswer: true } }),
    );

    const body = apiPostMock.mock.calls[0]![0].body;
    expect(body.messages[1].content).toBe(OfflineAnswerMessage.hostedContent);
    expect(JSON.stringify(body)).not.toContain("jane.doe");
  });

  it("lets an offline turn read its own earlier answer", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    OfflineModeStore.setOn(true);

    await createTestAdapter("dashboards", {
      sessionKindRef: { current: "case-design" },
    } as Partial<CreateChatModelAdapterOptions>).run(
      createThreadWithReply({ custom: { isOfflineAnswer: true } }),
    );

    const offline = runOfflineChatTurnMock.mock.calls[0]![0];
    expect(offline.messages[1].content).toBe("jane.doe@example.com called.");
  });

  it("hands the agent's recap the text the model wrote for a reply shown with real values", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await createTestAdapter("dashboards").run(
      createThreadWithReply({ custom: { hostedText: "<value 1> called." } }),
    );

    const turn = runDataAgentTurnMock.mock.calls[0]![0];
    expect(turn.apiMessages[1].content).toBe("<value 1> called.");
    expect(JSON.stringify(turn.apiMessages)).not.toContain("jane.doe");
  });

  it("posts today's chat the text the model wrote for a reply shown with real values", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    await createTestAdapter("dashboards").run(
      createThreadWithReply({ custom: { hostedText: "<value 1> called." } }),
    );

    const body = apiPostMock.mock.calls[0]![0].body;
    expect(body.messages[1].content).toBe("<value 1> called.");
    expect(JSON.stringify(body)).not.toContain("jane.doe");
  });

  it("lets an offline agent turn read the real values a hosted reply showed", async () => {
    isAgentEnabledMock.mockReturnValue(true);
    OfflineModeStore.setOn(true);

    await createTestAdapter("dashboards").run(
      createThreadWithReply({ custom: { hostedText: "<value 1> called." } }),
    );

    const offlineTurn = runOfflineDataAgentTurnMock.mock.calls[0]![0];
    expect(offlineTurn.apiMessages[1].content).toBe(
      "jane.doe@example.com called.",
    );
  });

  it("keeps an unmarked hosted answer as written", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    await createTestAdapter("dashboards").run(createThreadWithReply({}));

    expect(apiPostMock.mock.calls[0]![0].body.messages[1].content).toBe(
      "jane.doe@example.com called.",
    );
  });
});
