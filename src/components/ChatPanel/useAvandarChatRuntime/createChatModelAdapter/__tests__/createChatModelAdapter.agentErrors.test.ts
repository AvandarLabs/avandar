// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  AGENT_ACCESS_DENIED,
  AGENT_UNAVAILABLE,
  askSimple,
  createTestAdapter,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";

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

describe("createChatModelAdapter agent fallbacks, resets, and analytics", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    isAgentEnabledMock.mockReturnValue(true);
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    apiPostMock
      .mockReset()
      .mockResolvedValue(
        Model.make("ChatResponse", { assistantText: "cloud reply" }),
      );
    runOfflineDataAgentTurnMock.mockReset().mockResolvedValue({
      content: [{ type: "text", text: "offline agent reply" }],
    });
    offerOfflineFallbackMock.mockReset().mockResolvedValue(true);
    markOfflineBundleDownloaded();
    runDataAgentTurnMock.mockReset().mockResolvedValue({
      content: [{ type: "text", text: "agent reply" }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("offers the offline fallback when the agent cannot be reached", async () => {
    runDataAgentTurnMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await askSimple(createTestAdapter("data-explorer"));

    expect(offerOfflineFallbackMock).toHaveBeenCalledTimes(1);
    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual(
      OfflineAnswerMessage.mark({
        content: [{ type: "text", text: "offline agent reply" }],
      }),
    );
  });

  it("says it could not answer when the offline offer is declined", async () => {
    runDataAgentTurnMock.mockRejectedValue(new TypeError("Failed to fetch"));
    offerOfflineFallbackMock.mockResolvedValue(false);

    const result = await askSimple(createTestAdapter("data-explorer"));

    expect(result).toEqual({
      content: [{ type: "text", text: AGENT_UNAVAILABLE }],
    });
    expect(runOfflineDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it.each([
    { mode: "agent", isAgentEnabled: true },
    { mode: "hosted chat", isAgentEnabled: false },
  ])(
    "starts no offline answer when a $mode turn stops as fallback is accepted",
    async ({ isAgentEnabled }) => {
      isAgentEnabledMock.mockReturnValue(isAgentEnabled);
      runDataAgentTurnMock.mockRejectedValue(new TypeError("Failed to fetch"));
      apiPostMock.mockRejectedValue(new TypeError("Failed to fetch"));
      const controller = new AbortController();
      const acceptance = Promise.withResolvers<boolean>();
      offerOfflineFallbackMock.mockReturnValueOnce(acceptance.promise);
      const adapter = createTestAdapter("data-explorer");
      const run = Promise.resolve(
        adapter.run(
          createPartialDoubleForTest<Parameters<typeof adapter.run>[0]>({
            abortSignal: controller.signal,
            messages: [
              {
                role: "user",
                content: [{ type: "text", text: "How many cases?" }],
                metadata: {},
              },
            ],
          }),
        ),
      );
      try {
        await vi.waitFor(() => {
          expect(offerOfflineFallbackMock).toHaveBeenCalledWith(
            expect.objectContaining({ signal: controller.signal }),
          );
        });
        acceptance.resolve(true);
        controller.abort();
        await expect(run).resolves.toEqual({
          content: [],
          status: { type: "incomplete", reason: "cancelled" },
        });
        expect(runOfflineDataAgentTurnMock).not.toHaveBeenCalled();
      } finally {
        controller.abort();
        acceptance.resolve(true);
        await run;
      }
    },
  );

  it("says it could not answer after a network failure with no offline models", async () => {
    window.localStorage.clear();
    runDataAgentTurnMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await askSimple(createTestAdapter("data-explorer"));

    expect(offerOfflineFallbackMock).not.toHaveBeenCalled();
    expect(result).toEqual({
      content: [{ type: "text", text: AGENT_UNAVAILABLE }],
    });
  });

  it("says it could not answer after a failure that is not a network failure", async () => {
    runDataAgentTurnMock.mockRejectedValue(new Error("model refused"));

    const result = await askSimple(createTestAdapter("dashboards"));

    expect(offerOfflineFallbackMock).not.toHaveBeenCalled();
    expect(result).toEqual({
      content: [{ type: "text", text: AGENT_UNAVAILABLE }],
    });
  });

  it.each([
    "Proxy error: This action requires at least the 'viewer' role on 'data_explorer' in this workspace",
    "Proxy error: 403 Forbidden",
  ])(
    "says Data Explorer access is needed when the proxy refuses: %s",
    async (message) => {
      runDataAgentTurnMock.mockRejectedValue(new Error(message));

      const result = await askSimple(createTestAdapter("dashboards"));

      expect(result).toEqual({
        content: [{ type: "text", text: AGENT_ACCESS_DENIED }],
      });
    },
  );

  it("does not turn a stopped turn into a reply", async () => {
    const abort = new DOMException("The run was stopped.", "AbortError");
    runDataAgentTurnMock.mockRejectedValue(abort);

    await expect(askSimple(createTestAdapter("dashboards"))).rejects.toBe(
      abort,
    );
  });

  it("still rethrows today's chat failures with the switch off", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    const failure = new Error("Proxy error: 403 Forbidden");
    apiPostMock.mockRejectedValue(failure);

    await expect(askSimple(createTestAdapter("dashboards"))).rejects.toBe(
      failure,
    );
    expect(runDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it("still rethrows today's chat failures in the case designer", async () => {
    const failure = new Error("model refused");
    apiPostMock.mockRejectedValue(failure);

    await expect(
      askSimple(
        createTestAdapter("case-manager", {
          sessionKindRef: { current: "case-design" },
        } as Partial<CreateChatModelAdapterOptions>),
      ),
    ).rejects.toBe(failure);
  });

  it("routes to the offline turn, not the agent, with offline mode on", async () => {
    OfflineModeStore.setOn(true);

    await askSimple(createTestAdapter("data-explorer"));

    expect(runOfflineDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(runDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it("returns an empty result when the chat was reset during the agent turn", async () => {
    const chatGenerationRef = { current: 0 };
    runDataAgentTurnMock.mockImplementation(async () => {
      chatGenerationRef.current += 1;
      return { content: [{ type: "text", text: "agent reply" }] };
    });

    const result = await askSimple(
      createTestAdapter("dashboards", {
        chatGenerationRef,
      } as Partial<CreateChatModelAdapterOptions>),
    );

    expect(result).toEqual({ content: [] });
  });

  it("returns an empty result when the chat was reset as the agent failed", async () => {
    const chatGenerationRef = { current: 0 };
    runDataAgentTurnMock.mockImplementation(async () => {
      chatGenerationRef.current += 1;
      throw new TypeError("Failed to fetch");
    });

    const result = await askSimple(
      createTestAdapter("data-explorer", {
        chatGenerationRef,
      } as Partial<CreateChatModelAdapterOptions>),
    );

    expect(result).toEqual({ content: [] });
    expect(offerOfflineFallbackMock).not.toHaveBeenCalled();
  });

  it.each([
    ["data-explorer", "data_explorer"],
    ["dashboards", "dashboards"],
    ["data-sources", "data_sources"],
    ["other", undefined],
  ] as const)(
    "logs a message on %s with app %s and gives the agent the same app",
    async (app, analyticsApp) => {
      vi.mocked(AnalyticsClient.logEvent).mockClear();

      await askSimple(createTestAdapter(app));

      const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
      expect(event).toMatchObject({ event: "chat.message_sent" });
      expect(event.app).toBe(analyticsApp);
      expect(runDataAgentTurnMock.mock.calls[0]![0].analyticsApp).toBe(
        analyticsApp,
      );
    },
  );

  it("lets the agent read the editor's state as it is when a block is added", async () => {
    const dashboardEditorStateRef = {
      current: { activeDashboardId: "d-open" },
    };
    await askSimple(
      createTestAdapter("dashboards", {
        dashboardEditorStateRef,
      } as Partial<CreateChatModelAdapterOptions>),
    );
    const laterState = {
      activeDashboardId: "d-open",
      editorData: { content: [] },
    };
    dashboardEditorStateRef.current = laterState;

    expect(
      runDataAgentTurnMock.mock.calls[0]![0].dashboardEditor.getState(),
    ).toBe(laterState);
  });
});
