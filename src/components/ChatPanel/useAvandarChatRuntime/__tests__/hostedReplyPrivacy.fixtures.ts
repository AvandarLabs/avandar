import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

/** Data page used by the hosted privacy suite and its test adapter. */
export const DATA_PAGE_ID = "cccccccc-3333-4333-8333-cccccccccccc";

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
      pageContextRef: ref(Model.make("ChatPageContext", { app: "data_pages" })),
      userRef: ref(undefined),
      workspaceIdRef: ref(workspaceId),
      workspaceRef: ref({
        id: workspaceId,
        slug: "acme",
      } satisfies Partial<Workspace.T>),
      pathnameRef: ref(`/acme/dashboards/edit/${DATA_PAGE_ID}`),
      dataPageEditorStateRef: ref({}),
      parseSqlRef: ref(vi.fn()),
      copyRef: ref({ agentUnavailable: "Could not answer." }),
      dataExplorerDispatch: {},
      dataPageEditorDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      contextTrayRef: ref([]),
      sessionKindRef: ref("data"),
      activeSessionIdRef: ref(undefined),
      titleMaskRef,
    }),
  );
  return { adapter, chatGenerationRef, titleMaskRef };
}
