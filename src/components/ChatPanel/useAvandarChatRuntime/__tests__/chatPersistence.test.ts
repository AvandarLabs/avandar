// @vitest-environment jsdom
/**
 * Verifies `saveThread`, `restoreThread` and the stores under them on a
 * computer whose files answer later than a browser's storage. Every restart
 * loads the app's modules again, so only what is in the files survives it.
 * The app's synced clients use an in-memory sync host, which counts every
 * synced read and write.
 */
import { Model } from "@avandar/models";
import {
  BindCrudTestHarness,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type {
  ThreadOwner,
  ThreadSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import type { ThreadMessageLike } from "@assistant-ui/react";

const deviceRef = vi.hoisted(() => {
  return { current: undefined as LocalDevice | undefined };
});

vi.mock(
  "@/clients/localRecords/createBrowserStorageLocalStore",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/localRecords/createBrowserStorageLocalStore")
      >()),
      createBrowserStorageLocalStore: (options: { person: string }) => {
        return deviceRef.current!.openStore(options);
      },
    };
  },
);

async function _loadApp() {
  const [lifecycle, sessions, cards, trays, drafts, caches, block, comments] =
    await Promise.all([
      import("@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers"),
      import("@/components/ChatPanel/ChatSessionStore/ChatSessionStore"),
      import("@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore"),
      import("@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore"),
      import("@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage"),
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

const PROJECT = "browser";
const CHAT = "chat-1";
const ANA_CHAT: ThreadOwner = {
  project: PROJECT,
  person: "ana",
  workspace: "workspace-1",
  chat: CHAT,
  mode: "data",
};
const BEN_CHAT: ThreadOwner = { ...ANA_CHAT, person: "ben" };
const CARD_ID = "card-1";
const DATASET_REF = {
  gadgetType: "dataset" as const,
  gadgetId: "11111111-1111-4111-8111-111111111111",
  subId: null,
};
const CLARIFICATION = {
  question: "Which year?",
  responseShape: { kind: "free_text" as const },
  turnNumber: 1 as const,
};

function _identity(owner: ThreadOwner) {
  return { workspaceId: owner.workspace, userId: owner.person };
}

function _userMessage(text: string): ThreadMessageLike {
  return { role: "user", content: [{ type: "text", text }] };
}

describe("chat persistence", () => {
  let app: Awaited<ReturnType<typeof _loadApp>>;
  let device: LocalDevice;
  let syncHost: ReturnType<typeof BindCrudTestHarness.createInMemorySyncHost>;

  const saveThread = (owner: ThreadOwner, snapshot: ThreadSnapshot) => {
    return app.saveThread(owner, snapshot);
  };
  const restoreThread = (owner: ThreadOwner) => {
    return app.restoreThread(owner);
  };
  const host = {
    operationCount: async () => {
      return syncHost.getPendingOutcomes().length + syncHost.requests.length;
    },
  };
  const restartWithoutBrowserStorage = async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.resetModules();
    app = await _loadApp();
  };
  /** Opens a person's records and returns once they can be read. */
  const signIn = async (owner: ThreadOwner) => {
    const close = app.LocalRecordCaches.open(_identity(owner));
    await app.LocalRecordCaches.load(_identity(owner));
    return close;
  };

  /** Opens a chat as the chat panel does once the records are loaded. */
  const openChat = async (owner: ThreadOwner) => {
    await signIn(owner);
    return app.loadChatSessionState({
      ..._identity(owner),
      sessionId: owner.chat,
      index: app.loadChatSessions(_identity(owner)),
      pageContext: Model.make("ChatPageContext", { app: "other" }),
      pathname: "/alpha/settings",
    });
  };

  beforeEach(async () => {
    device = LocalDeviceFixture.create({
      project: PROJECT,
      workspaces: ["workspace-1", "workspace-2"],
    });
    deviceRef.current = device;
    syncHost = BindCrudTestHarness.createInMemorySyncHost();
    const registry: SyncTestHostRegistry = {
      host: syncHost.host,
      getHostForTable: () => {
        return syncHost.host;
      },
    };
    vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await restartWithoutBrowserStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("A late write belongs to the old chat", async () => {
    const messagesA = [_userMessage("from chat a")];
    const messagesB = [_userMessage("from chat b")];
    const b = { ...ANA_CHAT, chat: "chat-2" };
    const letGo = device.hold("writes");
    const saveOfOldChat = saveThread(ANA_CHAT, { messages: messagesA });
    const saveOfNewChat = saveThread(b, { messages: messagesB });
    letGo();
    await Promise.all([saveOfOldChat, saveOfNewChat]);
    await restartWithoutBrowserStorage();

    expect((await restoreThread(b))?.messages).toEqual(messagesB);
    expect((await restoreThread(ANA_CHAT))?.messages).toEqual(messagesA);
  });

  it("A rewrite survives but its handle never does", async () => {
    const storedApproval = async () => {
      const thread = await restoreThread(ANA_CHAT);
      const { status, text, ...others } = thread?.messages[1]?.metadata?.custom
        ?.hostedUserMessage as Record<string, unknown>;
      return status === "approved" ? { approvedText: text, ...others } : status;
    };
    await saveThread(ANA_CHAT, {
      messages: [
        _userMessage("original"),
        {
          role: "assistant",
          content: "reply",
          metadata: {
            custom: {
              hostedUserMessage: {
                status: "approved",
                text: "approved",
                approvalHandle: "one-use-handle",
              },
            },
          },
        },
      ],
    });
    await restartWithoutBrowserStorage();

    expect(await storedApproval()).toEqual({ approvedText: "approved" });
    const reply = (await openChat(ANA_CHAT)).messages[1];
    expect(HostedUserMessage.getDecision(reply?.metadata)).toEqual({
      status: "approved",
      text: "approved",
    });
    expect(JSON.stringify(reply)).not.toContain("one-use-handle");
    expect(device.storedText()).not.toContain("one-use-handle");
  });

  it("Cold restart restores the pending card once", async () => {
    const restoredCardIds = async () => {
      const thread = await restoreThread(ANA_CHAT);
      return (thread?.messages ?? []).flatMap((message) => {
        return typeof message.content === "string"
          ? []
          : message.content.flatMap((part) => {
              return part.type === "data"
                ? (app.AgentDashboardBlock.parse(part.data)?.cardId ?? [])
                : [];
            });
      });
    };
    const card = {
      version: 1 as const,
      cardId: CARD_ID,
      block: {
        kind: "Map" as const,
        mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      },
      candidates: [{ id: "dashboard-1", name: "Overview" }],
    };
    await saveThread(ANA_CHAT, {
      messages: [
        _userMessage("add this"),
        {
          role: "assistant",
          content: [app.AgentDashboardBlock.toDataPart(card)],
        },
      ],
    });
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);

    expect(await restoredCardIds()).toEqual([CARD_ID]);
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    expect(app.AgentDashboardCardStore.listUnreported(cards)).toEqual([]);
  });

  it("restores the selected labels and wire text only for the original owner", async () => {
    const wire = "[Clarification answer: Queens, <value 1>]";
    const label = "Queens, Kings";
    const user: ThreadMessageLike = {
      role: "user",
      content: [{ type: "text", text: wire }],
      metadata: { custom: { clarificationPresetLabel: label } },
    };
    await saveThread(ANA_CHAT, { messages: [user] });
    await restartWithoutBrowserStorage();

    expect((await restoreThread(ANA_CHAT))?.messages[0]).toMatchObject(user);
    expect((await openChat(ANA_CHAT)).messages).toEqual([user]);
    expect(await restoreThread(BEN_CHAT)).toBeUndefined();
    expect(JSON.stringify(await openChat(BEN_CHAT))).not.toMatch(
      /Kings|Queens/,
    );
    expect(await host.operationCount()).toBe(0);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("counts a synced write of the same app, but no change to a chat or draft", async () => {
    const document = {
      type: "doc" as const,
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Unsent" }] },
      ],
    };
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    await openChat(ANA_CHAT);
    await saveThread(ANA_CHAT, {
      messages: [_userMessage("hello")],
      contextTray: [DATASET_REF],
    });
    await app.AgentDashboardCardStore.setStatus(cards, CARD_ID, {
      status: "cancelled",
      isReported: false,
    });
    app.saveCaseActivityDraft(
      { ..._identity(ANA_CHAT), individualId: "case-1" },
      document,
    );
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Unsent");
    });
    expect(await host.operationCount()).toBe(0);

    await app.CommentClient.insert({
      data: {
        workspaceId: TEST_WORKSPACE_ID as Workspace.Id,
        individualId: TEST_INDIVIDUAL_ID as Individual.Id,
        body: document,
        bodyText: "Unsent",
        bodySchemaVersion: 1,
      },
    });
    expect(syncHost.getPendingOutcomes()).toHaveLength(1);
    expect(await host.operationCount()).toBeGreaterThan(0);
  });

  it("restores each person's list, tray, cards, drafts and pending questions", async () => {
    const draft = {
      type: "doc" as const,
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Unsent" }] },
      ],
    };
    const draftScope = { ..._identity(ANA_CHAT), individualId: "case-1" };
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    const cancelled = { status: "cancelled", isReported: false } as const;
    const caseTypeDraft = {
      name: "Measles",
      allowManualCreation: false,
      sourceDatasets: [],
      attributes: [],
      manualEntryAttributes: [],
    };
    await signIn(ANA_CHAT);
    const index = app.loadChatSessions(_identity(ANA_CHAT));
    await saveThread(ANA_CHAT, {
      messages: [_userMessage("hello")],
      pendingClarification: CLARIFICATION,
      pendingCaseTypeDraft: caseTypeDraft,
      contextTray: [DATASET_REF],
    });
    await app.AgentDashboardCardStore.setStatus(cards, CARD_ID, cancelled);
    app.saveCaseActivityDraft(draftScope, draft);
    await app.LocalRecordCaches.load(_identity(ANA_CHAT));
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Unsent");
    });
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);
    await signIn(BEN_CHAT);

    expect(app.loadChatSessions(_identity(ANA_CHAT))).toEqual(index);
    expect(await restoreThread(ANA_CHAT)).toEqual({
      messages: [_userMessage("hello")],
      pendingClarification: CLARIFICATION,
      pendingCaseTypeDraft: caseTypeDraft,
      contextTray: [DATASET_REF],
    });
    expect(app.AgentDashboardCardStore.listUnreported(cards)).toEqual([
      { cardId: CARD_ID, status: cancelled },
    ]);
    expect(app.loadCaseActivityDraft(draftScope)).toEqual(draft);
    expect(await restoreThread(BEN_CHAT)).toBeUndefined();
    expect(
      app.loadCaseActivityDraft({ ...draftScope, userId: "ben" }),
    ).toBeUndefined();
    expect(
      app.AgentDashboardCardStore.listUnreported({ ...cards, userId: "ben" }),
    ).toEqual([]);
  });

  it("restores declined turns, discovery markers and query results as they were", async () => {
    const messages: ThreadMessageLike[] = [
      {
        ..._userMessage("continue"),
        metadata: { custom: { isDiscoveryContinuation: true } },
      },
      {
        role: "assistant",
        content: [
          {
            type: "data",
            name: "agent-query-result",
            data: { version: 1, sql: "SELECT 1", chartType: "bar" },
          },
        ],
        metadata: { custom: { hostedUserMessage: { status: "excluded" } } },
      },
    ];
    await saveThread(ANA_CHAT, { messages });
    await restartWithoutBrowserStorage();

    expect((await restoreThread(ANA_CHAT))?.messages).toEqual(messages);
    const loaded = await openChat(ANA_CHAT);
    expect(loaded.messages).toEqual(messages);
    expect(
      HostedUserMessage.getDecision(loaded.messages[1]?.metadata),
    ).toMatchObject({ status: "excluded" });
  });

  it("restores a translated dashboard confirmation once", async () => {
    const confirmation: ThreadMessageLike = {
      role: "assistant",
      content: [{ type: "text", text: "Se agregó el gráfico «Casos»." }],
    };
    await saveThread(ANA_CHAT, {
      messages: [_userMessage("agrega el gráfico"), confirmation],
    });
    await restartWithoutBrowserStorage();
    const loaded = await openChat(ANA_CHAT);

    expect(loaded.messages).toEqual([
      _userMessage("agrega el gráfico"),
      confirmation,
    ]);
    expect(loaded.shouldStartKickoff).toBe(false);
  });

  it("saves a chat for its author when somebody else signs in first", async () => {
    const closeAna = await signIn(ANA_CHAT);
    const letGo = device.hold("writes");
    const save = saveThread(ANA_CHAT, { messages: [_userMessage("Ana's")] });
    closeAna();
    await signIn(BEN_CHAT);
    letGo();
    await save;
    await restartWithoutBrowserStorage();

    expect((await restoreThread(ANA_CHAT))?.messages).toEqual([
      _userMessage("Ana's"),
    ]);
    expect(await restoreThread(BEN_CHAT)).toBeUndefined();
  });

  it("keeps the earlier card statuses when one arrives after sign-out", async () => {
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    const cancelled = { status: "cancelled", isReported: false } as const;
    const close = await signIn(ANA_CHAT);
    await app.AgentDashboardCardStore.setStatus(cards, "card-1", cancelled);
    close();
    await app.AgentDashboardCardStore.setStatus(cards, "card-2", cancelled);
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);

    expect(app.AgentDashboardCardStore.listUnreported(cards)).toEqual([
      { cardId: "card-1", status: cancelled },
      { cardId: "card-2", status: cancelled },
    ]);
  });

  it("shows a card as confirmed once the chats load, although it was confirmed meanwhile", async () => {
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    const cancelled = { status: "cancelled", isReported: false } as const;
    await app.AgentDashboardCardStore.setStatus(cards, "card-1", cancelled);
    await restartWithoutBrowserStorage();
    const listIds = () => {
      return app.AgentDashboardCardStore.listUnreported(cards).map((card) => {
        return card.cardId;
      });
    };
    const letListsGo = device.hold("lists");
    const letWritesGo = device.hold("writes");
    const idsWhenOpened = signIn(ANA_CHAT).then(listIds);
    const setStatus = app.AgentDashboardCardStore.setStatus(cards, "card-2", {
      status: "confirmed",
      dashboardId: "dashboard-1",
      dashboardName: "Overview",
      isUnsaved: false,
      isReported: false,
    });
    letListsGo();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    letWritesGo();

    expect(await idsWhenOpened).toEqual(["card-1", "card-2"]);
    await setStatus;
    await app.AgentDashboardCardStore.markReported(cards, ["card-1"]);
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);
    expect(listIds()).toEqual(["card-2"]);
  });

  it("tells a card's screen again once a change to an unloaded card is stored", async () => {
    const cards = { ..._identity(ANA_CHAT), sessionId: CHAT };
    const letGo = device.hold("lists");
    const opened = signIn(ANA_CHAT);
    const shownIds: string[][] = [];
    const unsubscribe = app.AgentDashboardCardStore.subscribe(() => {
      shownIds.push(
        app.AgentDashboardCardStore.listUnreported(cards).map((card) => {
          return card.cardId;
        }),
      );
    });
    const setStatus = app.AgentDashboardCardStore.setStatus(cards, CARD_ID, {
      status: "cancelled",
      isReported: false,
    });
    letGo();
    await Promise.all([opened, setStatus]);
    unsubscribe();

    expect(shownIds).toEqual([[], [CARD_ID]]);
  });

  it("keeps a newer draft when an earlier post finishes after sign-out", async () => {
    const scope = { ..._identity(ANA_CHAT), individualId: "case-1" };
    const makeDraft = (text: string) => {
      return {
        type: "doc" as const,
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      };
    };
    const close = await signIn(ANA_CHAT);
    app.saveCaseActivityDraft(scope, makeDraft("newer"));
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("newer");
    });
    close();
    app.clearCaseActivityDraftIfUnchanged(scope, makeDraft("posted"));
    await signIn(ANA_CHAT);

    expect(app.loadCaseActivityDraft(scope)).toEqual(makeDraft("newer"));
  });

  it("rejects a save that stored only the thread and keeps the tray readable", async () => {
    const stopFailing = device.fail({
      calls: "writes",
      prefix: "ChatContextTray/",
    });
    await signIn(ANA_CHAT);
    const save = saveThread(ANA_CHAT, {
      messages: [_userMessage("hello")],
      contextTray: [DATASET_REF],
    });

    await expect(save).rejects.toThrow("whole chat");
    expect((await restoreThread(ANA_CHAT))?.contextTray).toEqual([DATASET_REF]);
    stopFailing();
    await restartWithoutBrowserStorage();
    expect(await restoreThread(ANA_CHAT)).toEqual({
      messages: [_userMessage("hello")],
      contextTray: [],
    });
  });

  it("rejects when storage cannot be read instead of reporting no chat", async () => {
    await saveThread(ANA_CHAT, { messages: [_userMessage("hello")] });
    const stopFailing = device.fail({ calls: "lists", prefix: "ChatThread/" });
    await restartWithoutBrowserStorage();

    await expect(restoreThread(ANA_CHAT)).rejects.toThrow("The disk is full.");
    stopFailing();
    expect((await restoreThread(ANA_CHAT))?.messages).toHaveLength(1);
    expect(
      await restoreThread({ ...ANA_CHAT, chat: "never-started" }),
    ).toBeUndefined();
  });

  it("removes a workspace's chats with it and refuses a late save", async () => {
    const elsewhere = { ...ANA_CHAT, workspace: "workspace-2" };
    await saveThread(ANA_CHAT, { messages: [_userMessage("removed")] });
    await saveThread(elsewhere, { messages: [_userMessage("kept")] });
    device.removeWorkspace({ person: "ana", workspace: "workspace-1" });

    await expect(
      saveThread(ANA_CHAT, { messages: [_userMessage("late")] }),
    ).rejects.toThrow("whole chat");
    expect(device.storedText()).not.toMatch(/removed|late/);
    expect((await restoreThread(elsewhere))?.messages).toEqual([
      _userMessage("kept"),
    ]);
  });

  it("keeps a chat with the composer and the project it was started in", async () => {
    await signIn(ANA_CHAT);
    const index = app.loadChatSessions(_identity(ANA_CHAT));
    const owner = { ...ANA_CHAT, chat: index.selectedId };
    await saveThread(owner, { messages: [_userMessage("hello")] });
    await restartWithoutBrowserStorage();

    await signIn(ANA_CHAT);
    await expect(
      saveThread({ ...owner, mode: "case-design" }, { messages: [] }),
    ).rejects.toThrow("another composer");
    expect(
      await restoreThread({ ...owner, mode: "case-design" }),
    ).toBeUndefined();
    expect(
      await restoreThread({ ...owner, project: "another-project" }),
    ).toBeUndefined();
    expect((await restoreThread(owner))?.messages).toHaveLength(1);
  });
});
