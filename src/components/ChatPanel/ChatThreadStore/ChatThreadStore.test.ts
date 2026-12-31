// @vitest-environment jsdom
/** Behavioral tests for the live chat thread kept on this device. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { ChatThreadStore } from "./ChatThreadStore";
import type { ThreadMessageLike } from "@assistant-ui/react";

const WORKSPACE_ID = "ws-1";
const USER_ID = "user-1";
const LEGACY_THREAD_NAME = "ava.chat.thread.ws-1.user-1";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("ChatThreadStore", () => {
  it("round-trips committed messages including frozen view events", () => {
    const messages: ThreadMessageLike[] = [
      ChatViewEvent.makeThreadMessageLikeFromSnapshot({
        app: "data-explorer",
        route: "/acme/data-explorer",
      }),
      { role: "user", content: "count rows" },
      { role: "assistant", content: "42" },
    ];
    ChatThreadStore.write({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      messages,
    });
    expect(
      ChatThreadStore.read({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
      }),
    ).toEqual(messages);
  });

  it("does not persist a trailing pending view event", () => {
    const messages: ThreadMessageLike[] = [
      { role: "user", content: "count rows" },
      { role: "assistant", content: "42" },
      ChatViewEvent.makeThreadMessageLikeFromSnapshot({
        app: "dashboards",
        route: "/acme/dashboards",
      }),
    ];
    ChatThreadStore.write({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      messages,
    });
    expect(
      ChatThreadStore.read({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
      }),
    ).toEqual(messages.slice(0, 2));
  });

  it("returns an empty thread for missing or corrupt blobs", () => {
    expect(
      ChatThreadStore.read({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
      }),
    ).toEqual([]);
    window.localStorage.setItem(LEGACY_THREAD_NAME, "{not-json");
    expect(
      ChatThreadStore.read({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
      }),
    ).toEqual([]);
  });

  it("clear deletes the slot", () => {
    ChatThreadStore.write({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      messages: [{ role: "user", content: "hi" }],
    });
    ChatThreadStore.clear({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
    });
    expect(
      ChatThreadStore.read({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
      }),
    ).toEqual([]);
  });

  it("round-trips a query result part without storing rows", () => {
    const part = {
      type: "data" as const,
      name: "agent-query-result",
      data: {
        version: 1,
        sql: "SELECT 1",
        chartType: "table",
        title: "How many?",
        display: "embed",
      },
    };
    const messages: ThreadMessageLike[] = [
      { role: "user", content: "How many?" },
      { role: "assistant", content: [{ type: "text", text: "One." }, part] },
    ];
    ChatThreadStore.write({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      messages,
    });

    expect(
      ChatThreadStore.read({ workspaceId: WORKSPACE_ID, userId: USER_ID }),
    ).toEqual(messages);
    expect(window.localStorage.getItem(LEGACY_THREAD_NAME)).not.toContain(
      "rows",
    );
  });

  it("keeps two sessions' messages apart", () => {
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      messages: [{ role: "user", content: "alpha" }],
    });
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-b",
      messages: [{ role: "user", content: "beta" }],
    });
    expect(
      ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "session-a",
      }).messages,
    ).toEqual([{ role: "user", content: "alpha" }]);
  });

  it("round-trips the pending cards on the thread record", () => {
    const pendingClarification = {
      question: "Which year?",
      responseShape: { kind: "free_text" as const },
      turnNumber: 1 as const,
      auditId: "audit-1",
    };
    const pendingCaseTypeDraft = {
      name: "Measles",
      allowManualCreation: false,
      sourceDatasets: [],
      attributes: [],
      manualEntryAttributes: [],
    };
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      messages: [{ role: "user", content: "alpha" }],
      pendingClarification,
      pendingCaseTypeDraft,
    });
    expect(
      ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "session-a",
      }),
    ).toMatchObject({ pendingClarification, pendingCaseTypeDraft });
  });

  it("replaces only a changed card that the thread still holds", async () => {
    const thread = {
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
    };
    const messages: ThreadMessageLike[] = [{ role: "user", content: "alpha" }];
    const makeQuestion = (question: string) => {
      return {
        question,
        responseShape: { kind: "free_text" as const },
        turnNumber: 1 as const,
      };
    };
    const [first, second, third] = ["1?", "2?", "3?"].map(makeQuestion);
    ChatThreadStore.writeRecord({
      ...thread,
      messages,
      pendingClarification: first,
    });
    const replace = async (from: typeof first, to: typeof first) => {
      await ChatThreadStore.replaceCards({
        ...thread,
        from: { pendingClarification: from },
        to: { pendingClarification: to },
      });
      return ChatThreadStore.readRecord(thread);
    };

    expect(await replace(first, second)).toEqual({
      messages,
      pendingClarification: second,
    });
    expect(await replace(first, third)).toEqual({
      messages,
      pendingClarification: second,
    });
    expect(await replace(second, undefined)).toEqual({ messages });
  });

  it("stores no card for a thread that is not stored", async () => {
    await ChatThreadStore.replaceCards({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      from: {},
      to: {
        pendingCaseTypeDraft: {
          name: "Measles",
          allowManualCreation: false,
          sourceDatasets: [],
          attributes: [],
          manualEntryAttributes: [],
        },
      },
    });
    expect(window.localStorage).toHaveLength(0);
  });

  it("names a session's thread as this browser always has", () => {
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      messages: [{ role: "user", content: "alpha" }],
    });
    expect(
      window.localStorage.getItem("ava.chat.thread.ws-1.user-1.session-a"),
    ).toBe('{"messages":[{"role":"user","content":"alpha"}]}');
  });

  it("stores the approved wording without anything that came with it", () => {
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      messages: [
        {
          role: "assistant",
          content: "reply",
          metadata: {
            custom: {
              hostedUserMessage: {
                status: "approved",
                text: "approved wording",
                approvalHandle: "one-use-handle",
              },
            },
          },
        },
      ],
    });
    expect(
      ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "session-a",
      }).messages[0]?.metadata?.custom,
    ).toEqual({
      hostedUserMessage: { status: "approved", text: "approved wording" },
    });
  });

  it("stores nothing of a consent decision that is not valid", () => {
    ChatThreadStore.writeRecord({
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
      messages: [
        {
          role: "assistant",
          content: "reply",
          metadata: {
            custom: {
              hostedUserMessage: {
                status: "approved",
                text: 42,
                approvalHandle: "one-use-handle",
              },
              clarificationPresetLabel: "Queens",
            },
          },
        },
      ],
    });
    expect(
      window.localStorage.getItem("ava.chat.thread.ws-1.user-1.session-a"),
    ).not.toContain("one-use-handle");
    expect(
      ChatThreadStore.readRecord({
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        sessionId: "session-a",
      }).messages[0]?.metadata?.custom,
    ).toEqual({ clarificationPresetLabel: "Queens" });
  });

  it("keeps the text readable when storage refuses the write", async () => {
    const thread = {
      workspaceId: WORKSPACE_ID,
      userId: USER_ID,
      sessionId: "session-a",
    };
    const close = LocalRecordCaches.open(thread);
    await ChatThreadStore.writeRecord({
      ...thread,
      messages: [{ role: "user", content: "stored" }],
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const didWrite = await ChatThreadStore.writeRecord({
      ...thread,
      messages: [{ role: "user", content: "unsaved" }],
    });
    expect(didWrite).toBe(false);
    expect(ChatThreadStore.readRecord(thread).messages).toEqual([
      { role: "user", content: "unsaved" },
    ]);
    expect(
      window.localStorage.getItem("ava.chat.thread.ws-1.user-1.session-a"),
    ).toContain("stored");
    close();
  });
});
