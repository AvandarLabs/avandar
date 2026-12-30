import { Model } from "@avandar/models";
import { afterEach, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { activateDashboardRenameLocale } from "../../../__tests__/dashboardRenameHistory.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditDashboard: vi.fn().mockResolvedValue(true),
      loadWorkspaceDashboardCandidates: vi.fn().mockResolvedValue([]),
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return {
    AnalyticsClient: { logEvent: vi.fn().mockResolvedValue(undefined) },
  };
});

afterEach(async () => {
  return activateDashboardRenameLocale("en");
});

/** Builds a turn for the inventory, target, and history regression suites. */
export function makeInventoryTurn(content: string): DataAgentTurnOptions {
  return {
    apiMessages: [Model.make("ChatClientMessage", { role: "user", content })],
    workspaceId: "ws-1" as Workspace.Id,
    currentUser: undefined,
    chatGeneration: 1,
    parseSqlRef: { current: (() => {}) as never },
    dataExplorerDispatch: {} as never,
    chatPanelDispatch: createPartialDoubleForTest<
      DataAgentTurnOptions["chatPanelDispatch"]
    >({
      setPendingClarification: vi.fn(),
    }),
    copy: { chartNotBuilt: "Chart could not be built." },
  };
}

/** Builds a fresh inventory conversation and its alias/token allocators. */
export function makeInventoryConversation(
  turn: DataAgentTurnOptions,
): DataAgentConversation {
  return {
    sqlVault: createSqlPlaceholderVault(),
    turnRef: { current: turn },
    allocateDashboardToken: createDashboardTokenAllocator(),
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
      ask: vi.fn().mockResolvedValue({ text: "Done." }),
      agent: { abort: vi.fn(), state: { messages: [] } },
    }),
  };
}
