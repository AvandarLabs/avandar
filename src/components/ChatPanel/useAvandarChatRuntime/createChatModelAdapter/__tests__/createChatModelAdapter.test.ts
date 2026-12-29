// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  askAfterStoredCaseView,
  askSimple,
  CASE_INDIVIDUAL_ID,
  createTestAdapter,
  markOfflineBundleDownloaded,
  OFFLINE_MODEL_REQUIRED,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

function _runOptionsFromTurns(
  messages: readonly unknown[],
): Parameters<ChatModelAdapter["run"]>[0] {
  return createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
    messages,
  });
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

describe("createChatModelAdapter", () => {
  beforeEach(() => {
    isAgentEnabledMock.mockReturnValue(false);
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    apiPostMock
      .mockReset()
      .mockResolvedValue(
        Model.make("ChatResponse", { assistantText: "cloud reply" }),
      );
    runOfflineDataAgentTurnMock.mockReset().mockResolvedValue({
      content: [{ type: "text", text: "offline agent reply" }],
    });
    runOfflineChatTurnMock
      .mockReset()
      .mockResolvedValue({ assistantText: "offline pipeline reply" });
    markOfflineBundleDownloaded();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("never sends a model with a cloud chat request", async () => {
    const result = await askSimple(createTestAdapter("dashboards"));

    expect(result).toEqual({
      content: [{ type: "text", text: "cloud reply" }],
    });
    expect(apiPostMock.mock.calls[0]![0].body).not.toHaveProperty("model");
  });

  it("sends a case-design turn the case manager context on the Data Explorer", async () => {
    await askSimple(
      createTestAdapter("data-explorer", {
        sessionKindRef: { current: "case-design" },
      } as Partial<CreateChatModelAdapterOptions>),
    );

    expect(apiPostMock.mock.calls[0]![0].body.context.app).toBe("case-manager");
  });

  it("keeps a stored case id out of today's chat request", async () => {
    await askAfterStoredCaseView(createTestAdapter("dashboards"));

    const sent = JSON.stringify(apiPostMock.mock.calls[0]![0].body.messages);
    expect(sent).toContain("/acme/individual-manager/c1/<case>");
    expect(sent).not.toContain(CASE_INDIVIDUAL_ID);
  });

  it("never rewrites typed text that mentions a case route", async () => {
    const typed =
      "Why does route=/acme/individual-manager/c1/" +
      `${CASE_INDIVIDUAL_ID} look empty?`;

    await createTestAdapter("dashboards").run(
      _runOptionsFromTurns([
        {
          role: "user",
          content: [{ type: "text", text: typed }],
          metadata: {},
        },
      ]),
    );

    expect(apiPostMock.mock.calls[0]![0].body.messages[0].content).toBe(typed);
  });

  it("runs the offline data agent in the Data Explorer with offline mode on", async () => {
    OfflineModeStore.setOn(true);

    const result = await askSimple(createTestAdapter("data-explorer"));

    expect(result).toEqual(
      OfflineAnswerMessage.mark({
        content: [{ type: "text", text: "offline agent reply" }],
      }),
    );
    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("runs the offline agent outside the Data Explorer with offline mode on", async () => {
    OfflineModeStore.setOn(true);

    const result = await askSimple(createTestAdapter("dashboards"));

    expect(result).toEqual(
      OfflineAnswerMessage.mark({
        content: [{ type: "text", text: "offline agent reply" }],
      }),
    );
    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(runOfflineChatTurnMock).not.toHaveBeenCalled();
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("keeps the offline pipeline for a case-design session", async () => {
    OfflineModeStore.setOn(true);

    const result = await askSimple(
      createTestAdapter("dashboards", {
        sessionKindRef: { current: "case-design" },
      } as Partial<CreateChatModelAdapterOptions>),
    );

    expect(result).toEqual(
      OfflineAnswerMessage.mark({
        content: [{ type: "text", text: "offline pipeline reply" }],
      }),
    );
    expect(runOfflineChatTurnMock).toHaveBeenCalledTimes(1);
    expect(runOfflineDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it("runs offline when the browser is offline and the bundle is downloaded", async () => {
    setNavigatorOnLine(false);

    await askSimple(createTestAdapter("data-explorer"));

    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("sends nothing and says so when offline mode lacks the offline models", async () => {
    OfflineModeStore.setOn(true);
    window.localStorage.removeItem("avandar.offlineChat.downloadedModels");

    const result = await askSimple(createTestAdapter("data-explorer"));

    expect(result).toEqual(
      OfflineAnswerMessage.mark({
        content: [{ type: "text", text: OFFLINE_MODEL_REQUIRED }],
      }),
    );
    expect(apiPostMock).not.toHaveBeenCalled();
    expect(runOfflineDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it("opts into supportsDashboardMaps on web but omits it on desktop", async () => {
    await askSimple(createTestAdapter("dashboards"));
    expect(apiPostMock.mock.calls[0]?.[0].body.supportsDashboardMaps).toBe(
      true,
    );

    apiPostMock.mockClear();
    document.documentElement.dataset.avaPlatform = "desktop";
    try {
      await askSimple(createTestAdapter("dashboards"));
      expect(
        apiPostMock.mock.calls[0]?.[0].body.supportsDashboardMaps,
      ).toBeUndefined();
    } finally {
      delete document.documentElement.dataset.avaPlatform;
    }
  });
});
