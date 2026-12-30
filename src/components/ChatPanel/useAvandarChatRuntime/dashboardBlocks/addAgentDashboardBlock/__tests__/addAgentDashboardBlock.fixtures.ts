import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** The open editor, showing two blocks of the open dashboard. */
const EDITOR_STATE = createPartialDoubleForTest<DashboardEditorAppState>({
  activeDashboardId: "d-open",
  editorData: {
    content: [
      { type: "Card", props: { id: "block-1", content: [], title: "First" } },
      {
        type: "Card",
        props: { id: "block-2", content: [], title: "Second" },
      },
    ],
  },
});

/** A chat turn asking to edit the open dashboard, for the block tests. */
export function makeDashboardBlockTurn(
  overrides: Partial<DataAgentTurnOptions>,
): DataAgentTurnOptions {
  return {
    ...createTurnOptions(),
    apiMessages: [
      {
        __type: "ChatClientMessage",
        role: "user",
        content: "Add a heading to the current dashboard",
      },
    ],
    workspaceId: "ws-1" as DataAgentTurnOptions["workspaceId"],
    pageContext: {
      app: "dashboard",
      dashboard: { id: "d-open", name: "COVID 2022", tiles: [] },
    },
    dashboardEditor: {
      activeDashboardId: "d-open",
      dispatch: createPartialDoubleForTest<
        NonNullable<DataAgentTurnOptions["dashboardEditor"]>["dispatch"]
      >({ queuePendingBlock: vi.fn() }),
      getState: () => {
        return EDITOR_STATE;
      },
    },
    ...overrides,
  };
}
