import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { render, renderHook, screen } from "@/test-utils";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import { CaseActivityDraftStorage } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";
import { useCaseActivityDraft } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/useCaseActivityDraft/useCaseActivityDraft";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
/**
 * Verifies what `CaseActivityComposer` does when the draft on this computer
 * cannot be read, over storage that answers later than a browser's.
 */
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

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

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "u1" };
    },
  };
});

const WORKSPACE_ID = "w1" as Workspace.Id;
const CASE_ID = "i1" as Individual.Id;

function _document(text: string): RichTextDocument.T {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function _wrapper({ children }: { children: ReactNode }): ReactElement {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}

function _renderComposer(): RenderResult {
  return render(
    <CaseActivityComposer
      workspaceId={WORKSPACE_ID}
      individualId={CASE_ID}
      mentionCandidates={[]}
    />,
    { wrapper: _wrapper },
  );
}

describe("CaseActivityComposer with a draft that cannot be read", () => {
  let device: LocalDevice;
  let stopFailing: () => void;

  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    device = LocalDeviceFixture.create({
      project: "browser",
      workspaces: [WORKSPACE_ID],
    });
    deviceRef.current = device;
    CaseActivityDraftStorage.save(
      { userId: "u1", workspaceId: WORKSPACE_ID, individualId: CASE_ID },
      _document("Unsent contact list"),
    );
    await vi.waitFor(() => {
      expect(device.storedText()).toContain("Unsent contact list");
    });
    stopFailing = device.fail({
      calls: "lists",
      prefix: "CaseActivityDraft/",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says so instead of showing an empty box", async () => {
    _renderComposer();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not check for an unsent update",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Post" })).toBeNull();
  });

  it("keeps the stored draft when something is written before it is read", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { result, unmount } = renderHook(() => {
        return useCaseActivityDraft(WORKSPACE_ID, CASE_ID);
      });
      await vi.waitFor(() => {
        expect(
          LocalRecordCaches.getStatus({
            userId: "u1",
            workspaceId: WORKSPACE_ID,
          }),
        ).toBe("failed");
      });
      act(() => {
        result.current.saveDraft(_document("Typed over it"));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      unmount();
      await vi.advanceTimersByTimeAsync(10);
    } finally {
      vi.useRealTimers();
    }

    expect(device.storedText()).toContain("Unsent contact list");
    expect(device.storedText()).not.toContain("Typed over it");
  });

  it("fills the box with the stored draft after a retry that works", async () => {
    _renderComposer();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    stopFailing();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Unsent contact list")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(device.storedText()).toContain("Unsent contact list");
  });
});
