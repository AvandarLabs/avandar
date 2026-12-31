import { Model } from "@avandar/models";
import { beforeEach, afterEach, vi } from "vitest";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import type { DataAgentConversation } from "../dataAgentTurnHelpers/dataAgentConversation.types";

/** Deferred setup boundaries and live conversations for ownership tests. */
const outerEntry = vi.hoisted(() => {
  return {
    offline: false,
    bundle: true,
    post: vi.fn(),
    offerFallback: vi.fn(),
    runCase: vi.fn(),
    loadGadgets: vi.fn(),
    consent: vi.fn(),
    detectBias: vi.fn(),
    readPage: vi.fn(),
    loadDatasets: vi.fn(),
    buildAgent: vi.fn(),
    canEdit: vi.fn(),
    conversations: [] as DataAgentConversation[],
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: outerEntry.post } };
});
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback",
  () => {
    return { offerOfflineChatFallback: outerEntry.offerFallback };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn",
  () => {
    return { runOfflineChatTurn: outerEntry.runCase };
  },
);
vi.mock("@/stores/OfflineModeStore/OfflineModeStore", () => {
  return {
    OfflineModeStore: {
      isOn: () => {
        return outerEntry.offline;
      },
    },
  };
});
vi.mock("@/stores/LocalChatModelStore/LocalChatModelStore", () => {
  return {
    LocalChatModelStore: {
      isBundleDownloaded: () => {
        return outerEntry.bundle;
      },
    },
  };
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
  return { detectBias: outerEntry.detectBias };
});
vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: outerEntry.consent };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader",
  () => {
    return {
      createAgentGadgetContextLoader: () => {
        return { load: outerEntry.loadGadgets };
      },
    };
  },
);
vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditDashboard: outerEntry.canEdit,
      loadWorkspaceDashboardCandidates: vi.fn().mockResolvedValue([]),
    },
  };
});
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets",
  async (original) => {
    const actual =
      await original<
        typeof import("../dataAgentTurnHelpers/explorerQueryAndDatasets")
      >();
    return { ...actual, loadDataAgentDatasets: outerEntry.loadDatasets };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs",
  async (original) => {
    const actual =
      await original<
        typeof import("../dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs")
      >();
    return {
      ...actual,
      readAgentPageContextWithLocalDashboard: outerEntry.readPage,
    };
  },
);
vi.mock(
  "@/lib/agent/dataAgent/createDataAgent/createDataAgent",
  async (original) => {
    const actual =
      await original<
        typeof import("@/lib/agent/dataAgent/createDataAgent/createDataAgent")
      >();
    return {
      ...actual,
      createDataAgent: (options: unknown) => {
        return outerEntry.buildAgent(options, actual.createDataAgent);
      },
    };
  },
);
vi.mock(
  "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent",
  async () => {
    const actual = await vi.importActual<
      typeof import("@/lib/agent/dataAgent/createDataAgent/createDataAgent")
    >("@/lib/agent/dataAgent/createDataAgent/createDataAgent");
    return {
      createOfflineDataAgent: (options: unknown) => {
        return outerEntry.buildAgent(options, actual.createDataAgent);
      },
    };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost",
  async (original) => {
    const actual =
      await original<
        typeof import("../dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost")
      >();
    return {
      ...actual,
      createAgentConversation: (
        options: Parameters<typeof actual.createAgentConversation>[0],
      ) => {
        const conversation = actual.createAgentConversation(options);
        outerEntry.conversations.push(conversation);
        return conversation;
      },
    };
  },
);

/** Dataset read by the real lookup tool in the ownership tests. */
export const OUTER_DATASET = {
  /** Dataset identity used by the local query host. */
  id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
  /** Name supplied to the actual agent prompt. */
  name: "Cases",
  /** Text column exercised by deferred matched-value consent. */
  columns: [{ name: "status", dataType: "VARCHAR" }],
};

beforeEach(() => {
  outerEntry.offline = false;
  outerEntry.bundle = true;
  window.localStorage.setItem(DataAgentFeature.storageKey, "on");
  outerEntry.post
    .mockReset()
    .mockResolvedValue(
      Model.make("ChatResponse", { assistantText: "Hosted answer" }),
    );
  outerEntry.offerFallback.mockReset().mockResolvedValue(true);
  outerEntry.runCase
    .mockReset()
    .mockResolvedValue({ assistantText: "Case answer" });
  outerEntry.conversations.length = 0;
  outerEntry.loadGadgets.mockReset().mockResolvedValue(new Map());
  outerEntry.consent.mockReset().mockResolvedValue({ approved: true });
  outerEntry.detectBias.mockReset().mockReturnValue({ hits: [{}] });
  outerEntry.readPage
    .mockReset()
    .mockResolvedValue({ pageContext: { app: "data-explorer" } });
  outerEntry.loadDatasets.mockReset().mockResolvedValue([OUTER_DATASET]);
  outerEntry.canEdit.mockReset().mockResolvedValue(true);
  outerEntry.buildAgent.mockReset();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

export { outerEntry };
