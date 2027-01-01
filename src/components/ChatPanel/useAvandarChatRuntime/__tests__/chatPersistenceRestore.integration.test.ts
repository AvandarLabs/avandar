// @vitest-environment jsdom
/**
 * Verifies what each person finds after a restart, and what happens when
 * signing out, removal or failing storage gets between a change and its save.
 */
import { prop, sleep } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import {
  ANA_CHAT,
  BEN_CHAT,
  CARD_ID,
  CHAT,
  CLARIFICATION,
  DATASET_REF,
  PROJECT,
  makeChatIdentityFromThreadOwner,
  installSyncHost,
  loadChatApp,
  makeUserMessage,
  openStoredChat,
  signInToChats,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ChatPersistenceFixtures";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { ChatApp } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ChatPersistenceFixtures";
import type {
  ThreadOwner,
  ThreadSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import type { ThreadMessageLike } from "@assistant-ui/react";

const deviceRef = vi.hoisted(() => {
  return { current: undefined as LocalDevice | undefined };
});

vi.mock(
  "@/clients/localRecords/createBrowserStorageLocalStore/createBrowserStorageLocalStore",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/localRecords/createBrowserStorageLocalStore/createBrowserStorageLocalStore")
      >()),
      createBrowserStorageLocalStore: (person: string) => {
        return deviceRef.current!.openStore({ person });
      },
    };
  },
);

describe("chat persistence across sign-ins and failures", () => {
  let app: ChatApp;
  let device: LocalDevice;

  const saveThread = (...args: [ThreadOwner, ThreadSnapshot]) => {
    return app.saveThread(...args);
  };
  const restoreThread = (owner: ThreadOwner) => {
    return app.restoreThread(owner);
  };
  const restartWithoutBrowserStorage = async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.resetModules();
    app = await loadChatApp();
  };
  const signIn = (owner: ThreadOwner) => {
    return signInToChats({ app, owner });
  };
  const openChat = (owner: ThreadOwner) => {
    return openStoredChat({ app, owner });
  };

  beforeEach(async () => {
    device = LocalDeviceFixture.create({
      project: PROJECT,
      workspaces: ["workspace-1", "workspace-2"],
    });
    deviceRef.current = device;
    installSyncHost();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await restartWithoutBrowserStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("restores each person's list, tray, cards, drafts and pending questions", async () => {
    const draft = {
      type: "doc" as const,
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Unsent" }] },
      ],
    };
    const draftScope = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      individualId: "case-1",
    };
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
    const cancelled = { status: "cancelled", isReported: false } as const;
    const caseTypeDraft = {
      name: "Measles",
      allowManualCreation: false,
      sourceDatasets: [],
      attributes: [],
      manualEntryAttributes: [],
    };
    await signIn(ANA_CHAT);
    const index = app.loadChatSessions(
      makeChatIdentityFromThreadOwner(ANA_CHAT),
    );
    await saveThread(ANA_CHAT, {
      messages: [makeUserMessage("hello")],
      pendingClarification: CLARIFICATION,
      pendingCaseTypeDraft: caseTypeDraft,
      contextTray: [DATASET_REF],
    });
    await app.AgentDashboardCardStore.setStatus(cards, CARD_ID, cancelled);
    app.CaseActivityDraftStorage.save(draftScope, draft);
    await app.LocalRecordCaches.load(makeChatIdentityFromThreadOwner(ANA_CHAT));
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Unsent");
    });
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);
    await signIn(BEN_CHAT);

    expect(
      app.loadChatSessions(makeChatIdentityFromThreadOwner(ANA_CHAT)),
    ).toEqual(index);
    expect(await restoreThread(ANA_CHAT)).toEqual({
      messages: [makeUserMessage("hello")],
      pendingClarification: CLARIFICATION,
      pendingCaseTypeDraft: caseTypeDraft,
      contextTray: [DATASET_REF],
    });
    expect(app.AgentDashboardCardStore.listUnreported(cards)).toEqual([
      { cardId: CARD_ID, status: cancelled },
    ]);
    expect(app.CaseActivityDraftStorage.load(draftScope)).toEqual({
      document: draft,
    });
    expect(await restoreThread(BEN_CHAT)).toBeUndefined();
    expect(
      app.CaseActivityDraftStorage.load({ ...draftScope, userId: "ben" }),
    ).toBeUndefined();
    expect(
      app.AgentDashboardCardStore.listUnreported({ ...cards, userId: "ben" }),
    ).toEqual([]);
  });

  it("restores declined turns, discovery markers and query results as they were", async () => {
    const messages: ThreadMessageLike[] = [
      {
        ...makeUserMessage("continue"),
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
      messages: [makeUserMessage("agrega el gráfico"), confirmation],
    });
    await restartWithoutBrowserStorage();
    const loaded = await openChat(ANA_CHAT);

    expect(loaded.messages).toEqual([
      makeUserMessage("agrega el gráfico"),
      confirmation,
    ]);
    expect(loaded.shouldStartKickoff).toBe(false);
  });

  it("saves a chat for its author when somebody else signs in first", async () => {
    const closeAna = await signIn(ANA_CHAT);
    const letGo = device.hold("writes");
    const save = saveThread(ANA_CHAT, { messages: [makeUserMessage("Ana's")] });
    closeAna();
    await signIn(BEN_CHAT);
    letGo();
    await save;
    await restartWithoutBrowserStorage();

    expect((await restoreThread(ANA_CHAT))?.messages).toEqual([
      makeUserMessage("Ana's"),
    ]);
    expect(await restoreThread(BEN_CHAT)).toBeUndefined();
  });

  it("keeps the earlier card statuses when one arrives after sign-out", async () => {
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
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
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
    const cancelled = { status: "cancelled", isReported: false } as const;
    await app.AgentDashboardCardStore.setStatus(cards, "card-1", cancelled);
    await restartWithoutBrowserStorage();
    const listIds = () => {
      return app.AgentDashboardCardStore.listUnreported(cards).map(
        prop("cardId"),
      );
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
    await sleep(0);
    letWritesGo();

    expect(await idsWhenOpened).toEqual(["card-1", "card-2"]);
    await setStatus;
    await app.AgentDashboardCardStore.markReported(cards, ["card-1"]);
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);
    expect(listIds()).toEqual(["card-2"]);
  });

  it("tells a card's screen again once a change to an unloaded card is stored", async () => {
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
    const letGo = device.hold("lists");
    const opened = signIn(ANA_CHAT);
    const shownIds: string[][] = [];
    const unsubscribe = app.AgentDashboardCardStore.subscribe(() => {
      shownIds.push(
        app.AgentDashboardCardStore.listUnreported(cards).map(prop("cardId")),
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
    const scope = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      individualId: "case-1",
    };
    const makeDraft = (text: string) => {
      return {
        type: "doc" as const,
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      };
    };
    const close = await signIn(ANA_CHAT);
    const posted = await app.CaseActivityDraftStorage.beginAttempt({
      scope,
      document: makeDraft("posted"),
      bodyText: "posted",
    });
    app.CaseActivityDraftStorage.save(scope, makeDraft("newer"));
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("newer");
    });
    close();
    void app.CaseActivityDraftStorage.clearPosted({ scope, posted });
    await signIn(ANA_CHAT);

    expect(app.CaseActivityDraftStorage.load(scope)).toEqual({
      document: makeDraft("newer"),
    });
  });

  it("rejects a save that stored only the thread and keeps the tray readable", async () => {
    const stopFailing = device.fail({
      calls: "writes",
      prefix: "ChatContextTray/",
    });
    await signIn(ANA_CHAT);
    const save = saveThread(ANA_CHAT, {
      messages: [makeUserMessage("hello")],
      contextTray: [DATASET_REF],
    });

    await expect(save).rejects.toThrow("whole chat");
    expect((await restoreThread(ANA_CHAT))?.contextTray).toEqual([DATASET_REF]);
    stopFailing();
    await restartWithoutBrowserStorage();
    expect(await restoreThread(ANA_CHAT)).toEqual({
      messages: [makeUserMessage("hello")],
      contextTray: [],
    });
  });

  it("rejects when storage cannot be read instead of reporting no chat", async () => {
    await saveThread(ANA_CHAT, { messages: [makeUserMessage("hello")] });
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
    await saveThread(ANA_CHAT, { messages: [makeUserMessage("removed")] });
    await saveThread(elsewhere, { messages: [makeUserMessage("kept")] });
    device.removeWorkspace({ person: "ana", workspace: "workspace-1" });

    await expect(
      saveThread(ANA_CHAT, { messages: [makeUserMessage("late")] }),
    ).rejects.toThrow("whole chat");
    expect(device.storedText()).not.toMatch(/removed|late/);
    expect((await restoreThread(elsewhere))?.messages).toEqual([
      makeUserMessage("kept"),
    ]);
  });

  it("keeps a chat with the composer and the project it was started in", async () => {
    await signIn(ANA_CHAT);
    const index = app.loadChatSessions(
      makeChatIdentityFromThreadOwner(ANA_CHAT),
    );
    const owner = { ...ANA_CHAT, chat: index.selectedId };
    await saveThread(owner, { messages: [makeUserMessage("hello")] });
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
