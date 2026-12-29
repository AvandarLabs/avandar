import { Model } from "@avandar/models";
import { vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { createChatModelAdapter } from "../createChatModelAdapter";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

/** Copy strings passed into test adapters for assertions. */
export const OFFLINE_MODEL_REQUIRED = "Download the offline models first.";
/** Agent access denied available to create chat model adapter tests. */
export const AGENT_ACCESS_DENIED = "Needs Data Explorer access.";
/** Agent unavailable available to create chat model adapter tests. */
export const AGENT_UNAVAILABLE = "Could not answer.";
/** Chart not built available to create chat model adapter tests. */
export const CHART_NOT_BUILT = "Could not build that chart.";

/** Individual case id embedded in legacy view-change history tests. */
export const CASE_INDIVIDUAL_ID = "33333333-3333-4333-8333-333333333333";

/** A view-change line written before case ids were hidden from it. */
export const STORED_CASE_VIEW_LINE =
  "[View changed: app=other; " +
  `route=/acme/individual-manager/c1/${CASE_INDIVIDUAL_ID}; ` +
  "dataset=none; dashboard=none]";

/** Mention test fixtures shared across mention and privacy suites. */
export const DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
  subId: null,
};
/** Dataset token available to create chat model adapter tests. */
export const DATASET_TOKEN = ChatMentionToken.buildToken(DATASET_REF);
/** Dataset context available to create chat model adapter tests. */
export const DATASET_CONTEXT: AgentGadgetContext = {
  kind: "dataset",
  ref: DATASET_REF,
  name: "US deaths",
};

/** Dashboard ref available to create chat model adapter tests. */
export const DASHBOARD_REF: Gadget.Ref = {
  gadgetType: "dashboard",
  gadgetId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
  subId: null,
};
/** Dashboard context available to create chat model adapter tests. */
export const DASHBOARD_CONTEXT: AgentGadgetContext = {
  kind: "dashboard",
  ref: DASHBOARD_REF,
  name: "Weekly outbreak",
  tiles: [],
};

/** Every loaded context, keyed as the loader keys them. */
export const LOADED_CONTEXTS = new Map(
  [DATASET_CONTEXT, DASHBOARD_CONTEXT].map((context) => {
    return [ChatMentionToken.buildRefKey(context.ref), context] as const;
  }),
);

/** Personal dashboard tile fixtures used in privacy leak regression tests. */
export const PERSONAL_TILE_REF: Gadget.Ref = {
  gadgetType: "dashboard_tile",
  gadgetId: "ffffffff-6666-4666-8666-ffffffffffff",
  subId: "block-1",
};
/** Personal tile token available to create chat model adapter tests. */
export const PERSONAL_TILE_TOKEN =
  ChatMentionToken.buildToken(PERSONAL_TILE_REF);
/** Personal tile available to create chat model adapter tests. */
export const PERSONAL_TILE = {
  kind: "dashboard_tile",
  ref: PERSONAL_TILE_REF,
  dashboardName: "Clinic",
  tile: {
    title: "Visits by Jane Doe",
    chartType: "bar",
    sql: `SELECT count(*) FROM t WHERE "patient_name" = 'Jane Doe'`,
  },
} satisfies AgentGadgetContext;

/** Builds a chat model adapter wired with minimal test refs and dispatches. */
export function createTestAdapter(
  app: ChatPageContext.T["app"],
  overrides: Partial<CreateChatModelAdapterOptions> = {},
): ChatModelAdapter {
  const ref = <T>(current: T) => {
    return { current };
  };
  // The adapter reads only these refs and dispatches on the paths under
  // test, so the rest stay empty stand-ins.
  return createChatModelAdapter(
    createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      chatGenerationRef: ref(0),
      lastTurnRef: ref(undefined),
      pageContextRef: ref(Model.make("ChatPageContext", { app })),
      userRef: ref(undefined),
      workspaceIdRef: ref("workspace-1"),
      workspaceRef: ref({ id: "workspace-1" }),
      pathnameRef: ref("/acme/dashboards"),
      dashboardEditorStateRef: ref({}),
      parseSqlRef: ref(vi.fn()),
      copyRef: ref({
        offlineModelRequired: OFFLINE_MODEL_REQUIRED,
        agentAccessDenied: AGENT_ACCESS_DENIED,
        agentUnavailable: AGENT_UNAVAILABLE,
        chartNotBuilt: CHART_NOT_BUILT,
      }),
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      contextTrayRef: ref([]),
      sessionKindRef: ref("data"),
      activeSessionIdRef: ref(undefined),
      ...overrides,
    }),
  );
}

/** Runs a single user question through the given adapter. */
export async function askSimple(
  adapter: ChatModelAdapter,
  question = "How many cases?",
): Promise<unknown> {
  return adapter.run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: question }],
          metadata: {},
        },
      ],
    }),
  );
}

/** Asks with an older case view-change line ahead of the question. */
export async function askAfterStoredCaseView(
  adapter: ChatModelAdapter,
): Promise<unknown> {
  return adapter.run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: STORED_CASE_VIEW_LINE }],
          metadata: { custom: { isViewChange: true } },
        },
        {
          role: "user",
          content: [{ type: "text", text: "How many cases?" }],
          metadata: {},
        },
      ],
    }),
  );
}

/** Asks one user message containing a dataset mention, with `tray` attached. */
export async function askWithMention(
  app: ChatPageContext.T["app"],
  tray: readonly Gadget.Ref[] = [],
  overrides: Partial<CreateChatModelAdapterOptions> = {},
): Promise<unknown> {
  return createTestAdapter(app, {
    contextTrayRef: { current: tray },
    ...overrides,
  }).run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: `Show ${DATASET_TOKEN}` }],
          metadata: {},
        },
      ],
    }),
  );
}

/** Mocks `navigator.onLine` to return the given online status. */
export function setNavigatorOnLine(isOnLine: boolean): void {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnLine);
}

/** Marks every model in the offline bundle as downloaded in the local store. */
export function markOfflineBundleDownloaded(): void {
  LocalChatModel.getModelIdsFromBundle(LocalChatModel.OFFLINE_BUNDLE).forEach(
    LocalChatModelStore.markDownloaded,
  );
}

/** A thread whose middle assistant reply carries `metadata`. */
export function createThreadWithReply(
  metadata: Record<string, unknown>,
): Parameters<ChatModelAdapter["run"]>[0] {
  return createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
    messages: [
      {
        role: "user",
        content: [{ type: "text", text: "Who called?" }],
        metadata: {},
      },
      {
        role: "assistant",
        content: [{ type: "text", text: "jane.doe@example.com called." }],
        metadata,
      },
      {
        role: "user",
        content: [{ type: "text", text: "And in total?" }],
        metadata: {},
      },
    ],
  });
}
