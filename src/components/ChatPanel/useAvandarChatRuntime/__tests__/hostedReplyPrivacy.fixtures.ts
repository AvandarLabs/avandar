import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

/** Dashboard used by the hosted privacy suite and its test adapter. */
export const DASHBOARD_ID = "cccccccc-3333-4333-8333-cccccccccccc";

/** Adapter and session controls used by the hosted reply privacy suite. */
export type HostedReplyPrivacyFixture = {
  adapter: ChatModelAdapter;
  chatGenerationRef: { current: number };
  titleMaskRef: { current: ((text: string) => string) | undefined };
};

let workspaceCount = 0;

/** A fresh adapter on its own workspace, so no conversation carries over. */
export function makeHostedReplyPrivacyFixture(): HostedReplyPrivacyFixture {
  workspaceCount += 1;
  const workspaceId =
    `workspace-hosted-reply-${workspaceCount}` as Workspace.Id;
  const ref = <T>(current: T) => {
    return { current };
  };
  const chatGenerationRef = ref(0);
  const titleMaskRef = ref<((text: string) => string) | undefined>(undefined);
  const adapter = createChatModelAdapter(
    createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      chatGenerationRef,
      lastTurnRef: ref(undefined),
      pageContextRef: ref(Model.make("ChatPageContext", { app: "dashboards" })),
      userRef: ref(undefined),
      workspaceIdRef: ref(workspaceId),
      workspaceRef: ref({
        id: workspaceId,
        slug: "acme",
      } satisfies Partial<Workspace.T>),
      pathnameRef: ref(`/acme/dashboards/edit/${DASHBOARD_ID}`),
      dashboardEditorStateRef: ref({}),
      parseSqlRef: ref(vi.fn()),
      copyRef: ref({ agentUnavailable: "Could not answer." }),
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      contextTrayRef: ref([]),
      sessionKindRef: ref("data"),
      activeSessionIdRef: ref(undefined),
      titleMaskRef,
    }),
  );
  return { adapter, chatGenerationRef, titleMaskRef };
}

/** One open data session, `s1`, still under its placeholder title. */
export function makeChatSessions(): ChatSessionActions {
  return {
    index: {
      selectedId: "s1",
      openIds: ["s1"],
      archivedIds: [],
      sessions: { s1: { id: "s1", kind: "data", titleIsPlaceholder: true } },
    },
    startDataSession: vi.fn(),
    startCaseDesignSession: vi.fn(),
    selectSession: vi.fn(),
    archiveSession: vi.fn(),
    reopenSession: vi.fn(),
    deleteArchivedSession: vi.fn(),
    setSessionTitle: vi.fn(),
  };
}
