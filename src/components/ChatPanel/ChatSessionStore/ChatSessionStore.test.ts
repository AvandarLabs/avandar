// @vitest-environment jsdom
/** Behavioral tests for persisted chat session loading and archiving. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import {
  addChatSession,
  ARCHIVE_LIMIT,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  archiveStoredChatSession,
  commitChatSessionIndex,
  deleteStoredChatSession,
  loadChatSessions,
} from "./ChatSessionStore";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";

const IDENTITY = { workspaceId: "ws-1", userId: "user-1" };
const STORED_INDEX_NAME = "ava.chat.sessions.ws-1.user-1";
const DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: "11111111-1111-4111-8111-111111111111",
  subId: null,
};

/** Waits until every change that was requested so far has been stored. */
async function _settleWrites(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

afterEach(async () => {
  await _settleWrites();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("loadChatSessions", () => {
  it("turns today's thread and tray into one data session", async () => {
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "kept" }],
    });
    ChatContextTrayStore.write({ ...IDENTITY, refs: [DATASET_REF] });
    const index = loadChatSessions(IDENTITY);
    expect(index.openIds).toHaveLength(1);
    expect(index.sessions[index.selectedId]?.kind).toBe("data");
    expect(
      ChatThreadStore.readRecord({
        ...IDENTITY,
        sessionId: index.selectedId,
      }).messages,
    ).toEqual([{ role: "user", content: "kept" }]);
    expect(
      ChatContextTrayStore.read({ ...IDENTITY, sessionId: index.selectedId }),
    ).toEqual([DATASET_REF]);
    await _settleWrites();
    expect(ChatThreadStore.read(IDENTITY)).toEqual([]);
    expect(ChatContextTrayStore.readLegacy(IDENTITY)).toEqual([]);
    expect(window.localStorage.getItem(STORED_INDEX_NAME)).not.toBeNull();
  });

  it("leaves today's keys in place when the new index cannot be stored", async () => {
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "kept" }],
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key) => {
      if (String(key).startsWith("ava.chat.sessions.")) {
        throw new Error("quota");
      }
    });
    const index = loadChatSessions(IDENTITY);
    await _settleWrites();
    expect(index.sessions[index.selectedId]?.kind).toBe("data");
    expect(ChatThreadStore.read(IDENTITY)).toEqual([
      { role: "user", content: "kept" },
    ]);
    expect(
      window.localStorage.getItem(STORED_INDEX_NAME),
    ).toBeNull();
  });

  it("retries migration after the session thread write fails", async () => {
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "kept" }],
    });
    ChatContextTrayStore.write({ ...IDENTITY, refs: [DATASET_REF] });
    const writeRecord = vi
      .spyOn(ChatThreadStore, "writeRecord")
      .mockResolvedValueOnce(false);

    loadChatSessions(IDENTITY);
    await _settleWrites();

    expect(
      window.localStorage.getItem(STORED_INDEX_NAME),
    ).toBeNull();
    writeRecord.mockRestore();
    const retried = loadChatSessions(IDENTITY);
    expect(
      ChatThreadStore.readRecord({
        ...IDENTITY,
        sessionId: retried.selectedId,
      }).messages,
    ).toEqual([{ role: "user", content: "kept" }]);
    expect(
      ChatContextTrayStore.read({
        ...IDENTITY,
        sessionId: retried.selectedId,
      }),
    ).toEqual([DATASET_REF]);
  });

  it("retries migration after the session tray write fails", async () => {
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "kept" }],
    });
    ChatContextTrayStore.write({ ...IDENTITY, refs: [DATASET_REF] });
    const writeTray = vi
      .spyOn(ChatContextTrayStore, "write")
      .mockResolvedValueOnce(false);

    loadChatSessions(IDENTITY);
    await _settleWrites();

    expect(
      window.localStorage.getItem(STORED_INDEX_NAME),
    ).toBeNull();
    writeTray.mockRestore();
    const retried = loadChatSessions(IDENTITY);
    expect(
      ChatThreadStore.readRecord({
        ...IDENTITY,
        sessionId: retried.selectedId,
      }).messages,
    ).toEqual([{ role: "user", content: "kept" }]);
    expect(
      ChatContextTrayStore.read({
        ...IDENTITY,
        sessionId: retried.selectedId,
      }),
    ).toEqual([DATASET_REF]);
  });

  it("returns the same list while the old chat is being moved into it", async () => {
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "kept" }],
    });
    const first = loadChatSessions(IDENTITY);
    const second = loadChatSessions(IDENTITY);
    await _settleWrites();

    expect(second).toEqual(first);
    expect(loadChatSessions(IDENTITY)).toEqual(first);
  });

  it("keeps a chat that was started while the old one is being moved", async () => {
    const index = loadChatSessions(IDENTITY);
    const withNewChat = commitChatSessionIndex(
      IDENTITY,
      addChatSession(index, { id: "new-chat", kind: "data" }),
    );
    await _settleWrites();

    expect(loadChatSessions(IDENTITY)).toEqual(withNewChat);
  });

  it("opens a new data session when the index has only an archive", async () => {
    const closed = loadChatSessions(IDENTITY);
    await _settleWrites();
    const archived = archiveStoredChatSession(
      IDENTITY,
      closed,
      closed.selectedId,
    );
    const stored = {
      ...archived,
      openIds: [],
      selectedId: "",
    };
    window.localStorage.setItem(
      STORED_INDEX_NAME,
      JSON.stringify(stored),
    );
    const loaded = loadChatSessions(IDENTITY);
    expect(loaded.openIds).toHaveLength(1);
    expect(loaded.sessions[loaded.selectedId]?.kind).toBe("data");
    expect(loaded.archivedIds).toEqual(archived.archivedIds);
  });

  it("does not copy today's thread when an index is already stored", async () => {
    const first = loadChatSessions(IDENTITY);
    await _settleWrites();
    ChatThreadStore.write({
      ...IDENTITY,
      messages: [{ role: "user", content: "legacy" }],
    });
    const second = loadChatSessions(IDENTITY);
    expect(second.selectedId).toBe(first.selectedId);
    expect(ChatThreadStore.read(IDENTITY)).toEqual([
      { role: "user", content: "legacy" },
    ]);
  });
});

describe("archiveStoredChatSession", () => {
  it("deletes the oldest archived thread and tray past the cap", async () => {
    const oldest = "old-session";
    ChatThreadStore.writeRecord({
      ...IDENTITY,
      sessionId: oldest,
      messages: [{ role: "user", content: "old" }],
    });
    ChatContextTrayStore.write({
      ...IDENTITY,
      sessionId: oldest,
      refs: [DATASET_REF],
    });
    const index = Array.from({ length: ARCHIVE_LIMIT }, (_, idx) => {
      return idx === 0 ? oldest : `closed-${idx}`;
    }).reduce((acc, id) => {
      return {
        ...acc,
        archivedIds: [id, ...acc.archivedIds],
        sessions: {
          ...acc.sessions,
          [id]: { id, kind: "data" as const, titleIsPlaceholder: true },
        },
      };
    }, loadChatSessions(IDENTITY));
    window.localStorage.setItem(
      STORED_INDEX_NAME,
      JSON.stringify(index),
    );
    const nextIndex = archiveStoredChatSession(
      IDENTITY,
      index,
      index.selectedId,
    );
    await _settleWrites();
    expect(nextIndex.archivedIds).toHaveLength(ARCHIVE_LIMIT);
    expect(nextIndex.sessions[oldest]).toBeUndefined();
    expect(
      ChatThreadStore.readRecord({ ...IDENTITY, sessionId: oldest }).messages,
    ).toEqual([]);
    expect(
      ChatContextTrayStore.read({ ...IDENTITY, sessionId: oldest }),
    ).toEqual([]);
  });
});

describe("deleteStoredChatSession", () => {
  it("deletes the session's dashboard card statuses", async () => {
    const index = loadChatSessions(IDENTITY);
    const closedId = "closed-session";
    const withArchived = {
      ...index,
      archivedIds: [closedId, ...index.archivedIds],
      sessions: {
        ...index.sessions,
        [closedId]: {
          id: closedId,
          kind: "data" as const,
          titleIsPlaceholder: true,
        },
      },
    };
    const cardIdentity = { ...IDENTITY, sessionId: closedId };
    AgentDashboardCardStore.setStatus(cardIdentity, "card-1", {
      status: "cancelled",
      isReported: false,
    });
    expect(AgentDashboardCardStore.listUnreported(cardIdentity)).toHaveLength(
      1,
    );

    deleteStoredChatSession(IDENTITY, withArchived, closedId);
    await _settleWrites();

    expect(AgentDashboardCardStore.listUnreported(cardIdentity)).toEqual([]);
  });

  it("keeps the deleted chat's thread when the new list is not stored", async () => {
    const index = loadChatSessions(IDENTITY);
    await _settleWrites();
    const closed = archiveStoredChatSession(IDENTITY, index, index.selectedId);
    const thread = { ...IDENTITY, sessionId: index.selectedId };
    ChatThreadStore.writeRecord({
      ...thread,
      messages: [{ role: "user", content: "kept" }],
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    deleteStoredChatSession(IDENTITY, closed, index.selectedId);
    await _settleWrites();

    expect(ChatThreadStore.readRecord(thread).messages).toEqual([
      { role: "user", content: "kept" },
    ]);
  });
});
