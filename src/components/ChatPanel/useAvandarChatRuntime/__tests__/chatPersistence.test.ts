import {
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness";
// @vitest-environment jsdom
/**
 * Verifies `saveThread`, `restoreThread` and the stores under them on a
 * computer whose files answer later than a browser's storage. Every restart
 * loads the app's modules again, so only what is in the files survives it.
 * The app's synced clients use an in-memory sync host, which counts every
 * synced read and write.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import {
  ANA_CHAT,
  BEN_CHAT,
  CARD_ID,
  CHAT,
  DATASET_REF,
  PROJECT,
  makeChatIdentityFromThreadOwner,
  installSyncHost,
  loadChatApp,
  makeUserMessage,
  openStoredChat,
  signInToChats,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ChatPersistenceFixtures";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { ChatApp } from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ChatPersistenceFixtures";
import type {
  ThreadOwner,
  ThreadSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import type { ThreadMessageLike } from "@assistant-ui/react";
import type { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness";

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

describe("chat persistence", () => {
  let app: ChatApp;
  let device: LocalDevice;
  let syncHost: ReturnType<typeof BindCrudTestHarness.createInMemorySyncHost>;

  const saveThread = (...args: [ThreadOwner, ThreadSnapshot]) => {
    return app.saveThread(...args);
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
    syncHost = installSyncHost();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await restartWithoutBrowserStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("A late write belongs to the old chat", async () => {
    const messagesA = [makeUserMessage("from chat a")];
    const messagesB = [makeUserMessage("from chat b")];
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
      const decision = thread?.messages[1]?.metadata?.custom?.hostedUserMessage;
      const { status, text, ...others } = (decision ?? {}) as Record<
        string,
        unknown
      >;
      return status === "approved" ? { approvedText: text, ...others } : status;
    };
    await saveThread(ANA_CHAT, {
      messages: [
        makeUserMessage("original"),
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
        makeUserMessage("add this"),
        {
          role: "assistant",
          content: [app.AgentDashboardBlock.toDataPart(card)],
        },
      ],
    });
    await restartWithoutBrowserStorage();
    await signIn(ANA_CHAT);

    expect(await restoredCardIds()).toEqual([CARD_ID]);
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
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
    const cards = {
      ...makeChatIdentityFromThreadOwner(ANA_CHAT),
      sessionId: CHAT,
    };
    await openChat(ANA_CHAT);
    await saveThread(ANA_CHAT, {
      messages: [makeUserMessage("hello")],
      contextTray: [DATASET_REF],
    });
    await app.AgentDashboardCardStore.setStatus(cards, CARD_ID, {
      status: "cancelled",
      isReported: false,
    });
    app.CaseActivityDraftStorage.save(
      { ...makeChatIdentityFromThreadOwner(ANA_CHAT), individualId: "case-1" },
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
});
