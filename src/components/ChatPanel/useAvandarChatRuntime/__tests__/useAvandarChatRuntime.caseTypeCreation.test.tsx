/**
 * Creating a proposed case type takes time. When it is done, the proposal goes
 * from the chat where it was started and from no other, whoever is signed in
 * and whichever chat is open. The app is mounted as in
 * `useAvandarChatRuntime.workspaceSwitch.test.tsx`, with the real card.
 */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeDraft } from "@/components/ChatPanel/CaseTypeDraftBlock/__tests__/CaseTypeDraftBlock.fixtures";
import {
  addChatSession,
  createChatSessionIndex,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import { commitChatSessionIndex } from "@/components/ChatPanel/ChatSessionStore/ChatSessionStore";
import {
  USER_ID,
  WORKSPACE_A,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures";
import {
  renderAppAt,
  resetHarness,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.harness";
import {
  harness,
  signInAs,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.mocks";
import type { ChatProposedCaseType } from "$/types/chat.types";

const { applyCreatedCaseTypesMock } = vi.hoisted(() => {
  return { applyCreatedCaseTypesMock: vi.fn() };
});

vi.mock(
  "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes",
  () => {
    return { applyCreatedCaseTypes: applyCreatedCaseTypesMock };
  },
);

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { CATALOG_DATASETS } =
    await import("@/components/ChatPanel/CaseTypeDraftBlock/__tests__/CaseTypeDraftBlock.fixtures");
  return {
    DatasetClient: {
      useGetAllDatasetsWithColumns: () => {
        return [CATALOG_DATASETS];
      },
    },
  };
});

// A Mantine toast leaves a timer that can outlive this file.
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

const BEN_ID = "22222222-2222-4222-8222-222222222222";
const ANA = { workspaceId: WORKSPACE_A.id, userId: USER_ID };
const BEN = { workspaceId: WORKSPACE_A.id, userId: BEN_ID };
const FIRST_CHAT = { ...ANA, sessionId: "s1" };
const OTHER_CHAT = { ...ANA, sessionId: "s2" };
const DRAFT = makeDraft();
const OTHER_DRAFT = { ...makeDraft(), name: "Clinic visit" };

type Chat = Readonly<{
  workspaceId: string;
  userId: string;
  sessionId: string;
}>;

function _getThreadName(chat: Chat): string {
  return `ava.chat.thread.${chat.workspaceId}.${chat.userId}.${chat.sessionId}`;
}

function _storeDraft(
  options: Readonly<{ chat: Chat; draft?: ChatProposedCaseType }>,
): void {
  const { chat, draft } = options;
  window.localStorage.setItem(
    _getThreadName(chat),
    JSON.stringify({
      messages: [
        { id: "m1", role: "user", content: [{ type: "text", text: "Hello" }] },
      ],
      pendingCaseTypeDraft: draft,
    }),
  );
}

/** Reads a chat's proposal from the browser itself, past everything cached. */
function _readDraft(chat: Chat): ChatProposedCaseType | undefined {
  const text = window.localStorage.getItem(_getThreadName(chat));
  return JSON.parse(text ?? "{}").pendingCaseTypeDraft;
}

function _selectChat(sessionId: string): void {
  act(() => {
    harness.sessions!.selectSession(sessionId);
  });
}

async function _waitForCard(name: string): Promise<void> {
  await waitFor(() => {
    expect(screen.getByLabelText("Name")).toHaveValue(name);
  });
}

/** Presses the create button of the first chat's card. */
async function _startCreation(): Promise<{
  finish: () => Promise<void>;
  fail: () => Promise<void>;
}> {
  const creation = Promise.withResolvers<void>();
  applyCreatedCaseTypesMock.mockReturnValueOnce(creation.promise);
  await renderAppAt("/alpha/data-explorer");
  await _waitForCard(DRAFT.name);
  fireEvent.click(screen.getByRole("button", { name: "Create case type" }));
  expect(applyCreatedCaseTypesMock).toHaveBeenCalledTimes(1);
  return {
    finish: async () => {
      await act(async () => {
        creation.resolve();
      });
    },
    fail: async () => {
      await act(async () => {
        creation.reject(new Error("offline"));
      });
    },
  };
}

beforeEach(() => {
  resetHarness();
  harness.isDraftCardShown = true;
  applyCreatedCaseTypesMock.mockReset();
  commitChatSessionIndex(
    ANA,
    addChatSession(createChatSessionIndex({ id: "s2", kind: "data" }), {
      id: "s1",
      kind: "data",
    }),
  );
  _storeDraft({ chat: FIRST_CHAT, draft: DRAFT });
  _storeDraft({ chat: OTHER_CHAT, draft: OTHER_DRAFT });
});

afterEach(() => {
  cleanup();
});

describe("creating a proposed case type", () => {
  it("removes the proposal from its open chat", async () => {
    const { finish } = await _startCreation();
    await finish();
    expect(harness.chatPanelState?.pendingCaseTypeDraft).toBeUndefined();
    expect(_readDraft(FIRST_CHAT)).toBeUndefined();
  });

  it("keeps the proposal when creating it fails", async () => {
    const { fail } = await _startCreation();
    await fail();
    await _waitForCard(DRAFT.name);
    expect(_readDraft(FIRST_CHAT)).toEqual(DRAFT);
  });

  // The second chat can hold a proposal with the very same content.
  it.each([OTHER_DRAFT, DRAFT])(
    "removes it only from its own chat after a switch to another ($name)",
    async (otherDraft) => {
      _storeDraft({ chat: OTHER_CHAT, draft: otherDraft });
      const { finish } = await _startCreation();
      _selectChat("s2");
      await _waitForCard(otherDraft.name);
      await finish();
      expect(harness.chatPanelState?.pendingCaseTypeDraft).toEqual(otherDraft);
      expect(_readDraft(OTHER_CHAT)).toEqual(otherDraft);
      expect(_readDraft(FIRST_CHAT)).toBeUndefined();

      _selectChat("s1");
      await waitFor(() => {
        expect(harness.sessions!.index.selectedId).toBe("s1");
        expect(harness.chatPanelState?.pendingCaseTypeDraft).toBeUndefined();
      });
      expect(_readDraft(OTHER_CHAT)).toEqual(otherDraft);
    },
  );

  it("removes it from its chat when that was left and opened again", async () => {
    const { finish } = await _startCreation();
    _selectChat("s2");
    await _waitForCard(OTHER_DRAFT.name);
    _selectChat("s1");
    await _waitForCard(DRAFT.name);
    await finish();
    expect(harness.chatPanelState?.pendingCaseTypeDraft).toBeUndefined();
    expect(_readDraft(FIRST_CHAT)).toBeUndefined();
    expect(_readDraft(OTHER_CHAT)).toEqual(OTHER_DRAFT);
  });

  it("removes it when the creation finishes while another chat opens", async () => {
    const { finish } = await _startCreation();
    await act(async () => {
      harness.sessions!.selectSession("s2");
      await finish();
    });
    await _waitForCard(OTHER_DRAFT.name);
    expect(_readDraft(FIRST_CHAT)).toBeUndefined();
    expect(_readDraft(OTHER_CHAT)).toEqual(OTHER_DRAFT);
  });

  it("keeps a different proposal that the chat holds by then", async () => {
    const { finish } = await _startCreation();
    act(() => {
      harness.chatPanelDispatch!.setPendingCaseTypeDraft(OTHER_DRAFT);
    });
    await finish();
    expect(harness.chatPanelState?.pendingCaseTypeDraft).toEqual(OTHER_DRAFT);
    expect(_readDraft(FIRST_CHAT)).toEqual(OTHER_DRAFT);
  });

  it("leaves the proposal of a person who signed in meanwhile", async () => {
    const bensChat = { ...BEN, sessionId: "s1" };
    commitChatSessionIndex(
      BEN,
      createChatSessionIndex({ id: "s1", kind: "data" }),
    );
    _storeDraft({ chat: bensChat, draft: OTHER_DRAFT });
    const { finish } = await _startCreation();
    act(() => {
      signInAs(BEN_ID);
    });
    await _waitForCard(OTHER_DRAFT.name);
    await finish();
    expect(harness.chatPanelState?.pendingCaseTypeDraft).toEqual(OTHER_DRAFT);
    expect(_readDraft(bensChat)).toEqual(OTHER_DRAFT);
    expect(_readDraft(FIRST_CHAT)).toBeUndefined();
  });
});
