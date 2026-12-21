import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { APIClient } from "@/clients/APIClient";
import {
  createApplyResponseIfCurrent,
  runHostedChatPostTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";

function _makeAdapterOptions(options: {
  submit: ReturnType<typeof vi.fn>;
  route?: { dashboardId?: string; epoch: number };
}) {
  const route = options.route ?? { dashboardId: DASHBOARD_ID, epoch: 1 };
  return createPartialDoubleForTest<CreateChatModelAdapterOptions>({
    lastTurnRef: { current: undefined },
    copyRef: { current: {} as ChatRuntimeCopy },
    parseSqlRef: { current: vi.fn() },
    dashboardEditorStateRef: { current: {} },
    dataExplorerDispatch: {},
    dashboardEditorDispatch: {},
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    dashboardEditBridge: {
      getRoute: () => {
        return route;
      },
      submit: options.submit,
    },
  });
}

const _NOT_STALE = () => {
  return false;
};

const _IDENTITY = <T,>(value: T): T => {
  return value;
};

const _TEST_MESSAGES = [
  Model.make("ChatClientMessage", {
    role: "user",
    content: "Call it SecretClinicTitle",
  }),
];

function _runSingleHostedTurn(options: {
  adapterOptions: CreateChatModelAdapterOptions;
  route: { dashboardId?: string; epoch: number };
}) {
  const pageContext = Model.make("ChatPageContext", {
    app: "dashboards",
    dashboardId: DASHBOARD_ID,
  });
  const applyResponseIfCurrent = createApplyResponseIfCurrent({
    adapterOptions: options.adapterOptions,
    turnMessages: {
      apiMessages: _TEST_MESSAGES,
      localMessages: _TEST_MESSAGES,
      localTokenMessages: _TEST_MESSAGES,
      hostedChatMessages: _TEST_MESSAGES,
      gadgetContext: undefined,
      mentionCount: 0,
      questionLabel: "Call it SecretClinicTitle",
    },
    currentUser: undefined,
    currentPageContext: pageContext,
    workspaceId: "ws-1" as Workspace.Id,
    turnId: "turn-1",
    editorRoute: options.route,
    isGenerationStale: _NOT_STALE,
    finishIfCurrent: _IDENTITY,
  });
  return runHostedChatPostTurn({
    adapterOptions: options.adapterOptions,
    workspaceId: "ws-1" as Workspace.Id,
    hostedChatMessages: _TEST_MESSAGES,
    pageContext,
    turnId: "turn-1",
    editorRoute: options.route,
    sessionKind: "data",
    consentAcks: [],
    isGenerationStale: _NOT_STALE,
    applyResponseIfCurrent,
    runOfflineTurn: vi.fn(),
  });
}

async function _runTurnAndRetry(options: {
  firstResponse: ChatResponse.T;
  submitOutcome: "applied" | "fallback" | "stale";
  editorRoute?: { dashboardId?: string; epoch: number };
}) {
  const postSpy = vi
    .spyOn(APIClient, "post")
    .mockResolvedValueOnce(options.firstResponse as never)
    .mockResolvedValueOnce(
      Model.make("ChatResponse", { assistantText: "Retried." }) as never,
    );
  const submit = vi.fn().mockResolvedValue(options.submitOutcome);
  const route = options.editorRoute ?? { dashboardId: DASHBOARD_ID, epoch: 1 };
  const adapterOptions = _makeAdapterOptions({ submit, route });
  await _runSingleHostedTurn({ adapterOptions, route });
  await _runSingleHostedTurn({ adapterOptions, route });
  const call = postSpy.mock.calls[1]?.[0] as
    | { body?: { retryContext?: unknown } }
    | undefined;
  postSpy.mockRestore();
  return call?.body?.retryContext;
}

describe("chatModelTurnExecutors hosted dashboard retryContext", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends a model-safe rename marker without leaking the bare title or display copy", async () => {
    const retryContext = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "Renamed to SecretClinicTitle",
        dashboardRename: { title: "SecretClinicTitle" },
      }),
      submitOutcome: "applied",
    });

    expect(retryContext).toEqual({
      priorDashboardAction: "rename:applied",
    });
    expect(JSON.stringify(retryContext)).not.toContain("SecretClinicTitle");
  });

  it("records fallback and navigation unavailable outcomes without false previous append", async () => {
    const fallbackRetry = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardBlock: { kind: "HeadingBlock", text: "Notes" },
      }),
      submitOutcome: "fallback",
    });
    expect(fallbackRetry).toEqual({
      priorDashboardAction: "insert:fallback:bottom:HeadingBlock",
    });

    const topInsertRetry = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "Added and saved!",
        dashboardBlock: {
          kind: "HeadingBlock",
          text: "Overview",
          position: "top",
        },
      }),
      submitOutcome: "applied",
    });
    expect(topInsertRetry).toEqual({
      priorDashboardAction: "insert:applied:top:HeadingBlock",
    });
    expect(
      (topInsertRetry as { priorDashboardBlockKind?: string } | undefined)
        ?.priorDashboardBlockKind,
    ).toBeUndefined();

    const rejectedRetry = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardEditRejected: { kind: "rename", reason: "unavailable" },
      }),
      submitOutcome: "applied",
    });
    expect(rejectedRetry).toEqual({
      priorDashboardAction: "rename:unavailable",
    });

    const navRetry = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardRename: { title: "SecretClinicTitle" },
      }),
      submitOutcome: "stale",
      editorRoute: {
        dashboardId: "22222222-2222-4222-8222-222222222222",
        epoch: 2,
      },
    });
    expect(navRetry).toEqual({
      priorDashboardAction: "rename:unavailable",
    });
    expect(JSON.stringify(navRetry)).not.toContain("SecretClinicTitle");
  });

  it("records SQL assumption decline without false previous append", async () => {
    const declinedRetry = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardBlock: {
          kind: "DataViz",
          prompt: "Filtered cases",
          sql: "SELECT COUNT(*) FROM \"d1\" WHERE \"email\" = 'alice@example.com'",
          vizType: "table",
        },
      }),
      submitOutcome: "applied",
    });
    expect(declinedRetry).toEqual({
      priorDashboardAction: "insert:declined:DataViz",
    });
    expect(JSON.stringify(declinedRetry)).not.toContain("alice@example.com");
  });
});
