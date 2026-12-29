// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  askWithMention,
  DASHBOARD_REF,
  DATASET_REF,
  DATASET_TOKEN,
  LOADED_CONTEXTS,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { User } from "$/models/User/User";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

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

/** The last message today's chat posted. */
function _postedLastMessage(): { role: string; content: string } {
  return apiPostMock.mock.calls[0]![0].body.messages.at(-1);
}

/** A typed user for consent checks, built with the model factory. */
function _createUser(id: User.Id): User.T {
  return Model.make("User", {
    id,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00.000Z",
    email: "test@example.com",
  });
}

/** Dashboard editor state with the first tile selected. */
const TILE_1_EDITOR_STATE: DashboardEditorAppState = {
  activeDashboardId: "dashboard-1",
  editorData: undefined,
  hasUnsavedChanges: false,
  editorRevision: 1,
  appendedBlockIds: [],
  pendingBlocks: [],
};

/** Dashboard editor state after the second tile is selected. */
const TILE_2_EDITOR_STATE: DashboardEditorAppState = {
  ...TILE_1_EDITOR_STATE,
  activeDashboardId: "dashboard-2",
  editorRevision: 2,
};

describe("createChatModelAdapter with mentions", () => {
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

  it("sends today's chat each mention's type, never its name or token", async () => {
    await askWithMention("dashboards");

    expect(loadGadgetsMock).toHaveBeenCalledWith([DATASET_REF]);
    expect(_postedLastMessage()).toMatchObject({
      role: "user",
      content: 'Show @"a dataset"',
    });
    const body = JSON.stringify(apiPostMock.mock.calls[0]![0].body);
    expect(body).not.toContain("@{");
    expect(body).not.toContain("US deaths");
    expect(body).not.toContain(DATASET_REF.gadgetId);
  });

  it("retains an identity title mask for today's hosted chat", async () => {
    const titleMaskRef = {
      current: undefined as ((text: string) => string) | undefined,
    };

    await askWithMention("dashboards", [], { titleMaskRef });

    expect(titleMaskRef.current?.("Jane Doe")).toBe("Jane Doe");
  });

  it("names mentions by type in today's chat when loading fails", async () => {
    loadGadgetsMock.mockRejectedValue(new Error("network"));

    await askWithMention("dashboards");

    expect(_postedLastMessage().content).toBe('Show @"a dataset"');
  });

  it("runs today's chat consent check on the text it posts", async () => {
    detectBiasMock.mockReturnValue({
      hits: [{ category: "loaded_framing", label: "x", sample: "x" }],
    });

    await askWithMention("dashboards", [], {
      userRef: { current: _createUser("user-1" as User.Id) },
    });

    expect(detectBiasMock).toHaveBeenCalledWith('Show @"a dataset"');
    expect(decideConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Show @"a dataset"' }),
    );
    expect(PendingAcks.prepareAckForText).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      userId: "user-1",
      text: 'Show @"a dataset"',
    });
  });

  it("runs the agent path's consent check on the named text", async () => {
    isAgentEnabledMock.mockReturnValue(true);
    detectBiasMock.mockReturnValue({
      hits: [{ category: "loaded_framing", label: "x", sample: "x" }],
    });

    await askWithMention("dashboards", [], {
      userRef: { current: _createUser("user-1" as User.Id) },
    });

    expect(detectBiasMock).toHaveBeenCalledWith('Show @"US deaths"');
    expect(decideConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Show @"US deaths"' }),
    );
    expect(PendingAcks.prepareAckForText).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      userId: "user-1",
      text: 'Show @"US deaths"',
    });
  });

  it("logs counts of mentions and attached items, never names", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("dashboards", [DASHBOARD_REF]);

    const event = vi.mocked(AnalyticsClient.logEvent).mock.calls[0]![0];
    expect(event.payload).toMatchObject({
      promptChars: 'Show @"US deaths"'.length,
      mentionCount: 1,
      attachedCount: 1,
    });
    expect(JSON.stringify(event)).not.toContain("@{");
    expect(JSON.stringify(event)).not.toContain("US deaths");
    expect(JSON.stringify(event)).not.toContain(DATASET_REF.gadgetId);
  });

  it("hands the agent raw tokens and the loaded context", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askWithMention("dashboards", [DASHBOARD_REF]);

    const turn = runDataAgentTurnMock.mock.calls[0]![0];
    expect(turn.apiMessages.at(-1).content).toBe(`Show ${DATASET_TOKEN}`);
    expect(turn.gadgetContext).toEqual({
      attachedRefs: [DASHBOARD_REF],
      contexts: LOADED_CONTEXTS,
    });
    expect(loadGadgetsMock).toHaveBeenCalledTimes(1);
    expect(loadGadgetsMock).toHaveBeenCalledWith([DASHBOARD_REF, DATASET_REF]);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("sends the offline data agent tokens and the loaded gadgets", async () => {
    isAgentEnabledMock.mockReturnValue(true);
    OfflineModeStore.setOn(true);

    await askWithMention("data-explorer", [DASHBOARD_REF]);

    const turn = runOfflineDataAgentTurnMock.mock.calls[0]![0];
    expect(turn.apiMessages.at(-1).content).toBe(`Show ${DATASET_TOKEN}`);
    expect(turn.gadgetContext).toEqual({
      attachedRefs: [DASHBOARD_REF],
      contexts: LOADED_CONTEXTS,
    });
    expect(runDataAgentTurnMock).not.toHaveBeenCalled();
  });

  it("sends the offline pipeline names, never tokens", async () => {
    OfflineModeStore.setOn(true);

    await askWithMention("dashboards", [], {
      sessionKindRef: { current: "case-design" },
    } as Partial<CreateChatModelAdapterOptions>);

    const { messages } = runOfflineChatTurnMock.mock.calls[0]![0];
    expect(messages.at(-1).content).toBe('Show @"US deaths"');
    expect(JSON.stringify(messages)).not.toContain("@{");
  });

  it("keeps the page from when the turn started while gadgets load", async () => {
    isAgentEnabledMock.mockReturnValue(true);
    const pathnameRef = { current: "/acme/dashboards" };
    const dashboardEditorStateRef = { current: TILE_1_EDITOR_STATE };
    loadGadgetsMock.mockImplementation(async () => {
      pathnameRef.current = "/acme/data-explorer";
      dashboardEditorStateRef.current = TILE_2_EDITOR_STATE;
      return LOADED_CONTEXTS;
    });

    await askWithMention("dashboards", [], {
      pathnameRef,
      dashboardEditorStateRef,
    });

    expect(runDataAgentTurnMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        pathname: "/acme/dashboards",
        dashboardEditorState: TILE_1_EDITOR_STATE,
      }),
    );
  });

  it("asks consent for the user who started the turn", async () => {
    detectBiasMock.mockReturnValue({
      hits: [{ category: "loaded_framing", label: "x", sample: "x" }],
    });
    const userRef: { current: User.T | undefined } = {
      current: _createUser("user-1" as User.Id),
    };
    loadGadgetsMock.mockImplementation(async () => {
      userRef.current = undefined;
      return LOADED_CONTEXTS;
    });

    await askWithMention("dashboards", [], { userRef });

    expect(decideConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1" }),
    );
  });
});
