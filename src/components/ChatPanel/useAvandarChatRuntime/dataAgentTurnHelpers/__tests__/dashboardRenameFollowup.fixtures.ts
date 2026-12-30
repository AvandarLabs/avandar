import { expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadWorkspaceDashboardCandidates } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { buildAgentTurnInputs } from "../buildAgentTurnInputs/buildAgentTurnInputs";
import {
  askRenameFollowup,
  createRenameFollowupConversation,
} from "./dashboardRenameFollowup.agent.fixtures";
import {
  makeFollowupEditor,
  attachFollowupEditor,
} from "./dashboardRenameFollowup.editor.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../dataAgentConversation.types";
import type { RenameFollowupObservations } from "./dashboardRenameFollowup.agent.fixtures";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { ChatModelRunResult } from "@assistant-ui/react";

type RenameMode = "explorer" | "shadowed editor" | "cancelled";
type FollowupSetup = {
  identity: AgentDashboardCardIdentity;
  original: AgentDashboardCandidate;
  candidate: AgentDashboardCandidate;
  card: ReturnType<typeof AgentDashboardBlock.createEdit>;
  turn: DataAgentTurnOptions;
};
type RenameFollowupScenario = RenameFollowupObservations & {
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

function _followupHistory(
  mode: RenameMode,
): DataAgentTurnOptions["apiMessages"] {
  return createPartialDoubleForTest<DataAgentTurnOptions["apiMessages"]>([
    ...(mode === "shadowed editor"
      ? [
          { role: "user", content: "Edit the previous dashboard" },
          { role: "assistant", content: "Added to [dashboard 1]." },
        ]
      : []),
    { role: "user", content: "Also add a heading to it" },
  ]);
}

function _makeFollowupTurn(options: {
  identity: FollowupSetup["identity"];
  mode: RenameMode;
}): DataAgentTurnOptions {
  const { identity, mode } = options;
  return createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: identity.workspaceId,
    currentUser: { id: identity.userId },
    sessionId: identity.sessionId,
    chatGeneration: 1,
    pageContext: { app: "data-explorer" },
    apiMessages: _followupHistory(mode),
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    copy: { chartNotBuilt: "No chart" },
  });
}

function _prepareFollowup(mode: RenameMode): FollowupSetup {
  const identity = {
    workspaceId: `rename-followup-${crypto.randomUUID()}`,
    userId: "user-1",
    sessionId: "session-1",
  };
  const original = { id: "confirmed-dashboard", name: "Original title" };
  const candidate = { ...original, name: RENAMED_DASHBOARD_TITLE };
  vi.mocked(loadWorkspaceDashboardCandidates).mockResolvedValue([
    candidate,
    { id: "same-name-other", name: RENAMED_DASHBOARD_TITLE },
  ]);
  const card = AgentDashboardBlock.createEdit({
    proposal: { kind: "rename", title: RENAMED_DASHBOARD_TITLE },
    candidates: [original],
  });
  return {
    identity,
    original,
    candidate,
    card,
    turn: _makeFollowupTurn({ identity, mode }),
  };
}

async function _confirmFollowup(setup: FollowupSetup): Promise<void> {
  const status = await confirmAgentDashboardCard({
    card: setup.card,
    dashboard: setup.original,
    identity: setup.identity,
    editor: {
      activeDashboardId: undefined,
      editorData: undefined,
      dispatch: { queuePendingBlock: vi.fn() },
    },
  });
  expect(status).toMatchObject({
    status: "confirmed",
    dashboardId: setup.original.id,
    dashboardName: RENAMED_DASHBOARD_TITLE,
  });
}

async function _settleFollowupCard(options: {
  setup: FollowupSetup;
  mode: RenameMode;
}): Promise<void> {
  if (options.mode === "cancelled") {
    AgentDashboardCardStore.setStatus(
      options.setup.identity,
      options.setup.card.cardId,
      {
        status: "cancelled",
        operation: "rename",
        isReported: false,
      },
    );
  } else {
    await _confirmFollowup(options.setup);
  }
}

function _initialFollowupConversation(options: {
  setup: FollowupSetup;
  observations: RenameFollowupObservations;
}): {
  conversation: DataAgentConversation;
  shadowSet: ReadonlySet<string> | undefined;
} {
  const { turn } = options.setup;
  const { observations } = options;
  const conversation = createRenameFollowupConversation({ turn, observations });
  buildAgentTurnInputs({
    conversation,
    turn,
    datasets: [],
    pageContext: turn.pageContext,
    privacy: "hosted",
  });
  const shadowSet = conversation.dashboardAliases?.shadowedAliases;
  return { conversation, shadowSet };
}

type FollowupResultOptions = {
  observations: RenameFollowupObservations;
  result: ChatModelRunResult;
  setup: FollowupSetup;
  conversation: DataAgentConversation;
  editor: ReturnType<typeof makeFollowupEditor>;
  shadowSet: ReadonlySet<string> | undefined;
};

function _followupScenarioResult(
  options: FollowupResultOptions,
): RenameFollowupScenario {
  const { observations, result, setup, conversation, editor, shadowSet } =
    options;
  return {
    ...observations,
    result,
    candidate: setup.candidate,
    shadowSet,
    registryShadowSet: conversation.dashboardAliases?.shadowedAliases,
    activeAliasCount: conversation.dashboardAliases?.activeByAlias.size,
    before: editor.before,
    after: JSON.stringify(editor.read()),
    submissionCount: editor.submit.mock.calls.length,
  };
}

/** Runs a persisted rename-card outcome through the real host and add tool. */
export async function runRenameFollowupScenario(
  mode: RenameMode,
): Promise<RenameFollowupScenario> {
  const setup = _prepareFollowup(mode);
  const { turn } = setup;
  const observations: RenameFollowupObservations = {
    prompt: "",
    outcome: undefined,
  };
  const { conversation, shadowSet } = _initialFollowupConversation({
    setup,
    observations,
  });
  await _settleFollowupCard({ setup, mode });
  const editor = makeFollowupEditor(RENAMED_DASHBOARD_TITLE);
  if (mode === "shadowed editor") {
    attachFollowupEditor({ turn, candidate: setup.candidate, editor });
  }
  const result = await askRenameFollowup({ conversation, turn });
  return _followupScenarioResult({
    observations,
    result,
    setup,
    conversation,
    editor,
    shadowSet,
  });
}
