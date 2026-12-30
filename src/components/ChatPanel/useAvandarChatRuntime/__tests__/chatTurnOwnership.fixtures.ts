import { Model } from "@avandar/models";
import { expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createTestAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import { makeOuterAgentRecorder } from "./chatTurnOwnership.agent.fixtures";
import { makeOuterEditor } from "./chatTurnOwnership.editor.fixtures";
import { outerEntry } from "./chatTurnOwnership.setup";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { DataAgentTurnOptions } from "../dataAgentTurnHelpers/dataAgentConversation.types";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";
import type { Mock } from "vitest";

type OuterRefs = {
  workspaceId: string;
  pathnameRef: { current: string };
  contextTrayRef: { current: readonly Gadget.Ref[] };
  sessionKindRef: CreateChatModelAdapterOptions["sessionKindRef"];
  lastTurnRef: CreateChatModelAdapterOptions["lastTurnRef"];
  pageContextRef: CreateChatModelAdapterOptions["pageContextRef"];
  titleMaskRef: NonNullable<CreateChatModelAdapterOptions["titleMaskRef"]>;
};
type OuterAdapterOptions = {
  refs: OuterRefs;
  editor: ReturnType<typeof makeOuterEditor>;
  dispatch: {
    setPendingClarification: Mock<
      DataAgentTurnOptions["chatPanelDispatch"]["setPendingClarification"]
    >;
  };
};
type OuterEntryHarness = OuterRefs &
  Pick<ReturnType<typeof makeOuterEditor>, "initial" | "submit" | "read"> &
  Pick<
    ReturnType<typeof makeOuterAgentRecorder>,
    "payloads" | "replies" | "agents" | "setModel" | "holdAsksUntil"
  > & {
    dispatch: OuterAdapterOptions["dispatch"];
    /** The adapter itself, for a suite that mounts a real chat thread. */
    adapter: ChatModelAdapter;
    runMessages: (messages: ThreadMessages) => Promise<ChatModelRunResult>;
    run: (
      question: string,
      history?: readonly string[],
    ) => Promise<ChatModelRunResult>;
  };

function _outerEditorBindings(
  editor: ReturnType<typeof makeOuterEditor>,
): Pick<
  CreateChatModelAdapterOptions,
  "dashboardEditorStateRef" | "dashboardEditBridge"
> {
  return createPartialDoubleForTest<
    Pick<
      CreateChatModelAdapterOptions,
      "dashboardEditorStateRef" | "dashboardEditBridge"
    >
  >({
    dashboardEditorStateRef: {
      get current() {
        return editor.getState();
      },
    },
    dashboardEditBridge: {
      getRoute: () => {
        return editor.route;
      },
      submit: editor.submit,
    },
  });
}

function _createOuterAdapter(options: OuterAdapterOptions): ChatModelAdapter {
  const { refs, editor, dispatch } = options;
  return createTestAdapter(
    "data-explorer",
    createPartialDoubleForTest<
      NonNullable<Parameters<typeof createTestAdapter>[1]>
    >({
      workspaceIdRef: { current: refs.workspaceId },
      workspaceRef: { current: { id: refs.workspaceId, slug: "acme" } },
      userRef: { current: { id: "user-1" } },
      pathnameRef: refs.pathnameRef,
      contextTrayRef: refs.contextTrayRef,
      sessionKindRef: refs.sessionKindRef,
      lastTurnRef: refs.lastTurnRef,
      pageContextRef: refs.pageContextRef,
      titleMaskRef: refs.titleMaskRef,
      dataExplorerDispatch: { applyChatQueryViz: vi.fn() },
      chatPanelDispatch: dispatch,
      ..._outerEditorBindings(editor),
    }),
  );
}

async function _runOuterQuestion(options: {
  adapter: ChatModelAdapter;
  question: string;
  history: readonly string[];
}): Promise<ChatModelRunResult> {
  const { adapter, question, history } = options;
  return (await adapter.run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [...history, question].map((text, idx) => {
        return {
          role: idx % 2 === 0 ? "user" : "assistant",
          content: [{ type: "text", text }],
          metadata: {},
        };
      }),
    }),
  )) as ChatModelRunResult;
}

async function _runOuterMessages({
  adapter,
  messages,
}: {
  adapter: ChatModelAdapter;
  messages: ThreadMessages;
}): Promise<ChatModelRunResult> {
  return (await adapter.run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages,
    }),
  )) as ChatModelRunResult;
}

/** Exercises the actual adapter, runners, host, Pi asks and editor effects. */
export function makeOuterEntryHarness(): OuterEntryHarness {
  const refs: OuterRefs = {
    workspaceId: `outer-entry-${crypto.randomUUID()}`,
    pathnameRef: { current: "/acme/first" },
    contextTrayRef: { current: [] },
    sessionKindRef: { current: "data" },
    lastTurnRef: { current: undefined },
    pageContextRef: {
      current: Model.make("ChatPageContext", { app: "data-explorer" }),
    },
    titleMaskRef: { current: undefined },
  };
  const editor = makeOuterEditor();
  const dispatch: OuterAdapterOptions["dispatch"] = {
    setPendingClarification: vi.fn(),
  };
  const adapter = _createOuterAdapter({ refs, editor, dispatch });
  const recorder = makeOuterAgentRecorder();
  outerEntry.buildAgent.mockImplementation(recorder.createAgent);
  return {
    ...refs,
    dispatch,
    adapter,
    initial: editor.initial,
    submit: editor.submit,
    read: editor.read,
    payloads: recorder.payloads,
    replies: recorder.replies,
    agents: recorder.agents,
    setModel: recorder.setModel,
    holdAsksUntil: recorder.holdAsksUntil,
    runMessages: (messages): Promise<ChatModelRunResult> => {
      return _runOuterMessages({ adapter, messages });
    },
    run: (question, history = []): Promise<ChatModelRunResult> => {
      return _runOuterQuestion({ adapter, question, history });
    },
  };
}

export { outerEntry };

/** Selects real flag and connectivity inputs for the outer adapter suites. */
export function setOuterAgentMode(options: {
  enabled: boolean;
  mode: "hosted" | "offline" | "disconnected";
  bundle?: boolean;
}): void {
  window.localStorage.setItem(
    DataAgentFeature.storageKey,
    options.enabled ? "on" : "off",
  );
  expect(DataAgentFeature.isEnabled()).toBe(options.enabled);
  outerEntry.offline = options.mode === "offline";
  outerEntry.bundle = options.bundle ?? true;
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(
    options.mode !== "disconnected",
  );
}
