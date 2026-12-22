import { expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadWorkspaceDashboardCandidates } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { createAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/addDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";

import type { ChatModelRunResult } from "@assistant-ui/react";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";

type RenameFollowupScenario = {
  prompt: string;
  outcome: unknown;
  result: ChatModelRunResult;
  candidate: AgentDashboardCandidate;
  shadowSet: ReadonlySet<string> | undefined;
  registryShadowSet: ReadonlySet<string> | undefined;
  activeAliasCount: number | undefined;
  before: string;
  after: string;
  submissionCount: number;
};

/** The private title written by the real rename confirmation producer. */
export const RENAMED_DASHBOARD_TITLE = "Renamed private dashboard";

/** Runs a persisted rename-card outcome through the real host and add tool. */
export async function runRenameFollowupScenario(mode: "explorer" | "shadowed editor" | "cancelled"): Promise<RenameFollowupScenario> {
  const identity = { workspaceId: `rename-followup-${crypto.randomUUID()}`, userId: "user-1", sessionId: "session-1" };
  const original = { id: "confirmed-dashboard", name: "Original title" };
  const candidate = { ...original, name: RENAMED_DASHBOARD_TITLE };
  vi.mocked(loadWorkspaceDashboardCandidates).mockResolvedValue([candidate, { id: "same-name-other", name: RENAMED_DASHBOARD_TITLE }]);
  const card = AgentDashboardBlock.createEdit({ proposal: { kind: "rename", title: RENAMED_DASHBOARD_TITLE }, candidates: [original] });
  const turn = createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: identity.workspaceId, currentUser: { id: identity.userId }, sessionId: identity.sessionId,
    chatGeneration: 1, pageContext: { app: "data-explorer" },
    apiMessages: [
      ...(mode === "shadowed editor" ? [
        { role: "user", content: "Edit the previous dashboard" },
        { role: "assistant", content: "Added to [dashboard 1]." },
      ] : []),
      { role: "user", content: "Also add a heading to it" },
    ],
    chatPanelDispatch: { setPendingClarification: vi.fn() }, copy: { chartNotBuilt: "No chart" },
  });
  let prompt = "";
  let outcome: unknown;
  const conversation = createAgentConversation({
    turnRef: { current: turn }, datasets: [],
    createDataAgent: (host) => {
      return createPartialDoubleForTest<DataAgent>({ agent: { abort: vi.fn(), state: { messages: [] } }, ask: async (text: string) => {
        prompt = text;
        const line = text.match(/<dashboard_card>[^\n]*<\/dashboard_card>/)?.[0] ?? "";
        const reference = line.match(/\[dashboard \d+\]/)?.[0] ?? "[dashboard 1]";
        const state = createDataAgentRunState();
        const tool = createAddDashboardBlockTool(createPartialDoubleForTest<QueryToolContext>({ host, state }));
        outcome = (await tool.execute("followup", { dashboard: reference, block: { kind: "HeadingBlock", text: "Follow-up" }, summary: "Add heading" })).details.outcome;
        return { text: "Done", state };
      } });
    },
  });
  buildAgentTurnInputs({ conversation, turn, datasets: [], pageContext: turn.pageContext, privacy: "hosted" });
  const shadowSet = conversation.dashboardAliases?.shadowedAliases;
  if (mode === "cancelled") {
    AgentDashboardCardStore.setStatus(identity, card.cardId, { status: "cancelled", operation: "rename", isReported: false });
  } else {
    const status = await confirmAgentDashboardCard({ card, dashboard: original, identity, editor: { activeDashboardId: undefined, editorData: undefined, dispatch: { queuePendingBlock: vi.fn() } } });
    expect(status).toMatchObject({ status: "confirmed", dashboardId: original.id, dashboardName: RENAMED_DASHBOARD_TITLE });
  }
  let editorData = upgradeAvaPageData({ root: { props: { title: RENAMED_DASHBOARD_TITLE } }, content: [] });
  const before = JSON.stringify(editorData);
  const submit = vi.fn(async (input: SubmitDashboardEditOptions) => { editorData = applyDashboardEdit({ data: editorData, edit: input.edit }).data; return "applied" as const; });
  if (mode === "shadowed editor") {
    const route = { dashboardId: candidate.id, epoch: 1 };
    turn.pageContext = { app: "dashboard", dashboard: { ...candidate, tiles: [] } };
    turn.dashboardEditor = createPartialDoubleForTest<NonNullable<DataAgentTurnOptions["dashboardEditor"]>>({ activeDashboardId: candidate.id, route, bridge: { getRoute: () => { return route; }, submit }, getState: () => { return { editorData }; } });
  }
  const result = await askConversationDataAgent({
    conversations: new Map(), turn, createConversation: async () => { return conversation; },
    buildTurnInputs: (current, context) => { return buildAgentTurnInputs({ conversation: current, turn, datasets: [], pageContext: turn.pageContext, privacy: "hosted", isNewConversation: context?.isNew }); },
  });
  return { prompt, outcome, result, candidate, shadowSet,
    registryShadowSet: conversation.dashboardAliases?.shadowedAliases,
    activeAliasCount: conversation.dashboardAliases?.activeByAlias.size,
    before, after: JSON.stringify(editorData), submissionCount: submit.mock.calls.length };
}
