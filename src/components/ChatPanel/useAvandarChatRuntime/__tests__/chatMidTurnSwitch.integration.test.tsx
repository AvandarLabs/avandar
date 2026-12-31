/**
 * Verifies that `useChatSessionLifecycle` saves a chat for its own author when
 * the chat or the account changes while a reply is on its way, on a computer
 * whose files answer later than a browser's storage.
 */
import { Model } from "@avandar/models";
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import {
  sendThreadMessage,
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import {
  flushAsyncTasks,
  mountHostedConsentLifecycle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/hostedConsentLifecycle.fixtures";
import {
  makeThreadOwnerFromSession,
  restoreThread,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { Logger } from "@/utils/Logger";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { ChatSessionOwner } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";

const { apiPostMock, deviceRef } = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
    deviceRef: { current: undefined as LocalDevice | undefined },
  };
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
vi.mock("$/db/supabase/AvaSupabase", async () => {
  const { createMockAvaSupabase } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/__tests__/avaSupabase.fixtures");
  return { AvaSupabase: createMockAvaSupabase() };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});
vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: vi.fn().mockReturnValue(false) } };
});
vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return {
    PendingAcks: {
      prepareAckForText: async () => {
        return () => {
          return undefined;
        };
      },
      clearAll: vi.fn(),
    },
  };
});

const QUESTION = "Count the clinic visits";
const LATE_REPLY = "There were 42 visits.";
const ANA_CHAT = { workspaceId: "ws-1", userId: "ana", sessionId: "s1" };

function _readStoredChat(
  owner: ChatSessionOwner,
): ReturnType<typeof restoreThread> {
  return restoreThread(
    makeThreadOwnerFromSession({ ...owner, sessionKind: "data" }),
  );
}

describe("switching during a turn on a slow device", () => {
  let device: LocalDevice;
  let closers: Array<() => void>;

  /** Opens a person's records, as the panel does before it shows a chat. */
  const openRecords = async (owner: ChatSessionOwner) => {
    closers.push(LocalRecordCaches.open(owner));
    await LocalRecordCaches.load(owner);
  };
  /** Mounts Ana's chat and sends a question whose reply does not come yet. */
  const startAnaTurn = async () => {
    const reply = Promise.withResolvers<unknown>();
    apiPostMock.mockImplementation((request: { route: string }) => {
      return request.route === "chat/:workspaceId/messages"
        ? reply.promise
        : Promise.resolve({ title: "Visits" });
    });
    await openRecords(ANA_CHAT);
    const harness = mountHostedConsentLifecycle(ANA_CHAT);
    sendThreadMessage(harness.getRuntime(), QUESTION);
    await vi.waitFor(() => {
      expect(
        apiPostMock.mock.calls.filter(([request]) => {
          return request.route === "chat/:workspaceId/messages";
        }).length,
      ).toBe(1);
    });
    return {
      harness,
      finishReply: async () => {
        reply.resolve(
          Model.make("ChatResponse", { assistantText: LATE_REPLY }),
        );
        await flushAsyncTasks();
      },
    };
  };

  beforeEach(() => {
    closers = [];
    device = LocalDeviceFixture.create({
      project: "browser",
      workspaces: ["ws-1"],
    });
    deviceRef.current = device;
    vi.spyOn(Logger, "error").mockImplementation(() => {});
  });

  afterEach(async () => {
    cleanup();
    closers.forEach((close) => {
      close();
    });
    await flushAsyncTasks();
    vi.restoreAllMocks();
    apiPostMock.mockReset();
  });

  it.each([
    ["another chat", { ...ANA_CHAT, sessionId: "s2" }],
    ["another account", { ...ANA_CHAT, userId: "ben" }],
  ])(
    "keeps the question with its author after a switch to %s",
    async (_label, nextOwner) => {
      const { harness, finishReply } = await startAnaTurn();
      await openRecords(nextOwner);
      const letGo = device.hold("writes");
      harness.switchTo(nextOwner);
      expect(
        JSON.stringify(harness.getRuntime().thread.getState().messages),
      ).not.toContain(QUESTION);
      closers[0]!();
      await finishReply();
      expect(device.storedText()).not.toContain(QUESTION);

      await act(async () => {
        letGo();
      });
      await vi.waitFor(() => {
        expect(device.storedText()).toContain(QUESTION);
      });
      expect((await _readStoredChat(ANA_CHAT))?.messages).toContainEqual(
        expect.objectContaining({
          role: "user",
          content: [{ type: "text", text: QUESTION }],
        }),
      );
      harness.unmount();
      await flushAsyncTasks();
      expect(
        JSON.stringify((await _readStoredChat(nextOwner)) ?? {}),
      ).not.toContain(QUESTION);
      expect(device.storedText()).not.toContain(LATE_REPLY);
      expect(Logger.error).not.toHaveBeenCalled();
    },
  );

  it("logs a chat that was not saved on a switch, without its text or author", async () => {
    const { harness, finishReply } = await startAnaTurn();
    const ben = { ...ANA_CHAT, userId: "ben" };
    await openRecords(ben);
    device.fail({ calls: "writes", prefix: "ChatThread/" });
    harness.switchTo(ben);
    await finishReply();

    const logged = vi.mocked(Logger.error).mock.calls.map(([error, data]) => {
      return `${String(error)} ${JSON.stringify(data)}`;
    });
    expect(logged).toContainEqual(
      expect.stringMatching(/ThreadNotSavedError.*Saving a chat/),
    );
    expect(logged.join("\n")).not.toMatch(/clinic|42|ana|ben|ws-1|s1/);
  });

  it("logs a finished turn that was not saved and asks for no title", async () => {
    const { harness, finishReply } = await startAnaTurn();
    const stopFailing = device.fail({ calls: "writes", prefix: "ChatThread/" });
    await finishReply();
    await waitForThreadIdle(harness.getRuntime());

    await vi.waitFor(() => {
      expect(Logger.error).toHaveBeenCalledWith(
        expect.objectContaining({ name: "ThreadNotSavedError" }),
        { devMsg: "Saving a chat on this device failed" },
      );
    });
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    stopFailing();
  });
});
