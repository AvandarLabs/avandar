import { vi } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadWorkspaceDashboardCandidates } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { prepareTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/addDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { runDataAgentTurn } from "../runDataAgentTurn";
import { DATASET_A, DASHBOARD_ID, makeAgentPage, makeDataAgentTurn } from "./runDataAgentTurn.fixtures";
import { askMock, createAgentPageContextMock, createDataAgentMock, getAllDatasetsMock } from "./runDataAgentTurn.mentions.fixtures";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";

vi.mock("@/lib/analytics/AnalyticsClient", () => { return { AnalyticsClient: { logEvent: vi.fn() } }; });

/** Actual hosted adapter/tool path backed by a mutable editor document sink. */
export function makeAliasHistoryHarness(options: {
  pageName?: string;
  history?: boolean;
  earlierUser?: string;
  earlierAssistant?: string;
  candidates?: AgentDashboardCandidate[];
}) {
  const workspaceId = `workspace-alias-history-${crypto.randomUUID()}`;
  const name = options.pageName ?? "Current dashboard";
  let state: DashboardEditorAppState = { activeDashboardId: DASHBOARD_ID, editorData: upgradeAvaPageData({ root: { props: { title: name } }, content: [] }), editorRevision: 1, hasUnsavedChanges: false, appendedBlockIds: [] };
  const initial = JSON.stringify(state.editorData);
  const submit = vi.fn(async (input: SubmitDashboardEditOptions) => {
    const changed = applyDashboardEdit({ data: state.editorData!, edit: input.edit });
    state = { ...state, editorData: changed.data, hasUnsavedChanges: changed.changed };
    return "applied" as const;
  });
  const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
  const editor = createPartialDoubleForTest<NonNullable<DataAgentTurnOptions["dashboardEditor"]>>({ activeDashboardId: DASHBOARD_ID, route, bridge: { getRoute: () => { return route; }, submit }, dispatch: {}, getState: () => { return state; } });
  const history = options.history === false ? [] : [
    { role: "user", content: [{ type: "text", text: options.earlierUser ?? "Inspect the previous dashboard" }] },
    { role: "assistant", content: [{ type: "text", text: "Earlier dashboard edited." }], metadata: HostedAnswerText.toMetadata(options.earlierAssistant ?? "Added to [dashboard 1].") },
  ];
  let lastStored = history;
  const prompts: string[] = [];
  const outcomes: string[] = [];
  let requested = "[dashboard 1]";
  let modelScript: ((host: DataAgentHost) => Promise<{ text: string }>) | undefined;
  getAllDatasetsMock.mockResolvedValue([DATASET_A]);
  createAgentPageContextMock.mockResolvedValue({ app: "dashboard", dashboard: { id: DASHBOARD_ID, name, tiles: [] } });
  vi.mocked(loadWorkspaceDashboardCandidates).mockResolvedValue(options.candidates ?? [{ id: DASHBOARD_ID, name }]);
  createDataAgentMock.mockImplementation(() => { return { agent: { abort: vi.fn(), state: { messages: [] } }, ask: askMock }; });
  askMock.mockImplementation(async (prompt: string) => {
    prompts.push(prompt);
    const host = createDataAgentMock.mock.calls.at(-1)![0].host as DataAgentHost;
    if (modelScript) { return modelScript(host); }
    const runState = createDataAgentRunState();
    const tool = createAddDashboardBlockTool(createPartialDoubleForTest<QueryToolContext>({ host, state: runState }));
    const result = await tool.execute("adversarial-alias", { dashboard: requested, block: { kind: "HeadingBlock", text: "Notes" }, summary: "Add notes" });
    outcomes.push(String(result.details.outcome));
    return { text: "Done.", state: runState };
  });
  return {
    initial, submit, prompts, outcomes,
    setModelScript: (script: (host: DataAgentHost) => Promise<{ text: string }>) => { modelScript = script; },
    read: () => { return structuredClone(state.editorData); },
    run: async (question: string, turnOptions: { continueThread?: boolean; requested?: string; signal?: AbortSignal; gadgetContext?: DataAgentTurnOptions["gadgetContext"] } = {}) => {
      requested = turnOptions.requested ?? "[dashboard 1]";
      const previous = turnOptions.continueThread ? [...lastStored, { role: "assistant", content: [{ type: "text", text: "Done." }] }] : history;
      lastStored = [...previous, { role: "user", content: [{ type: "text", text: question }] }];
      const messages = createPartialDoubleForTest<ThreadMessages>(JSON.parse(JSON.stringify(lastStored)));
      const prepared = await prepareTurnMessages({ messages, attachedRefs: [], workspaceId: workspaceId as never, isAgentTurn: true });
      return runDataAgentTurn({ ...makeDataAgentTurn(workspaceId, "unused"), apiMessages: prepared.apiMessages, gadgetContext: turnOptions.gadgetContext, dashboardEditor: editor, abortSignal: turnOptions.signal }, makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`));
    },
  };
}
