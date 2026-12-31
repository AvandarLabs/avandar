import { vi } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { prepareTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { runDataAgentTurn } from "../runDataAgentTurn";
import { makeAliasEditor } from "./runDataAgentTurn.aliasHistory.editor.fixtures";
import {
  DATASET_A,
  DASHBOARD_ID,
  makeAgentPage,
  makeDataAgentTurn,
} from "./runDataAgentTurn.fixtures";
import {
  askMock,
  createAgentPageContextMock,
  createDataAgentMock,
  getAllDatasetsMock,
} from "./runDataAgentTurn.mentions.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StoredChatThread } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type {
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

type MakeAliasHistoryHarnessOptions = {
  pageName?: string;
  history?: boolean;
  earlierUser?: string;
  earlierAssistant?: string;
  displayAssistant?: string;
  candidates?: AgentDashboardCandidate[];
  storedThread?: StoredChatThread;
};
type AliasRunOptions = {
  continueThread?: boolean;
  requested?: string;
  signal?: AbortSignal;
  gadgetContext?: DataAgentTurnOptions["gadgetContext"];
  afterTool?: () => void;
};
type AliasModelScript = (host: DataAgentHost) => Promise<{ text: string }>;
type AliasScriptState = {
  prompts: string[];
  outcomes: string[];
  requested: string;
  modelScript?: AliasModelScript;
  afterTool?: (() => void) | undefined;
};
type AliasTurnState = {
  workspaceId: Workspace.Id;
  history: ThreadMessageLike[];
  lastStored: ThreadMessageLike[];
  editor: ReturnType<typeof makeAliasEditor>["editor"];
};
type AliasHistoryHarness = Pick<
  ReturnType<typeof makeAliasEditor>,
  "initial" | "submit" | "read"
> & {
  prompts: string[];
  outcomes: string[];
  setModelScript: (script: AliasModelScript) => void;
  run: (
    question: string,
    options?: AliasRunOptions,
  ) => Promise<ChatModelRunResult>;
};

function _storedAliasHistory(
  options: MakeAliasHistoryHarnessOptions,
): ThreadMessageLike[] {
  if (options.storedThread) {
    return options.storedThread.messages;
  }
  if (options.history === false) {
    return [];
  }
  return [
    {
      role: "user",
      content: [
        {
          type: "text",
          text: options.earlierUser ?? "Inspect the previous dashboard",
        },
      ],
    },
    {
      role: "assistant",
      content: [
        {
          type: "text",
          text: options.displayAssistant ?? "Earlier dashboard edited.",
        },
      ],
      ...(options.displayAssistant === undefined
        ? {
            metadata: HostedAnswerText.toMetadata(
              options.earlierAssistant ?? "Added to [dashboard 1].",
            ),
          }
        : {}),
    },
  ];
}

function _installAliasContext(options: {
  name: string;
  candidates?: AgentDashboardCandidate[];
}): void {
  getAllDatasetsMock.mockResolvedValue([DATASET_A]);
  createAgentPageContextMock.mockResolvedValue({
    app: "dashboard",
    dashboard: { id: DASHBOARD_ID, name: options.name, tiles: [] },
  });
  vi.mocked(AgentDashboards.loadWorkspaceDashboardCandidates).mockResolvedValue(
    options.candidates ?? [{ id: DASHBOARD_ID, name: options.name }],
  );
}

async function _executeAliasTool(options: {
  host: DataAgentHost;
  script: AliasScriptState;
}): Promise<{
  text: string;
  state: ReturnType<typeof createDataAgentRunState>;
}> {
  const state = createDataAgentRunState();
  const tool = createAddDashboardBlockTool({
    context: createPartialDoubleForTest<QueryToolContext>({
      host: options.host,
      state,
    }),
  });
  const result = await tool.execute("adversarial-alias", {
    dashboard: options.script.requested,
    block: { kind: "HeadingBlock", text: "Notes" },
    summary: "Add notes",
  });
  options.script.outcomes.push(String(result.details.outcome));
  options.script.afterTool?.();
  return { text: "Done.", state };
}

function _installAliasModel(script: AliasScriptState): void {
  createDataAgentMock.mockImplementation(() => {
    return { agent: { abort: vi.fn(), state: { messages: [] } }, ask: askMock };
  });
  askMock.mockImplementation(async ({ message }: { message: string }) => {
    script.prompts.push(message);
    const host = createDataAgentMock.mock.calls.at(-1)![0]
      .host as DataAgentHost;
    return script.modelScript
      ? script.modelScript(host)
      : _executeAliasTool({ host, script });
  });
}

function _storeAliasQuestion(options: {
  state: AliasTurnState;
  question: string;
  turnOptions: AliasRunOptions;
}): ThreadMessages {
  const { state, question, turnOptions } = options;
  const previous = turnOptions.continueThread
    ? [
        ...state.lastStored,
        {
          role: "assistant" as const,
          content: [{ type: "text" as const, text: "Done." }],
        },
      ]
    : state.history;
  state.lastStored = [
    ...previous,
    { role: "user", content: [{ type: "text", text: question }] },
  ];
  return createPartialDoubleForTest<ThreadMessages>(
    JSON.parse(JSON.stringify(state.lastStored)),
  );
}

async function _runAliasTurn(options: {
  state: AliasTurnState;
  script: AliasScriptState;
  question: string;
  turnOptions: AliasRunOptions;
}): Promise<ChatModelRunResult> {
  const { state, script, question, turnOptions } = options;
  script.requested = turnOptions.requested ?? "[dashboard 1]";
  script.afterTool = turnOptions.afterTool;
  const messages = _storeAliasQuestion({ state, question, turnOptions });
  const prepared = await prepareTurnMessages({
    messages,
    attachedRefs: [],
    workspaceId: state.workspaceId,
    isAgentTurn: true,
  });
  return runDataAgentTurn(
    {
      ...makeDataAgentTurn(state.workspaceId, "unused"),
      apiMessages: prepared.apiMessages,
      gadgetContext: turnOptions.gadgetContext,
      dashboardEditor: state.editor,
      abortSignal: turnOptions.signal,
    },
    makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
  );
}

function _aliasHarnessControls(options: {
  editor: ReturnType<typeof makeAliasEditor>;
  state: AliasTurnState;
  script: AliasScriptState;
}): AliasHistoryHarness {
  const { editor, state, script } = options;
  return {
    initial: editor.initial,
    submit: editor.submit,
    read: editor.read,
    prompts: script.prompts,
    outcomes: script.outcomes,
    setModelScript: (modelScript: AliasModelScript): void => {
      script.modelScript = modelScript;
    },
    run: (question, turnOptions = {}): Promise<ChatModelRunResult> => {
      return _runAliasTurn({ state, script, question, turnOptions });
    },
  };
}

/**
 * Builds a harness that runs hosted turns over stored chat history while a
 * dashboard is open in an in-memory editor, recording prompts, tool outcomes,
 * and edits. Use it to check how dashboard aliases in history are treated, for
 * example that an alias from an earlier exchange cannot edit the open
 * dashboard.
 */
export function makeAliasHistoryHarness(
  options: MakeAliasHistoryHarnessOptions,
): AliasHistoryHarness {
  const name = options.pageName ?? "Current dashboard";
  const editor = makeAliasEditor(name);
  const history = _storedAliasHistory(options);
  const state: AliasTurnState = {
    workspaceId:
      `workspace-alias-history-${crypto.randomUUID()}` as Workspace.Id,
    editor: editor.editor,
    history,
    lastStored: history,
  };
  const script: AliasScriptState = {
    prompts: [],
    outcomes: [],
    requested: "[dashboard 1]",
  };
  _installAliasContext({ name, candidates: options.candidates });
  _installAliasModel(script);
  return _aliasHarnessControls({ editor, state, script });
}
