import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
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

const sendOpenRouterRequestMock = vi.fn();
vi.mock("@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts", () => ({ sendOpenRouterRequest: (...args: unknown[]) => sendOpenRouterRequestMock(...args) }));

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
    dataExplorerDispatch: { setRawSql: vi.fn(), setNlPrompt: vi.fn(), applySqlMapping: vi.fn(), applyChatQueryViz: vi.fn() },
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
    dashboardEditorState: options.adapterOptions.dashboardEditorStateRef.current,
    allocateDashboardToken: () => "anchor-1",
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
  const firstResult = await _runSingleHostedTurn({ adapterOptions, route });
  expect(postSpy).toHaveBeenCalledTimes(1);
  await _runSingleHostedTurn({ adapterOptions, route });
  const call = postSpy.mock.calls[1]?.[0] as
    | { body?: { retryContext?: unknown } }
    | undefined;
  postSpy.mockRestore();
  return { firstResult, retryContext: call?.body?.retryContext };
}

describe("chatModelTurnExecutors hosted dashboard retryContext", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps mixed SQL and rename out of visible text and retry context", async () => {
    sendOpenRouterRequestMock.mockReset().mockResolvedValueOnce({ text: "Counted and renamed dashboard", message: { tool_calls: [
      { function: { name: "generateSql", arguments: JSON.stringify({ sql: "SELECT 1", summary: "Counted and renamed dashboard" }) } },
      { function: { name: "renameDashboard", arguments: JSON.stringify({ title: "New" }) } },
    ] }, usage: OpenRouterUsage.empty });
    const turn = await runChatTurn({ messages: _TEST_MESSAGES, context: Model.make("ChatPageContext", { app: "dashboards", dashboardId: DASHBOARD_ID }), model: "test", retryContext: undefined, schema: { datasets: [], columns: [], concepts: [], conceptAttributes: [], conceptStatuses: [] }, apiKey: "test", referer: "https://test.local" });
    expect(turn.attemptCount).toBe(1);
    expect(sendOpenRouterRequestMock).toHaveBeenCalledTimes(1);
    const { firstResult, retryContext } = await _runTurnAndRetry({ firstResponse: turn.result, submitOutcome: "applied" });
    expect(JSON.stringify(firstResult.content)).not.toMatch(/renamed/i);
    expect(JSON.stringify(retryContext)).not.toMatch(/rename/i);
  });

  it.each([true, false])("preserves missing-anchor fallback without bridge, queuePendingEdit=%s", async (hasEdit) => {
    const queuePendingEdit = vi.fn();
    const queuePendingBlock = vi.fn();
    const adapterOptions = _makeAdapterOptions({ submit: vi.fn() });
    adapterOptions.dashboardEditBridge = undefined;
    adapterOptions.dashboardEditorDispatch = { queuePendingBlock, ...(hasEdit ? { queuePendingEdit } : {}) } as never;
    adapterOptions.dashboardEditorStateRef.current = { activeDashboardId: DASHBOARD_ID, editorData: upgradeAvaPageData({ root: { props: { title: "Dashboard" } }, content: [{ type: "HeadingBlock", props: { id: "existing", text: "Existing", level: 2, align: "left" } }] }) } as never;
    const post = vi.spyOn(APIClient, "post").mockResolvedValueOnce(Model.make("ChatResponse", { assistantText: "", dashboardBlock: { kind: "HeadingBlock", text: "New", position: { after: "missing" } } }) as never).mockResolvedValueOnce(Model.make("ChatResponse", { assistantText: "Retried" }) as never);
    const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
    const result = await _runSingleHostedTurn({ adapterOptions, route });
    expect(result.content?.[0]).toMatchObject({ text: expect.stringContaining("Could not find that position") });
    await _runSingleHostedTurn({ adapterOptions, route });
    const body = post.mock.calls[1]?.[0] as { body?: { retryContext?: unknown } };
    expect(body.body?.retryContext).toEqual({ priorDashboardAction: "insert:fallback:bottom:HeadingBlock" });
    expect(hasEdit ? queuePendingEdit : queuePendingBlock).toHaveBeenCalledOnce();
  });

  it("keeps valid relative placement in non-bridge retry context", async () => {
    const queuePendingEdit = vi.fn();
    const adapterOptions = _makeAdapterOptions({ submit: vi.fn() });
    adapterOptions.dashboardEditBridge = undefined;
    adapterOptions.dashboardEditorDispatch = { queuePendingEdit, queuePendingBlock: vi.fn() } as never;
    adapterOptions.dashboardEditorStateRef.current = { activeDashboardId: DASHBOARD_ID, editorData: upgradeAvaPageData({ root: { props: { title: "Dashboard" } }, content: [{ type: "HeadingBlock", props: { id: "existing", text: "Existing", level: 2, align: "left" } }] }) } as never;
    const post = vi.spyOn(APIClient, "post").mockResolvedValueOnce(Model.make("ChatResponse", { assistantText: "", dashboardBlock: { kind: "HeadingBlock", text: "New", position: { after: "anchor-1" } } }) as never).mockResolvedValueOnce(Model.make("ChatResponse", { assistantText: "Retried" }) as never);
    const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
    const result = await _runSingleHostedTurn({ adapterOptions, route });
    expect(result.content?.[0]).toMatchObject({ text: expect.stringContaining("Added the block") });
    await _runSingleHostedTurn({ adapterOptions, route });
    const body = post.mock.calls[1]?.[0] as { body?: { retryContext?: unknown } };
    expect(body.body?.retryContext).toEqual({ priorDashboardAction: "insert:applied:relative:HeadingBlock" });
    expect(queuePendingEdit).toHaveBeenCalledOnce();
  });

  it("sends a model-safe rename marker without leaking the bare title or display copy", async () => {
    const { firstResult, retryContext } = await _runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "Renamed to SecretClinicTitle",
        dashboardRename: { title: "SecretClinicTitle" },
      }),
      submitOutcome: "applied",
    });

    expect(firstResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("SecretClinicTitle"),
    });
    expect(retryContext).toEqual({
      priorDashboardAction: "rename:applied",
    });
    expect(JSON.stringify(retryContext)).not.toContain("SecretClinicTitle");
  });

  it("records fallback, top insert, rejected unavailable/invalid, and navigation outcomes with verified user copy", async () => {
    const { firstResult: fallbackResult, retryContext: fallbackRetry } =
      await _runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "",
          dashboardBlock: { kind: "HeadingBlock", text: "Notes" },
        }),
        submitOutcome: "fallback",
      });
    expect(fallbackResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("bottom of your dashboard"),
    });
    expect(fallbackRetry).toEqual({
      priorDashboardAction: "insert:fallback:bottom:HeadingBlock",
    });

    const { firstResult: topResult, retryContext: topInsertRetry } =
      await _runTurnAndRetry({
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
    expect(topResult.content?.[0]).toEqual({
      type: "text",
      text: "Added the block to your dashboard. Remember to Save your changes.",
    });
    expect(topInsertRetry).toEqual({
      priorDashboardAction: "insert:applied:top:HeadingBlock",
    });
    expect(
      (topInsertRetry as { priorDashboardBlockKind?: string } | undefined)
        ?.priorDashboardBlockKind,
    ).toBeUndefined();

    const { firstResult: unavailResult, retryContext: rejectedUnavail } =
      await _runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "",
          dashboardEditRejected: { kind: "rename", reason: "unavailable" },
        }),
        submitOutcome: "applied",
      });
    expect(unavailResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("no longer available"),
    });
    expect(rejectedUnavail).toEqual({
      priorDashboardAction: "rename:unavailable",
    });

    const { firstResult: invalidResult, retryContext: rejectedInvalid } =
      await _runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "",
          dashboardEditRejected: { kind: "insert", reason: "invalid" },
        }),
        submitOutcome: "applied",
      });
    expect(invalidResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Could not add the block"),
    });
    expect(rejectedInvalid).toEqual({
      priorDashboardAction: "insert:failed",
    });

    const { retryContext: navRetry } = await _runTurnAndRetry({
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

  it("records SQL assumption decline without false previous append and rejects unsupported non-bridge positioned inserts", async () => {
    const { retryContext: declinedRetry } = await _runTurnAndRetry({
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

    // Non-bridge top insert without queuePendingEdit must fail cleanly.
    const queuePendingBlock = vi.fn();
    const nonBridgeAdapter =
      createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      lastTurnRef: { current: undefined },
      copyRef: { current: {} as ChatRuntimeCopy },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: { current: {} },
      dataExplorerDispatch: {},
      dashboardEditorDispatch: { queuePendingBlock },
      chatPanelDispatch: { setPendingClarification: vi.fn() },
    });
    const postSpy = vi.spyOn(APIClient, "post").mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Added at top!",
        dashboardBlock: {
          kind: "HeadingBlock",
          text: "Top",
          position: "top",
        },
      }) as never,
    );
    const nonBridgeResult = await _runSingleHostedTurn({
      adapterOptions: nonBridgeAdapter,
      route: { dashboardId: DASHBOARD_ID, epoch: 1 },
    });
    postSpy.mockRestore();
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(nonBridgeResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Could not add the block"),
    });
  });
});
