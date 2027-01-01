/**
 * Verifies what the chat panel shows while a computer's files are still being
 * read: `ChatSessionIndexProvider`, `ChatSessionsPlaceholder` and the case
 * draft hook over `LocalRecordCaches`.
 */
import { sleep } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { ChatSessionsPlaceholder } from "@/components/ChatPanel/ChatPanel/ChatSessionsPlaceholder";
import { ChatSessionIndexProvider } from "@/components/ChatPanel/ChatSessionProvider/ChatSessionIndexProvider";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { commitChatSessionIndex } from "@/components/ChatPanel/ChatSessionStore/ChatSessionStore";
import { act, fireEvent, render, renderHook, screen } from "@/test-utils";
import { CaseActivityDraftStorage } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";
import { useCaseActivityDraft } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/useCaseActivityDraft/useCaseActivityDraft";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { ReactElement, ReactNode } from "react";

const refs = vi.hoisted(() => {
  return {
    device: undefined as LocalDevice | undefined,
    userId: "ana" as string | undefined,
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
        return refs.device!.openStore({ person });
      },
    };
  },
);

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return refs.userId === undefined ? undefined : { id: refs.userId };
    },
  };
});

function Chats(): ReactNode {
  const sessions = useChatSessions();
  return sessions ? (
    <div data-testid="open-ids">{sessions.index.openIds.join(",")}</div>
  ) : (
    <ChatSessionsPlaceholder />
  );
}

function _renderChats(workspaceId: string): ReactElement {
  return (
    <ChatSessionIndexProvider workspaceId={workspaceId}>
      <Chats />
    </ChatSessionIndexProvider>
  );
}

async function _storeChat(options: {
  userId: string;
  workspaceId: string;
  sessionId: string;
}): Promise<void> {
  const { sessionId, ...owner } = options;
  commitChatSessionIndex(owner, {
    selectedId: sessionId,
    openIds: [sessionId],
    archivedIds: [],
    sessions: {
      [sessionId]: { id: sessionId, kind: "data", titleIsPlaceholder: true },
    },
  });
  await vi.waitFor(() => {
    expect(refs.device!.storedText()).toContain(sessionId);
  });
}

describe("chat hydration", () => {
  let device: LocalDevice;

  beforeEach(async () => {
    device = LocalDeviceFixture.create({
      project: "browser",
      workspaces: ["workspace-1", "workspace-2"],
    });
    refs.device = device;
    refs.userId = "ana";
    await _storeChat({
      userId: "ana",
      workspaceId: "workspace-1",
      sessionId: "ana-chat",
    });
    await _storeChat({
      userId: "ana",
      workspaceId: "workspace-2",
      sessionId: "ana-other-chat",
    });
    await _storeChat({
      userId: "ben",
      workspaceId: "workspace-1",
      sessionId: "ben-chat",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loader instead of an empty history until the chats are read", async () => {
    const letGo = device.hold("lists");
    render(_renderChats("workspace-1"));
    expect(screen.getByLabelText("Loading your chats")).toBeInTheDocument();
    expect(screen.queryByTestId("open-ids")).toBeNull();

    letGo();
    expect(await screen.findByTestId("open-ids")).toHaveTextContent(
      /^ana-chat$/,
    );
  });

  it("drops a load that finishes after somebody else signed in", async () => {
    const letGo = device.hold("lists");
    const { rerender } = render(_renderChats("workspace-1"));
    refs.userId = "ben";
    rerender(_renderChats("workspace-1"));
    letGo();

    expect(await screen.findByTestId("open-ids")).toHaveTextContent(
      /^ben-chat$/,
    );
    expect(
      LocalRecordCaches.read({
        owner: { userId: "ana", workspaceId: "workspace-1" },
        kind: "ChatSessionIndex",
        rowId: "index",
      }),
    ).toBeUndefined();
  });

  it("reads the chats again after leaving a workspace and coming back", async () => {
    const { rerender } = render(_renderChats("workspace-1"));
    await screen.findByTestId("open-ids");
    const letGo = device.hold("lists");
    rerender(_renderChats("workspace-2"));
    expect(screen.queryByTestId("open-ids")).toBeNull();
    rerender(_renderChats("workspace-1"));
    expect(screen.queryByTestId("open-ids")).toBeNull();

    letGo();
    expect(await screen.findByTestId("open-ids")).toHaveTextContent(
      /^ana-chat$/,
    );
  });

  it("says that the chats could not be opened and opens them on a retry", async () => {
    const stopFailing = device.fail({
      calls: "lists",
      prefix: "ChatSessionIndex/",
    });
    render(_renderChats("workspace-1"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not open the chats on this device",
    );
    expect(device.storedText()).toContain("ana-chat");

    stopFailing();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("open-ids")).toHaveTextContent(
      /^ana-chat$/,
    );
  });

  it("waits for the stored case draft before letting anybody write", async () => {
    const draft = {
      type: "doc" as const,
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Unsent" }] },
      ],
    };
    CaseActivityDraftStorage.save(
      { userId: "ana", workspaceId: "workspace-1", individualId: "case-1" },
      draft,
    );
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Unsent");
    });
    const letGo = device.hold("lists");
    const { result } = renderHook(() => {
      return useCaseActivityDraft(
        "workspace-1" as Workspace.Id,
        "case-1" as Individual.Id,
      );
    });
    expect(result.current.status).toBe("loading");

    await act(async () => {
      letGo();
    });
    await vi.waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
    expect(result.current.initialDraft).toEqual(draft);
  });

  it("does not bring back a draft whose post finishes while the drafts load", async () => {
    const posted = {
      type: "doc" as const,
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Posted" }] },
      ],
    };
    const scope = {
      userId: "ana",
      workspaceId: "workspace-1",
      individualId: "case-1",
    };
    const attempt = await CaseActivityDraftStorage.beginAttempt({
      scope,
      document: posted,
      bodyText: "Posted",
    });
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Posted");
    });
    const letListsGo = device.hold("lists");
    const letWritesGo = device.hold("writes");
    const { result } = renderHook(() => {
      return useCaseActivityDraft(
        "workspace-1" as Workspace.Id,
        "case-1" as Individual.Id,
      );
    });
    void CaseActivityDraftStorage.clearPosted({ scope, posted: attempt });
    await act(async () => {
      letListsGo();
      await sleep(0);
    });
    expect(result.current.status).toBe("loading");

    await act(async () => {
      letWritesGo();
    });
    await vi.waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
    expect(result.current.initialDraft).toBeUndefined();
  });
});
