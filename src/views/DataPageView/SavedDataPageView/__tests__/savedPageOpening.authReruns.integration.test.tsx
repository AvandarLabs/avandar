import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { emitSavedPageAuth } from "./savedPageAccessFixture";
import {
  causeSavedPageConflict,
  DataPageDocument,
  DataPageDraftClient,
  draftFixtureState,
  mocks,
  openSavedPage,
  OTHER_ACCOUNT_ID,
  USER_ID,
} from "./savedPageOpeningFixture";

async function _openWithAuth() {
  const onWorkspaceLoad = vi.fn();
  const result = await openSavedPage({ authReruns: { onWorkspaceLoad } });
  await screen.findByRole("textbox", { name: "Page title" });
  expect(onWorkspaceLoad).toHaveBeenCalled();
  onWorkspaceLoad.mockClear();
  return { ...result, onWorkspaceLoad };
}

async function _sameAccountEvent(): Promise<void> {
  await act(async () => {
    emitSavedPageAuth({ event: "SIGNED_IN", accountId: USER_ID });
  });
}

it.each(["draft failure", "access removed"] as const)(
  "keeps a held version across a same-account auth event with %s",
  async (cause) => {
    const { router } = await _openWithAuth();
    await causeSavedPageConflict("Held words");
    fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
    await screen.findByText(/Yours is still here/);
    const editor = mocks.session!.editor;
    const invalidate = vi.spyOn(router, "invalidate");
    const workspaceRefresh = vi.spyOn(AvaQueryClient, "invalidateQueries");
    if (cause === "draft failure") {
      vi.mocked(DataPageDraftClient.hasDraft).mockRejectedValueOnce(
        new Error("Draft check unavailable"),
      );
    } else {
      mocks.canAccess.mockResolvedValue(false);
    }
    await _sameAccountEvent();
    expect(invalidate).not.toHaveBeenCalled();
    expect(workspaceRefresh).toHaveBeenCalled();
    expect(mocks.session!.editor).toBe(editor);
    expect(screen.getByText(/Yours is still here/)).toBeVisible();
  },
);

it.each([false, true])(
  "keeps edits when a workspace refresh would fail, with existing edits %s",
  async (editedBeforeAuth) => {
    const { onWorkspaceLoad, router } = await _openWithAuth();
    const content = screen.getByLabelText("Page content");
    const editor = mocks.session!.editor;
    if (editedBeforeAuth) {
      act(() => {
        editor.commands.insertContent("My pending words");
      });
    }
    onWorkspaceLoad.mockImplementation(() => {
      throw new Error("Workspace unavailable");
    });
    const invalidate = vi.spyOn(router, "invalidate");
    await _sameAccountEvent();
    expect(invalidate).not.toHaveBeenCalled();
    expect(onWorkspaceLoad).not.toHaveBeenCalled();
    if (!editedBeforeAuth) {
      act(() => {
        editor.commands.insertContent("My pending words");
      });
    }
    expect(content).toHaveTextContent("My pending words");
    expect(mocks.session!.editor).toBe(editor);
  },
);

it("resumes same-account reruns when the saved page closes", async () => {
  const { router, onWorkspaceLoad } = await _openWithAuth();
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  await screen.findByText("Dashboard list");
  onWorkspaceLoad.mockClear();
  await _sameAccountEvent();
  await waitFor(() => {
    return expect(onWorkspaceLoad).toHaveBeenCalled();
  });
});

it("reruns for a different account and clears its predecessor's text on sign-out", async () => {
  await _openWithAuth();
  await causeSavedPageConflict("Private text");
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Second account" },
  };
  await act(async () => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    draftFixtureState.announceAccount();
  });
  await screen.findByDisplayValue("Second account");
  expect(screen.queryByText("Private text")).toBeNull();
  mocks.getCurrentSession.mockResolvedValue(undefined);
  await act(async () => {
    emitSavedPageAuth({ event: "SIGNED_OUT", accountId: undefined });
  });
  await screen.findByText("Sign-in destination");
  expect(screen.queryByDisplayValue("Second account")).toBeNull();
});

it("still reruns while the old-format editor is open", async () => {
  const onWorkspaceLoad = vi.fn();
  draftFixtureState.hasDraft = false;
  const readPage = mocks.getById.getMockImplementation()!;
  mocks.getById.mockImplementation(async (args) => {
    return {
      ...(await readPage(args)),
      config: { content: [], root: {} },
    };
  });
  await openSavedPage({ authReruns: { onWorkspaceLoad } });
  await screen.findByText("Legacy editor");
  onWorkspaceLoad.mockClear();
  await _sameAccountEvent();
  await waitFor(() => {
    return expect(onWorkspaceLoad).toHaveBeenCalled();
  });
});
