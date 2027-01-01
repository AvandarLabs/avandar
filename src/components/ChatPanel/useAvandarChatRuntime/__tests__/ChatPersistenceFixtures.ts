/** The app, people and chats that the chat persistence tests share. */
import { Model } from "@avandar/models";
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness";
import { vi } from "vitest";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient";
import type { ThreadOwner } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import type { ThreadMessageLike } from "@assistant-ui/react";

/** Loads the app modules that keep chats and drafts. */
export async function loadChatApp(): Promise<ChatApp> {
  return _importApp();
}

/** The app as it is loaded after a start. */
export type ChatApp = Awaited<ReturnType<typeof _importApp>>;

async function _importApp() {
  const [lifecycle, sessions, cards, trays, drafts, caches, block, comments] =
    await Promise.all([
      import("@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers"),
      import("@/components/ChatPanel/ChatSessionStore/ChatSessionStore"),
      import("@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore"),
      import("@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore"),
      import("@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage"),
      import("@/clients/localRecords/LocalRecordCaches"),
      import("@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock"),
      import("@/clients/comments/CommentClient"),
    ]);
  return {
    ...lifecycle,
    ...sessions,
    ...cards,
    ...trays,
    ...drafts,
    ...caches,
    ...block,
    ...comments,
  };
}

/** The project of a browser. */
export const PROJECT = "browser";
/** The ID of the chat. */
export const CHAT = "chat-1";
/** Ana's chat in the first workspace. */
export const ANA_CHAT: ThreadOwner = {
  project: PROJECT,
  person: "ana",
  workspace: "workspace-1",
  chat: CHAT,
  mode: "data",
};
/** The same chat, as Ben would address it. */
export const BEN_CHAT: ThreadOwner = { ...ANA_CHAT, person: "ben" };
/** The ID of a dashboard card. */
export const CARD_ID = "card-1";
/** A dataset in the context tray. */
export const DATASET_REF = {
  /** What kind of gadget it is. */
  gadgetType: "dataset" as const,
  /** Its ID. */
  gadgetId: "11111111-1111-4111-8111-111111111111",
  /** A part of it, if any. */
  subId: null,
};
/** A question that waits for an answer. */
export const CLARIFICATION = {
  /** What is asked. */
  question: "Which year?",
  /** What kind of answer is expected. */
  responseShape: { kind: "free_text" as const },
  /** Which turn asked it. */
  turnNumber: 1 as const,
};

/** Returns the address of the records of a thread's owner. */
export function makeChatIdentityFromThreadOwner(owner: ThreadOwner): {
  workspaceId: string;
  userId: string;
} {
  return { workspaceId: owner.workspace, userId: owner.person };
}

/** Returns a typed message of the person. */
export function makeUserMessage(text: string): ThreadMessageLike {
  return { role: "user", content: [{ type: "text", text }] };
}

/** Opens a person's records and returns once they can be read. */
export async function signInToChats(
  options: Readonly<{ app: ChatApp; owner: ThreadOwner }>,
): Promise<() => void> {
  const { app, owner } = options;
  const close = app.LocalRecordCaches.open(
    makeChatIdentityFromThreadOwner(owner),
  );
  await app.LocalRecordCaches.load(makeChatIdentityFromThreadOwner(owner));
  return close;
}

/** Opens a chat as the chat panel does once the records are loaded. */
export async function openStoredChat(
  options: Readonly<{ app: ChatApp; owner: ThreadOwner }>,
): Promise<ReturnType<ChatApp["loadChatSessionState"]>> {
  const { app, owner } = options;
  await signInToChats(options);
  return app.loadChatSessionState({
    ...makeChatIdentityFromThreadOwner(owner),
    sessionId: owner.chat,
    index: app.loadChatSessions(makeChatIdentityFromThreadOwner(owner)),
    pageContext: Model.make("ChatPageContext", { app: "other" }),
    pathname: "/alpha/settings",
  });
}

/** Makes the app's synced clients use an in-memory sync host. */
export function installSyncHost(): ReturnType<
  typeof BindCrudTestHarness.createInMemorySyncHost
> {
  const syncHost = BindCrudTestHarness.createInMemorySyncHost();
  const registry: SyncTestHostRegistry = {
    host: syncHost.host,
    getHostForTable: () => {
      return syncHost.host;
    },
  };
  vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);
  return syncHost;
}
