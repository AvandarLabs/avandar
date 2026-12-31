/**
 * The question or case type that a chat waits on is stored as soon as it
 * changes, so a restart shows what the panel showed. The app is mounted as in
 * `useAvandarChatRuntime.workspaceSwitch.test.tsx`, and storage is read while
 * the chat stays open, because closing it saves the chat once more.
 */
import { Model } from "@avandar/models";
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import {
  addChatSession,
  createChatSessionIndex,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import { commitChatSessionIndex } from "@/components/ChatPanel/ChatSessionStore/ChatSessionStore";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  USER_ID,
  WORKSPACE_A,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures";
import {
  getThreadTexts,
  renderAppAt,
  resetHarness,
  sendChatMessage,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.harness";
import {
  apiPostMock,
  harness,
  signInAs,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.mocks";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  StoredChatCards,
  StoredChatThread,
} from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";

const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const ANA = { workspaceId: WORKSPACE_A.id, userId: USER_ID };
const BEN = { workspaceId: WORKSPACE_A.id, userId: OTHER_USER_ID };
const QUESTION = {
  question: "Which year?",
  responseShape: { kind: "free_text" as const },
  turnNumber: 1 as const,
};
const NEXT_QUESTION = { ...QUESTION, question: "Which region?" };
const DRAFT = {
  name: "Outbreak",
  allowManualCreation: false,
  sourceDatasets: [],
  attributes: [],
  manualEntryAttributes: [],
};
const DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: "00000000-0000-4000-8000-000000000001",
  subId: null,
};
const STORED_MESSAGE = {
  id: "stored-message",
  role: "user" as const,
  content: [{ type: "text" as const, text: "Count the visits" }],
  metadata: { custom: {} },
};

function _makeReply(
  reply: Partial<Pick<ChatResponse.T, "clarification" | "proposedCaseType">>,
): ChatResponse.T {
  return Model.make("ChatResponse", { assistantText: "Noted.", ...reply });
}

/** Sends a message and waits until the reply and its cards are shown. */
async function _getReply(
  reply: Parameters<typeof _makeReply>[0],
): Promise<void> {
  apiPostMock.mockResolvedValueOnce(_makeReply(reply));
  await sendChatMessage("Go on");
}

/** Takes the open question or case type off the panel, as its card does. */
function _removeCard(card: keyof StoredChatCards): void {
  act(() => {
    if (card === "pendingClarification") {
      harness.chatPanelDispatch!.setPendingClarification(undefined);
    } else {
      harness.chatPanelDispatch!.setPendingCaseTypeDraft(undefined);
    }
  });
}

function _getThreadName(
  chat: Readonly<{ workspaceId: string; userId: string; sessionId: string }>,
): string {
  return `ava.chat.thread.${chat.workspaceId}.${chat.userId}.${chat.sessionId}`;
}

/** Reads a chat from the browser itself, past everything kept in memory. */
function _readFromBrowser(
  chat: Parameters<typeof _getThreadName>[0],
): StoredChatThread | undefined {
  const text = window.localStorage.getItem(_getThreadName(chat));
  return text === null ? undefined : (JSON.parse(text) as StoredChatThread);
}

/** Starts the app again with what was stored while the chat was open. */
async function _restart(): Promise<void> {
  const stored = Object.entries({ ...window.localStorage });
  cleanup();
  window.localStorage.clear();
  stored.forEach(([name, text]) => {
    window.localStorage.setItem(name, text);
  });
  delete harness.runtime;
  await renderAppAt("/alpha/data-explorer");
}

/** Stores chat `s1` with the given cards, and `s2`. Chat `s1` is selected. */
function _storeChats(
  options: Readonly<{
    owner: typeof ANA | typeof BEN;
    s1?: StoredChatCards;
  }>,
): void {
  const { owner, s1 } = options;
  commitChatSessionIndex(
    owner,
    addChatSession(createChatSessionIndex({ id: "s2", kind: "data" }), {
      id: "s1",
      kind: "data",
    }),
  );
  Object.entries({ s1, s2: {} }).forEach(([sessionId, cards]) => {
    void ChatThreadStore.writeRecord({
      ...owner,
      sessionId,
      messages: [STORED_MESSAGE],
      ...cards,
    });
  });
}

async function _openChat(sessionId: string): Promise<void> {
  act(() => {
    harness.sessions!.selectSession(sessionId);
  });
  await waitFor(() => {
    expect(harness.sessions!.index.selectedId).toBe(sessionId);
  });
}

function _getShownCards(): StoredChatCards {
  const { pendingClarification, pendingCaseTypeDraft } =
    harness.chatPanelState!;
  return { pendingClarification, pendingCaseTypeDraft };
}

async function _waitForCards(cards: Readonly<StoredChatCards>): Promise<void> {
  await waitFor(() => {
    expect(_getShownCards()).toMatchObject(cards);
  });
}

beforeEach(() => {
  resetHarness();
  apiPostMock.mockResolvedValue({ title: "Visits" });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("pending cards after a restart", () => {
  beforeEach(() => {
    _storeChats({ owner: ANA });
  });

  it("shows the question that the last reply asked", async () => {
    await renderAppAt("/alpha/data-explorer");
    await _getReply({ clarification: QUESTION });
    await _restart();
    await expect(
      _waitForCards({ pendingClarification: QUESTION }),
    ).resolves.toBeUndefined();
  });

  it("shows the second question after the first was answered", async () => {
    await renderAppAt("/alpha/data-explorer");
    await _getReply({ clarification: QUESTION });
    _removeCard("pendingClarification");
    await _getReply({ clarification: NEXT_QUESTION });
    await _restart();
    await expect(
      _waitForCards({ pendingClarification: NEXT_QUESTION }),
    ).resolves.toBeUndefined();
  });

  it("shows the case type that the last reply proposed", async () => {
    await renderAppAt("/alpha/data-explorer");
    await _getReply({ proposedCaseType: DRAFT });
    await _restart();
    await expect(
      _waitForCards({ pendingCaseTypeDraft: DRAFT }),
    ).resolves.toBeUndefined();
  });

  it("shows the card of the first reply in a new chat", async () => {
    window.localStorage.clear();
    await renderAppAt("/alpha/data-explorer");
    await _getReply({ clarification: QUESTION, proposedCaseType: DRAFT });
    await _restart();
    await expect(
      _waitForCards({
        pendingClarification: QUESTION,
        pendingCaseTypeDraft: DRAFT,
      }),
    ).resolves.toBeUndefined();
  });

  it("shows no question after it got an answer and a plain reply", async () => {
    await renderAppAt("/alpha/data-explorer");
    await _getReply({ clarification: QUESTION });
    _removeCard("pendingClarification");
    await _getReply({});
    await _restart();
    await waitFor(() => {
      expect(getThreadTexts()).toContain("Count the visits");
    });
    expect(_getShownCards().pendingClarification).toBeUndefined();
  });

  it.each(["pendingClarification", "pendingCaseTypeDraft"] as const)(
    "shows no %s that was taken off after a later turn stored it",
    async (card) => {
      _storeChats({
        owner: ANA,
        s1: { pendingClarification: QUESTION, pendingCaseTypeDraft: DRAFT },
      });
      await renderAppAt("/alpha/data-explorer");
      await waitFor(() => {
        expect(_getShownCards()[card]).toBeDefined();
      });
      _removeCard(card);
      await _restart();
      await waitFor(() => {
        expect(getThreadTexts()).toContain("Count the visits");
      });
      expect(_getShownCards()).toEqual({
        pendingClarification: QUESTION,
        pendingCaseTypeDraft: DRAFT,
        [card]: undefined,
      });
    },
  );
});

describe("storing a pending card while its chat is open", () => {
  const chat = { ...ANA, sessionId: "s1" };

  it("leaves the messages, a consent decision and the tray as they were", async () => {
    _storeChats({ owner: ANA, s1: { pendingCaseTypeDraft: DRAFT } });
    const messages = [
      STORED_MESSAGE,
      HostedUserMessage.markDecision(
        { ...STORED_MESSAGE, id: "reply", role: "assistant" as const },
        { status: "approved", text: "Count all visits" },
      ),
    ];
    window.localStorage.setItem(
      _getThreadName(chat),
      JSON.stringify({ messages, pendingCaseTypeDraft: DRAFT }),
    );
    void ChatContextTrayStore.write({ ...chat, refs: [DATASET_REF] });
    await renderAppAt("/alpha/data-explorer");
    await waitFor(() => {
      expect(harness.chatPanelState).toMatchObject({
        pendingCaseTypeDraft: DRAFT,
        contextTray: [DATASET_REF],
      });
    });
    const stored = { ...window.localStorage };
    _removeCard("pendingCaseTypeDraft");
    expect({ ...window.localStorage }).toEqual({
      ...stored,
      [_getThreadName(chat)]: JSON.stringify({ messages }),
    });
  });

  it("stores nothing of a turn that still runs", async () => {
    _storeChats({ owner: ANA, s1: { pendingCaseTypeDraft: DRAFT } });
    const reply = Promise.withResolvers<unknown>();
    await renderAppAt("/alpha/data-explorer");
    await _waitForCards({ pendingCaseTypeDraft: DRAFT });
    apiPostMock.mockReturnValueOnce(reply.promise);
    act(() => {
      harness.runtime!.thread.append("Half a turn");
    });
    _removeCard("pendingCaseTypeDraft");
    expect(harness.runtime!.thread.getState().isRunning).toBe(true);
    expect(_readFromBrowser(chat)).toEqual({ messages: [STORED_MESSAGE] });

    reply.resolve(_makeReply({}));
    await waitFor(() => {
      expect(JSON.stringify(_readFromBrowser(chat))).toContain("Half a turn");
    });
    expect(_readFromBrowser(chat)?.pendingCaseTypeDraft).toBeUndefined();
  });

  it("does not bring back a chat that was deleted", async () => {
    _storeChats({ owner: ANA, s1: { pendingCaseTypeDraft: DRAFT } });
    await renderAppAt("/alpha/data-explorer");
    await _waitForCards({ pendingCaseTypeDraft: DRAFT });
    window.localStorage.removeItem(_getThreadName(chat));
    _removeCard("pendingCaseTypeDraft");
    expect(_readFromBrowser(chat)).toBeUndefined();
  });

  it("keeps a newer card that another tab stored", async () => {
    _storeChats({ owner: ANA, s1: { pendingClarification: QUESTION } });
    await renderAppAt("/alpha/data-explorer");
    await _waitForCards({ pendingClarification: QUESTION });
    const stored = {
      messages: [STORED_MESSAGE],
      pendingClarification: NEXT_QUESTION,
    };
    window.localStorage.setItem(_getThreadName(chat), JSON.stringify(stored));
    _removeCard("pendingClarification");
    expect(_readFromBrowser(chat)).toEqual(stored);
  });
});

describe("pending cards when another chat opens", () => {
  /** Collects every card that is written, by the chat it is written to. */
  const recordWrites = () => {
    const writes: Array<{ name: string; cards: StoredChatCards }> = [];
    // The test DOM keeps the method of its first call, so a spy on the
    // prototype would see nothing here.
    const setItem = window.localStorage.setItem;
    vi.spyOn(window.localStorage, "setItem").mockImplementation(
      (name, text) => {
        if (name.startsWith("ava.chat.thread.")) {
          const { messages: _messages, ...cards } = JSON.parse(
            text,
          ) as StoredChatThread;
          writes.push({ name, cards });
        }
        setItem(name, text);
      },
    );
    return writes;
  };

  it("never writes the card of one chat into the other", async () => {
    _storeChats({ owner: ANA, s1: { pendingClarification: QUESTION } });
    await renderAppAt("/alpha/data-explorer");
    await _waitForCards({ pendingClarification: QUESTION });
    const writes = recordWrites();
    await _openChat("s2");
    await _waitForCards({ pendingClarification: undefined });
    await _openChat("s1");
    await _waitForCards({ pendingClarification: QUESTION });
    await _openChat("s2");

    expect(writes).not.toEqual([]);
    writes.forEach(({ name, cards }) => {
      expect(cards).toEqual(
        name.endsWith(".s1") ? { pendingClarification: QUESTION } : {},
      );
    });
  });

  it("never writes the card of one person into the other's chat", async () => {
    _storeChats({ owner: ANA, s1: { pendingCaseTypeDraft: DRAFT } });
    _storeChats({ owner: BEN });
    await renderAppAt("/alpha/data-explorer");
    await _waitForCards({ pendingCaseTypeDraft: DRAFT });
    const writes = recordWrites();
    act(() => {
      signInAs(OTHER_USER_ID);
    });
    await waitFor(() => {
      expect(harness.sessions).toBeDefined();
      expect(_getShownCards().pendingCaseTypeDraft).toBeUndefined();
    });
    act(() => {
      signInAs(USER_ID);
    });
    await _waitForCards({ pendingCaseTypeDraft: DRAFT });

    expect(writes).not.toEqual([]);
    writes.forEach(({ name, cards }) => {
      expect(cards).toEqual(
        name.includes(USER_ID) ? { pendingCaseTypeDraft: DRAFT } : {},
      );
    });
  });
});
