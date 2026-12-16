// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  askWithMention,
  createTestAdapter,
  DASHBOARD_REF,
  DATASET_REF,
  DATASET_TOKEN,
  LOADED_CONTEXTS,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

function _runOptionsFromTurns(
  messages: readonly unknown[],
): Parameters<ChatModelAdapter["run"]>[0] {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The adapter reads only each turn's role, content, and metadata, so the test
     turns omit the ids, timestamps, and run fields (runConfig, abortSignal,
     context, unstable_getMessage) that a full run request carries. */
  return { messages } as unknown as Parameters<ChatModelAdapter["run"]>[0];
}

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
  return { PendingAcks: { consumeAckForText: vi.fn() } };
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
  "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse",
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

/** The last message today's chat posted. */
function _postedLastMessage(): { role: string; content: string } {
  return apiPostMock.mock.calls[0]![0].body.messages.at(-1);
}

describe("createChatModelAdapter mention trays, counts, and resets", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    isAgentEnabledMock.mockReturnValue(false);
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
      .mockResolvedValue({ assistantText: "offline pipeline reply" });
    loadGadgetsMock.mockReset().mockResolvedValue(LOADED_CONTEXTS);
    createLoaderMock.mockClear();
    applyResponseMock.mockClear();
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    decideConsentMock.mockReset().mockResolvedValue({ approved: true });
    markOfflineBundleDownloaded();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(AnalyticsClient.logEvent).mockClear();
    window.localStorage.clear();
  });

  it("counts an empty tray as zero with the agent on", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("dashboards");

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).toMatchObject({ attachedCount: 0 });
  });

  it("leaves the attached count out with the switch off", async () => {
    await askWithMention("dashboards", [DASHBOARD_REF]);

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).not.toHaveProperty("attachedCount");
  });

  it("leaves the attached count out in the case designer", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("case-manager", [DASHBOARD_REF], {
      sessionKindRef: { current: "case-design" },
    } as Partial<CreateChatModelAdapterOptions>);

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).not.toHaveProperty("attachedCount");
  });

  it("loads no gadgets when nothing is mentioned or attached", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await createTestAdapter("dashboards", {
      contextTrayRef: { current: [] },
    }).run(
      _runOptionsFromTurns([
        {
          role: "user",
          content: [{ type: "text", text: "How many cases?" }],
          metadata: {},
        },
      ]),
    );

    expect(createLoaderMock).not.toHaveBeenCalled();
    expect(loadGadgetsMock).not.toHaveBeenCalled();
  });

  it("counts mentions in the last question, not an earlier one", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await createTestAdapter("dashboards", {
      contextTrayRef: { current: [] },
    }).run(
      _runOptionsFromTurns([
        {
          role: "user",
          content: [{ type: "text", text: `Show ${DATASET_TOKEN}` }],
          metadata: {},
        },
        {
          role: "assistant",
          content: [{ type: "text", text: "Sure." }],
          metadata: {},
        },
        {
          role: "user",
          content: [{ type: "text", text: "And by state?" }],
          metadata: {},
        },
      ]),
    );

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).toMatchObject({ mentionCount: 0 });
  });

  it("leaves the mention count out with the switch off", async () => {
    await askWithMention("dashboards");

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).not.toHaveProperty("mentionCount");
  });

  it("leaves the mention count out in the case designer", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("case-manager", [], {
      sessionKindRef: { current: "case-design" },
    } as Partial<CreateChatModelAdapterOptions>);

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).not.toHaveProperty("mentionCount");
  });

  it("does not load the tray in the case designer", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("case-manager", [DASHBOARD_REF], {
      sessionKindRef: { current: "case-design" },
    } as Partial<CreateChatModelAdapterOptions>);

    expect(loadGadgetsMock).toHaveBeenCalledWith([DATASET_REF]);
  });

  it("labels today's chat result with mention names", async () => {
    await askWithMention("dashboards");

    expect(applyResponseMock).toHaveBeenCalledWith(
      expect.objectContaining({ questionLabel: "Show @US deaths" }),
    );
  });

  it("labels an offline turn's result with mention names", async () => {
    OfflineModeStore.setOn(true);

    await askWithMention("data-explorer");

    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledWith(
      expect.objectContaining({ questionLabel: "Show @US deaths" }),
      expect.anything(),
    );
  });

  it("ignores the tray with the switch off", async () => {
    await createTestAdapter("dashboards", {
      contextTrayRef: { current: [DASHBOARD_REF] },
    }).run(
      _runOptionsFromTurns([
        {
          role: "user",
          content: [{ type: "text", text: "How many cases?" }],
          metadata: {},
        },
      ]),
    );

    expect(loadGadgetsMock).not.toHaveBeenCalled();
    expect(_postedLastMessage().content).toBe("How many cases?");
  });

  it("returns an empty result when the chat was reset while gadgets loaded", async () => {
    const chatGenerationRef = { current: 0 };
    loadGadgetsMock.mockImplementation(async () => {
      chatGenerationRef.current += 1;
      return LOADED_CONTEXTS;
    });

    const result = await askWithMention("dashboards", [], {
      chatGenerationRef,
    } satisfies Partial<CreateChatModelAdapterOptions>);

    expect(result).toEqual({ content: [] });
    expect(apiPostMock).not.toHaveBeenCalled();
  });
});
