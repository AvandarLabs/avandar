// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import {
  askAfterStoredCaseView,
  askSimple,
  CASE_INDIVIDUAL_ID,
  CHART_NOT_BUILT,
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

describe("createChatModelAdapter with the agent on", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    isAgentEnabledMock.mockReturnValue(true);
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

  it.each(["data-explorer", "dashboards", "data-sources", "other"] as const)(
    "answers on %s with the agent",
    async (app) => {
      await askSimple(createTestAdapter(app));

      expect(runDataAgentTurnMock).toHaveBeenCalledTimes(1);
      expect(apiPostMock).not.toHaveBeenCalled();
    },
  );

  it("gives the agent the open editor and the session", async () => {
    const queuePendingBlock = vi.fn();
    await askSimple(
      /* oxlint-disable-next-line avandar/no-double-assertion --
         the test sets only the editor ref fields the agent reads, so the nested
         page state is partial by design */
      createTestAdapter("dashboards", {
        dashboardEditorStateRef: { current: { activeDashboardId: "d-open" } },
        dashboardEditorDispatch: { queuePendingBlock },
        activeSessionIdRef: { current: "s-1" },
      } as unknown as Partial<CreateChatModelAdapterOptions>),
    );

    const turn = runDataAgentTurnMock.mock.calls[0]![0];
    expect(turn.dashboardEditor.activeDashboardId).toBe("d-open");
    expect(turn.dashboardEditor.dispatch.queuePendingBlock).toBe(
      queuePendingBlock,
    );
    expect(turn.sessionId).toBe("s-1");
  });

  it("gives the agent the translated chart-not-built copy", async () => {
    await askSimple(createTestAdapter("dashboards"));

    expect(runDataAgentTurnMock.mock.calls[0]![0].copy).toEqual({
      chartNotBuilt: CHART_NOT_BUILT,
    });
  });

  it("keeps a stored case id out of the agent's messages", async () => {
    await askAfterStoredCaseView(createTestAdapter("dashboards"));

    const turn = runDataAgentTurnMock.mock.calls[0]![0];
    expect(JSON.stringify(turn.apiMessages)).not.toContain(CASE_INDIVIDUAL_ID);
  });

  it("gives the agent a cleared title mask ref for each turn", async () => {
    const titleMaskRef: {
      current: ((text: string) => string) | undefined;
    } = {
      current: (text) => {
        return text;
      },
    };

    await askSimple(createTestAdapter("dashboards", { titleMaskRef }));

    expect(runDataAgentTurnMock.mock.calls[0]![0].titleMaskRef).toBe(
      titleMaskRef,
    );
    expect(titleMaskRef.current).toBeUndefined();
  });

  it("passes the page state to the agent", async () => {
    await askSimple(
      /* oxlint-disable-next-line avandar/no-double-assertion --
         the test sets only the editor ref fields the agent reads, so the nested
         page state is partial by design */
      createTestAdapter("dashboards", {
        dashboardEditorStateRef: { current: { selectedItem: "tile-1" } },
      } as unknown as Partial<CreateChatModelAdapterOptions>),
    );

    expect(runDataAgentTurnMock).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: "workspace-1" }),
      expect.objectContaining({
        pathname: "/acme/dashboards",
        chatPageContext: expect.objectContaining({ app: "dashboards" }),
        dashboardEditorState: { selectedItem: "tile-1" },
      }),
    );
  });

  it("offers the agent the AI tools of the plugins active when it asks", async () => {
    const activePluginsRef = {
      current: [{ entry: { id: "avandar.epidemiology" } }],
    };
    await askSimple(
      /* oxlint-disable-next-line avandar/no-double-assertion --
         the test sets only the editor ref fields the agent reads, so the nested
         page state is partial by design */
      createTestAdapter("dashboards", {
        activePluginsRef,
      } as unknown as Partial<CreateChatModelAdapterOptions>),
    );
    const { getPluginAiTools } = runDataAgentTurnMock.mock.calls[0]![0];
    const toToolNames = () => {
      return getPluginAiTools().map((tool: { name: string }) => {
        return tool.name;
      });
    };

    expect(toToolNames()).toEqual(["fitRegression"]);
    activePluginsRef.current = [];
    expect(toToolNames()).toEqual([]);
  });

  it("offers the agent no plugin AI tools without active plugins", async () => {
    await askSimple(createTestAdapter("dashboards"));

    const { getPluginAiTools } = runDataAgentTurnMock.mock.calls[0]![0];
    expect(getPluginAiTools()).toEqual([]);
  });

  it("keeps the page from when the turn started after a navigation", async () => {
    const pathnameRef = { current: "/acme/dashboards" };
    const dashboardEditorStateRef = { current: { selectedItem: "tile-1" } };
    // The user navigates while the adapter waits on consent acks.
    vi.mocked(PendingAcks.consumeAckForText).mockImplementationOnce(
      async () => {
        pathnameRef.current = "/acme/data-explorer";
        dashboardEditorStateRef.current = { selectedItem: "tile-2" };
        return undefined;
      },
    );

    await askSimple(
      /* oxlint-disable-next-line avandar/no-double-assertion --
         the test sets only the editor ref fields the agent reads, so the nested
         page state is partial by design */
      createTestAdapter("dashboards", {
        pathnameRef,
        dashboardEditorStateRef,
      } as unknown as Partial<CreateChatModelAdapterOptions>),
    );

    expect(runDataAgentTurnMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        pathname: "/acme/dashboards",
        dashboardEditorState: { selectedItem: "tile-1" },
      }),
    );
  });

  it("routes a data session on the case manager to the agent", async () => {
    await askSimple(createTestAdapter("case-manager"));

    expect(runDataAgentTurnMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("keeps a case-design session on today's chat off the case manager", async () => {
    await askSimple(
      createTestAdapter("data-explorer", {
        sessionKindRef: { current: "case-design" },
      } as Partial<CreateChatModelAdapterOptions>),
    );

    expect(runDataAgentTurnMock).not.toHaveBeenCalled();
    expect(apiPostMock).toHaveBeenCalledTimes(1);
  });

  it("uses today's chat everywhere while the switch is off", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    await askSimple(createTestAdapter("data-explorer"));

    expect(runDataAgentTurnMock).not.toHaveBeenCalled();
    expect(apiPostMock).toHaveBeenCalledTimes(1);
  });
});
