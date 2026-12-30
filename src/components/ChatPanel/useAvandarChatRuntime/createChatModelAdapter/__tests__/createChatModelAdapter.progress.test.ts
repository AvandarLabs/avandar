// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { ChatTurnProgressStore } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnProgressStore";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import { recoverFromChatFailure } from "../recoverFromChatFailure";
import {
  createTestAdapter,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ChatModelAdapter } from "@assistant-ui/react";

type ProgressOptions = { progress: ChatTurnProgressReporter };

const {
  apiPostMock,
  applyResponseMock,
  decideConsentMock,
  detectBiasMock,
  isAgentEnabledMock,
  offerOfflineFallbackMock,
  runDataAgentTurnMock,
  runOfflineChatTurnMock,
  runOfflineDataAgentTurnMock,
} = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
    applyResponseMock: vi.fn(),
    decideConsentMock: vi.fn(),
    detectBiasMock: vi.fn(),
    isAgentEnabledMock: vi.fn(),
    offerOfflineFallbackMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
    runOfflineChatTurnMock: vi.fn(),
    runOfflineDataAgentTurnMock: vi.fn(),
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
  "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse",
  () => {
    return { applyChatModelTurnResponse: applyResponseMock };
  },
);

const REPLY_ID = "reply-1";
const REPLY = { content: [{ type: "text" as const, text: "42" }] };

function _getStep(): string | undefined {
  return ChatTurnProgressStore.getStep(REPLY_ID);
}

/** Asks one question, as the runtime does for the reply `REPLY_ID`. */
async function _ask(
  options: Readonly<{
    signal?: AbortSignal;
    overrides?: Partial<CreateChatModelAdapterOptions>;
  }> = {},
): Promise<unknown> {
  return createTestAdapter("data-explorer", options.overrides).run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      abortSignal: options.signal,
      unstable_assistantMessageId: REPLY_ID,
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "How many cases?" }],
          metadata: {},
        },
      ],
    }),
  );
}

/** Reports `getting-results`, then returns the step the chat shows. */
function _reportAndRead({ progress }: Readonly<ProgressOptions>): unknown {
  progress.report("getting-results");
  return _getStep();
}

describe("createChatModelAdapter progress", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    OfflineModeStore.setOn(false);
    isAgentEnabledMock.mockReset().mockReturnValue(true);
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    decideConsentMock.mockReset();
    offerOfflineFallbackMock.mockReset().mockResolvedValue(true);
    apiPostMock
      .mockReset()
      .mockResolvedValue(Model.make("ChatResponse", { assistantText: "42" }));
    applyResponseMock.mockReset().mockResolvedValue(REPLY);
    runDataAgentTurnMock.mockReset().mockResolvedValue(REPLY);
    runOfflineDataAgentTurnMock.mockReset().mockResolvedValue(REPLY);
    runOfflineChatTurnMock
      .mockReset()
      .mockResolvedValue({ assistantText: "42" });
    markOfflineBundleDownloaded();
  });

  afterEach(() => {
    OfflineModeStore.setOn(false);
    ChatTurnProgressStore.clearStep(REPLY_ID);
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it.each([
    {
      path: "the hosted agent",
      isAgentEnabled: true,
      isOffline: false,
      worker: runDataAgentTurnMock,
    },
    {
      path: "the hosted chat",
      isAgentEnabled: false,
      isOffline: false,
      worker: applyResponseMock,
    },
    {
      path: "the offline agent",
      isAgentEnabled: true,
      isOffline: true,
      worker: runOfflineDataAgentTurnMock,
    },
  ])(
    "shows the steps $path reports, then forgets them without saving them",
    async ({ isAgentEnabled, isOffline, worker }) => {
      isAgentEnabledMock.mockReturnValue(isAgentEnabled);
      OfflineModeStore.setOn(isOffline);
      let shownStep: unknown;
      worker.mockImplementation(async (options: ProgressOptions) => {
        shownStep = _reportAndRead(options);
        return REPLY;
      });

      const reply = await _ask();

      expect(shownStep).toBe("getting-results");
      expect(_getStep()).toBeUndefined();
      expect(JSON.stringify(reply)).not.toContain("getting-results");
    },
  );

  it("forgets the step of a reply that failed", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    applyResponseMock.mockImplementation(async (options: ProgressOptions) => {
      _reportAndRead(options);
      throw new Error("model refused");
    });

    await expect(_ask()).rejects.toThrow("model refused");

    expect(_getStep()).toBeUndefined();
  });

  it("ignores a step that arrives after the user stopped the reply", async () => {
    const controller = new AbortController();
    let lateProgress: ChatTurnProgressReporter | undefined;
    runDataAgentTurnMock.mockImplementation(
      async ({ progress }: ProgressOptions) => {
        lateProgress = progress;
        controller.abort();
        return REPLY;
      },
    );

    await _ask({ signal: controller.signal });
    lateProgress!.report("getting-results");

    expect(_getStep()).toBeUndefined();
  });

  it("says it is waiting for the user while the offline offer is open", async () => {
    runDataAgentTurnMock.mockImplementation(
      async (options: ProgressOptions) => {
        _reportAndRead(options);
        throw new TypeError("Failed to fetch");
      },
    );
    let stepDuringOffer: string | undefined;
    offerOfflineFallbackMock.mockImplementation(async () => {
      stepDuringOffer = _getStep();
      return true;
    });

    await _ask();

    expect(stepDuringOffer).toBe("waiting-for-user");
  });

  it("clears the waiting state when the offline offer throws", async () => {
    offerOfflineFallbackMock.mockRejectedValueOnce(new Error("dialog failed"));
    const setWaitingForUser = vi.fn();

    await expect(
      recoverFromChatFailure({
        error: new TypeError("Failed to fetch"),
        signal: undefined,
        isGenerationStale: () => {
          return false;
        },
        copy: createPartialDoubleForTest<ChatRuntimeCopy>({
          fallbackTitle: "Offline",
          fallbackMessage: "Try offline?",
          fallbackAction: "Use offline",
        }),
        runOfflineTurn: vi.fn(),
        progress: createPartialDoubleForTest<ChatTurnProgressReporter>({
          setWaitingForUser,
        }),
      }),
    ).rejects.toThrow("dialog failed");

    expect(setWaitingForUser.mock.calls).toEqual([[true], [false]]);
  });

  it("hands the reporter to the offline case type assistant", async () => {
    OfflineModeStore.setOn(true);

    await _ask({
      overrides: createPartialDoubleForTest<CreateChatModelAdapterOptions>({
        sessionKindRef: { current: "case-design" },
      }),
    });

    expect(runOfflineChatTurnMock).toHaveBeenCalledWith(
      expect.objectContaining({
        progress: expect.objectContaining({ report: expect.any(Function) }),
      }),
    );
  });

  it("says it is waiting while the privacy question is open, but never in the request", async () => {
    isAgentEnabledMock.mockReturnValue(false);
    detectBiasMock.mockReturnValue({ hits: [{ term: "private" }] });
    let stepDuringQuestion: string | undefined;
    decideConsentMock.mockImplementation(
      async ({
        onModalOpenChange,
      }: {
        onModalOpenChange: (isOpen: boolean) => void;
      }) => {
        onModalOpenChange(true);
        stepDuringQuestion = _getStep();
        onModalOpenChange(false);
        return { approved: true, payload: { text: "How many cases?" } };
      },
    );

    await _ask({
      overrides: createPartialDoubleForTest<CreateChatModelAdapterOptions>({
        userRef: { current: { id: "user-1" } },
      }),
    });

    expect(stepDuringQuestion).toBe("waiting-for-user");
    expect(apiPostMock).toHaveBeenCalledOnce();
    expect(JSON.stringify(apiPostMock.mock.calls)).not.toContain(
      "waiting-for-user",
    );
  });

  it("clears the step immediately on abort while an offline turn is still unsettled", async () => {
    OfflineModeStore.setOn(true);
    const controller = new AbortController();
    const deferred = Promise.withResolvers<{ assistantText: string }>();
    const reported = Promise.withResolvers<ChatTurnProgressReporter>();
    runOfflineChatTurnMock.mockImplementation(
      async ({ progress }: ProgressOptions) => {
        progress.report("reading-datasets");
        reported.resolve(progress);
        return deferred.promise;
      },
    );

    const turnPromise = _ask({
      signal: controller.signal,
      overrides: createPartialDoubleForTest<CreateChatModelAdapterOptions>({
        sessionKindRef: { current: "case-design" },
      }),
    });
    const staleProgress = await reported.promise;
    expect(_getStep()).toBe("reading-datasets");

    ChatTurnProgressStore.setStep({
      messageId: "reply-2",
      step: "deciding",
    });
    controller.abort();

    expect(_getStep()).toBeUndefined();

    staleProgress.report("getting-results");
    expect(_getStep()).toBeUndefined();
    expect(ChatTurnProgressStore.getStep("reply-2")).toBe("deciding");

    ChatTurnProgressStore.clearStep("reply-2");
    deferred.resolve({ assistantText: "42" });
    await turnPromise;
  });
});
