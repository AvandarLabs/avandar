import { Model } from "@avandar/models";
import { identity } from "@avandar/utils";
import { expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { APIClient } from "@/clients/APIClient";
import { createApplyResponseIfCurrent } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/chatModelTurnExecutors";
import { runHostedChatPostTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/runHostedChatPostTurn";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ChatModelRunResult } from "@assistant-ui/react";

type EditorRoute = { dashboardId?: string; epoch: number };

/** Id of the dashboard open in the page context of every test turn. */
export const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";

/**
 * Builds adapter options whose editor bridge reports `route`, or the first
 * route of `DASHBOARD_ID`, and forwards edits to `submit`.
 */
export function makeAdapterOptions(options: {
  submit: ReturnType<typeof vi.fn>;
  route?: EditorRoute;
}): CreateChatModelAdapterOptions {
  const route = options.route ?? { dashboardId: DASHBOARD_ID, epoch: 1 };
  return createPartialDoubleForTest<CreateChatModelAdapterOptions>({
    lastTurnRef: { current: undefined },
    workspaceIdRef: { current: "ws-1" },
    copyRef: {
      current: {
        formatDashboardBlockAdded: () => {
          return "Added the block to your dashboard.";
        },
      },
    },
    parseSqlRef: { current: vi.fn() },
    dashboardEditorStateRef: { current: {} },
    dataExplorerDispatch: {
      setRawSql: vi.fn(),
      setNlPrompt: vi.fn(),
      applySqlMapping: vi.fn(),
      applyChatQueryViz: vi.fn(),
    },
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

function _isNeverStale(): boolean {
  return false;
}

/** The single user message asking to rename the dashboard. */
export const TEST_MESSAGES = [
  Model.make("ChatClientMessage", {
    role: "user",
    content: "Call it SecretClinicTitle",
  }),
];

const _TURN_MESSAGES = {
  apiMessages: TEST_MESSAGES,
  localMessages: TEST_MESSAGES,
  localTokenMessages: TEST_MESSAGES,
  hostedChatMessages: TEST_MESSAGES,
  gadgetContext: undefined,
  mentionCount: 0,
  questionLabel: "Call it SecretClinicTitle",
};

/** Runs one current hosted turn on the `DASHBOARD_ID` page. */
export function runSingleHostedTurn(options: {
  adapterOptions: CreateChatModelAdapterOptions;
  route: EditorRoute;
}): Promise<ChatModelRunResult> {
  const pageContext = Model.make("ChatPageContext", {
    app: "dashboards",
    dashboardId: DASHBOARD_ID,
  });
  const applyResponseIfCurrent = createApplyResponseIfCurrent({
    adapterOptions: options.adapterOptions,
    turnMessages: _TURN_MESSAGES,
    currentUser: undefined,
    currentPageContext: pageContext,
    workspaceId: "ws-1" as Workspace.Id,
    turnId: "turn-1",
    editorRoute: options.route,
    isGenerationStale: _isNeverStale,
    finishIfCurrent: identity,
  });
  return runHostedChatPostTurn({
    adapterOptions: options.adapterOptions,
    workspaceId: "ws-1" as Workspace.Id,
    hostedChatMessages: TEST_MESSAGES,
    pageContext,
    turnId: "turn-1",
    editorRoute: options.route,
    dashboardEditorState:
      options.adapterOptions.dashboardEditorStateRef.current,
    allocateDashboardToken: () => {
      return "anchor-1";
    },
    sessionKind: "data",
    consentAcks: [],
    isGenerationStale: _isNeverStale,
    applyResponseIfCurrent,
    runOfflineTurn: vi.fn(),
  });
}

/**
 * Runs a hosted turn answered with `firstResponse`, then a second turn with
 * the same adapter. Returns the first result and the retry context sent with
 * the second request.
 */
export async function runTurnAndRetry(options: {
  firstResponse: ChatResponse.T;
  submitOutcome: "applied" | "fallback" | "stale";
  editorRoute?: EditorRoute;
}): Promise<{ firstResult: ChatModelRunResult; retryContext: unknown }> {
  const postSpy = vi
    .spyOn(APIClient, "post")
    .mockResolvedValueOnce(options.firstResponse as never)
    .mockResolvedValueOnce(
      Model.make("ChatResponse", { assistantText: "Retried." }) as never,
    );
  const submit = vi.fn().mockResolvedValue(options.submitOutcome);
  const route = options.editorRoute ?? { dashboardId: DASHBOARD_ID, epoch: 1 };
  const adapterOptions = makeAdapterOptions({ submit, route });
  const firstResult = await runSingleHostedTurn({ adapterOptions, route });
  expect(postSpy).toHaveBeenCalledTimes(1);
  await runSingleHostedTurn({ adapterOptions, route });
  const call = postSpy.mock.calls[1]?.[0] as
    | { body?: { retryContext?: unknown } }
    | undefined;
  postSpy.mockRestore();
  return { firstResult, retryContext: call?.body?.retryContext };
}
