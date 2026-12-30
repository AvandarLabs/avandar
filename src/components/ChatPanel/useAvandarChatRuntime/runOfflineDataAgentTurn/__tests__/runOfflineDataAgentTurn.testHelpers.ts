import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Builds minimal DataAgentTurnOptions for runOfflineDataAgentTurn tests. */
export function createOfflineTurnTestOptions(
  overrides: Partial<DataAgentTurnOptions> = {},
): DataAgentTurnOptions {
  return {
    apiMessages: [
      Model.make("ChatClientMessage", {
        role: "user",
        content: "How many cases?",
      }),
    ],
    workspaceId: "workspace-1",
    currentUser: { id: "user-1" },
    chatGeneration: 0,
    parseSqlRef: { current: vi.fn() },
    dataExplorerDispatch: {},
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    ...overrides,
  } as DataAgentTurnOptions;
}

/** Builds a mocked ChatTurnProgressReporter for offline turn tests. */
export function makeOfflineTurnTestProgress(
  overrides: Partial<ChatTurnProgressReporter>,
): ChatTurnProgressReporter {
  return {
    report: vi.fn(),
    setWaitingForUser: vi.fn(),
    setLoadingOfflineAssistant: vi.fn(),
    finish: vi.fn(),
    ...overrides,
  };
}

/** Builds a default AgentPageInputs fixture for offline turn tests. */
export function makeOfflineTurnTestPage(): AgentPageInputs {
  return {
    pathname: "/acme/page",
    chatPageContext: Model.make("ChatPageContext", { app: "other" }),
    dashboardEditorState: createPartialDoubleForTest<DashboardEditorAppState>(
      {},
    ),
  };
}
