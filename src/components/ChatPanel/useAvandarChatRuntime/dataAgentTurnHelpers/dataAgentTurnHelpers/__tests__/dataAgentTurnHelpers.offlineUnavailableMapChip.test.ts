/**
 * Tests offline map-chip intent preservation when gadget context lookup is
 * unavailable across the real mention-loading and turn-input flow.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createAgentGadgetContextLoader } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader";
import { loadTurnGadgetContext } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/loadTurnGadgetContext";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { makeConversationTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  createHost,
  createLlm,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentGadgetContextLoader } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader";
import type {
  AgentConversationState,
  AgentTurnGadgetContext,
  DataAgentConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  LocalLlm,
  LocalLlmRequest,
} from "@/lib/agent/localModels/LocalLlm";

const clients = vi.hoisted(() => {
  return {
    dashboard: { getById: vi.fn() },
    dataset: { getById: vi.fn() },
    map: { getById: vi.fn() },
  };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return { DashboardClient: clients.dashboard };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: clients.dataset };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: clients.map };
});
vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
vi.mock(
  "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets",
  () => {
    return { profileOfflineDatasets: vi.fn().mockResolvedValue([]) };
  },
);
vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  () => {
    return { findQuestionValues: vi.fn().mockResolvedValue([]) };
  },
);

const WORKSPACE_ID = "ws-1" as Workspace.Id;
const OTHER_WORKSPACE_ID = "ws-2";
const ORIGINS_MAP_ID = "33333333-3333-4333-8333-333333333333";
const BUDGET_DASH_ID = "22222222-2222-4222-8222-222222222222";
const SECRET_DASH_ID = "99999999-9999-4999-8999-999999999999";
const COUNTY_MAP_DATASET: DataAgentDataset = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "County Map.csv",
  columns: [
    { name: "county", dataType: "varchar" },
    { name: "total", dataType: "bigint" },
  ],
};

const ORIGINS_MAP_REF: Gadget.Ref = {
  gadgetType: "map",
  gadgetId: ORIGINS_MAP_ID,
  subId: null,
};
const SECRET_DASH_REF: Gadget.Ref = {
  gadgetType: "dashboard",
  gadgetId: SECRET_DASH_ID,
  subId: null,
};
const ORIGINS_MAP_CHIP = ChatMentionToken.buildToken(ORIGINS_MAP_REF);
const BUDGET_DASH_CHIP = ChatMentionToken.buildToken({
  gadgetType: "dashboard",
  gadgetId: BUDGET_DASH_ID,
  subId: null,
});
const BUDGET_PAGE: AgentPageContext = {
  app: "dashboard",
  dashboard: { id: BUDGET_DASH_ID, name: "Budget", tiles: [] },
};
const BUDGET_ROW = {
  id: BUDGET_DASH_ID,
  workspaceId: WORKSPACE_ID,
  name: "Budget",
  config: { root: { props: { title: "Budget" } }, content: [] },
};

function _schemaActions(request: LocalLlmRequest | undefined): {
  reply: boolean;
  runQuery: boolean;
  addBlock: boolean;
} {
  const schema = JSON.stringify(request?.jsonSchema ?? {});
  return {
    reply: schema.includes('"reply"'),
    runQuery: schema.includes('"run_query"'),
    addBlock: schema.includes('"add_dashboard_block"'),
  };
}

function _expectUnavailable(options: {
  gadgetContext: AgentTurnGadgetContext | undefined;
  ref: Gadget.Ref;
}): void {
  const key = ChatMentionToken.buildRefKey(options.ref);
  expect(options.gadgetContext?.contexts?.get(key)).toEqual({
    kind: "unavailable",
    ref: options.ref,
  });
}

function _summarizeRequests(requests: readonly LocalLlmRequest[]) {
  const answer = requests.find((request) => {
    return request.modelId === "answer-model";
  });
  const promptText = requests
    .flatMap((request) => {
      return request.messages.map((message) => {
        return message.content;
      });
    })
    .join("\n");
  return { answer, promptText };
}

function _makeOfflineConv(options: {
  turnRef: AgentConversationState["turnRef"];
  llm: LocalLlm;
  addDashboardBlock: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  const datasets = [COUNTY_MAP_DATASET];
  return {
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
    datasets,
    dataAgent: createOfflineDataAgent({
      datasets,
      host: createHost({
        checkQuery: vi.fn().mockResolvedValue({
          kind: "rows",
          columns: [
            { name: "county", type: "VARCHAR" },
            { name: "total", type: "INTEGER" },
          ],
          rowCount: 2,
        }),
        addDashboardBlock: options.addDashboardBlock,
      }),
      llm: options.llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-22",
      workspaceSlug: "acme",
    }),
  };
}

async function _runOfflineTurn(options: {
  thread: readonly string[];
  stub?: { llm: LocalLlm; requests: readonly LocalLlmRequest[] };
  loader?: AgentGadgetContextLoader;
  pageContext?: AgentPageContext;
}) {
  const stub = options.stub ?? createLlm(['{"action":"reply","text":"Ok."}']);
  const addDashboardBlock = vi.fn().mockResolvedValue({
    kind: "card_shown" as const,
    dashboardName: "Budget",
  });
  const baseTurn = makeConversationTurn(options.thread, 0);
  const gadgetContext = await loadTurnGadgetContext({
    apiMessages: baseTurn.apiMessages,
    attachedRefs: [],
    loader: options.loader ?? createAgentGadgetContextLoader(WORKSPACE_ID),
  });
  const turn = { ...baseTurn, isOffline: true, gadgetContext };
  await askConversationDataAgent({
    conversations: new Map(),
    turn,
    buildTurnInputs: (conversation) => {
      return buildAgentTurnInputs({
        conversation,
        datasets: conversation.datasets,
        pageContext: options.pageContext,
        turn,
        privacy: "device",
      });
    },
    createConversation: vi.fn(async (turnRef) => {
      return _makeOfflineConv({ turnRef, llm: stub.llm, addDashboardBlock });
    }),
  });
  return {
    gadgetContext,
    addDashboardBlock,
    ..._summarizeRequests(stub.requests),
  };
}

function _expectReconnectOnly(options: {
  run: Awaited<ReturnType<typeof _runOfflineTurn>>;
  redacted?: readonly string[];
  unavailableRef?: Gadget.Ref;
}): void {
  const { run, redacted = ["Origins", ORIGINS_MAP_ID, "@{map:"] } = options;
  if (options.unavailableRef) {
    _expectUnavailable({
      gadgetContext: run.gadgetContext,
      ref: options.unavailableRef,
    });
  }
  expect(_schemaActions(run.answer)).toMatchObject({
    reply: true,
    addBlock: false,
  });
  expect(run.addDashboardBlock).not.toHaveBeenCalled();
  expect(findQuestionValues).not.toHaveBeenCalled();
  expect(run.answer?.messages[0]?.content).toContain("OFFLINE MAPS");
  redacted.forEach((secret) => {
    expect(run.promptText).not.toContain(secret);
  });
}

describe("offline map-chip intent with unavailable gadget lookup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clients.dashboard.getById.mockResolvedValue(undefined);
    clients.dataset.getById.mockResolvedValue(undefined);
    clients.map.getById.mockResolvedValue(undefined);
  });

  it("allows reconnect reply without dashboard action or value matching when direct map lookup fails", async () => {
    clients.map.getById.mockRejectedValue(new Error("Failed to fetch"));
    const run = await _runOfflineTurn({
      thread: [`Add ${ORIGINS_MAP_CHIP} to the Budget dashboard`],
      pageContext: BUDGET_PAGE,
    });
    _expectReconnectOnly({ run, unavailableRef: ORIGINS_MAP_REF });
    expect(run.promptText).toContain('@"an unavailable map"');
    expect(run.promptText).toContain("An unavailable map. You cannot see it.");
  });

  it("hides restricted details on cross-workspace or whole-loader failure while keeping reconnect guidance", async () => {
    clients.map.getById.mockResolvedValue({
      id: ORIGINS_MAP_ID,
      workspaceId: OTHER_WORKSPACE_ID,
      name: "Secret Origins",
      config: { layers: [{ name: "Restricted Layer", source: {} }] },
    });
    const crossRun = await _runOfflineTurn({
      thread: [`Add ${ORIGINS_MAP_CHIP} to the Budget dashboard`],
      pageContext: BUDGET_PAGE,
    });
    _expectReconnectOnly({
      run: crossRun,
      unavailableRef: ORIGINS_MAP_REF,
      redacted: [
        "Secret Origins",
        "Restricted Layer",
        ORIGINS_MAP_ID,
        "@{map:",
      ],
    });

    vi.mocked(findQuestionValues).mockClear();
    const failedRun = await _runOfflineTurn({
      thread: [`Add ${ORIGINS_MAP_CHIP} to the Budget dashboard`],
      pageContext: BUDGET_PAGE,
      loader: { load: vi.fn().mockRejectedValue(new Error("Offline")) },
    });
    expect(failedRun.gadgetContext).toEqual({
      attachedRefs: [],
      contexts: undefined,
    });
    _expectReconnectOnly({ run: failedRun });
    expect(failedRun.promptText).toContain('@"an unavailable map"');
  });

  it("allows reconnect reply without dashboard action or value matching for restored online map history", async () => {
    clients.map.getById.mockRejectedValue(new Error("Network error"));
    clients.dashboard.getById.mockResolvedValue(BUDGET_ROW);
    const namedRun = await _runOfflineTurn({
      thread: [
        `Show ${ORIGINS_MAP_CHIP}`,
        "Showing the map.",
        "Add it to the Budget dashboard",
      ],
      pageContext: BUDGET_PAGE,
    });
    _expectReconnectOnly({ run: namedRun, unavailableRef: ORIGINS_MAP_REF });
    expect(namedRun.promptText).toContain('User: Show @"an unavailable map"');

    // Resolved dashboard chip destination after unavailable restored map.
    vi.mocked(findQuestionValues).mockClear();
    const chipRun = await _runOfflineTurn({
      thread: [
        `Show ${ORIGINS_MAP_CHIP}`,
        "Showing the map.",
        `Add it to ${BUDGET_DASH_CHIP}`,
      ],
    });
    _expectReconnectOnly({ run: chipRun });
  });

  it("keeps normal chart dashboard actions and unresolved dashboard controls intact", async () => {
    clients.map.getById.mockRejectedValue(new Error("Network error"));
    clients.dataset.getById.mockRejectedValue(new Error("Network error"));
    clients.dashboard.getById.mockResolvedValue(BUDGET_ROW);
    const chartRun = await _runOfflineTurn({
      thread: [
        `Show ${ORIGINS_MAP_CHIP}`,
        "Reconnect to discover or add saved maps.",
        `Make a bar chart from ${ChatMentionToken.buildToken({ gadgetType: "dataset", gadgetId: COUNTY_MAP_DATASET.id, subId: null })}`,
        "Here is the bar chart.",
        `Add it to ${BUDGET_DASH_CHIP}`,
      ],
      pageContext: BUDGET_PAGE,
      stub: createLlm([
        '{"action":"add_dashboard_block","args":{"dashboard":"Budget","block":{"kind":"DataViz","prompt":"Counts","vizType":"bar","sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\""},"summary":"Added."}}',
      ]),
    });
    expect(_schemaActions(chartRun.answer)).toMatchObject({
      reply: false,
      addBlock: true,
    });
    expect(chartRun.addDashboardBlock).toHaveBeenCalledTimes(1);

    vi.mocked(findQuestionValues).mockClear();
    clients.dashboard.getById.mockResolvedValue({
      ...BUDGET_ROW,
      id: SECRET_DASH_ID,
      workspaceId: OTHER_WORKSPACE_ID,
      name: "Secret Budget",
    });
    const unresolvedRun = await _runOfflineTurn({
      thread: [
        `Show ${ORIGINS_MAP_CHIP}`,
        "Showing the map.",
        `Add it to ${ChatMentionToken.buildToken(SECRET_DASH_REF)}`,
      ],
      stub: createLlm([
        '{"route":"data"}',
        '{"action":"run_query","args":{"sql":"SELECT COUNT(*) FROM \\"t0\\"","summary":"Counted."}}',
        '{"action":"reply","text":"Done."}',
      ]),
    });
    _expectUnavailable({
      gadgetContext: unresolvedRun.gadgetContext,
      ref: SECRET_DASH_REF,
    });
    expect(_schemaActions(unresolvedRun.answer)).toEqual({
      reply: false,
      runQuery: true,
      addBlock: false,
    });
    expect(unresolvedRun.addDashboardBlock).not.toHaveBeenCalled();
    expect(findQuestionValues).toHaveBeenCalledTimes(1);
    [
      "Secret Budget",
      SECRET_DASH_ID,
      ORIGINS_MAP_ID,
      "@{dashboard:",
      "@{map:",
    ].forEach((secret) => {
      expect(unresolvedRun.promptText).not.toContain(secret);
    });
  });
});
