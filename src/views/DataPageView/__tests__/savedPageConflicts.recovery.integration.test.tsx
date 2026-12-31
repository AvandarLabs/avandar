import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  createTestClient,
  USER_ID,
  DataPageDraftClient,
  openConflictEditor,
  triggerEditorConflict,
  conflictFixtureState,
} from "./savedPageConflictFixture";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

it("defers a delayed conflict's focus until the leave dialog releases it once", async () => {
  const pending = Promise.withResolvers<SaveDataPageResult>();
  const { router } = await openConflictEditor({
    save: () => {
      return pending.promise;
    },
  });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent(
      "My late conflict",
    );
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100);
  });
  const dialog = screen.getByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  const stay = within(dialog).getByRole("button", { name: "Stay" });
  act(() => {
    stay.focus();
  });
  expect(document.activeElement).toBe(stay);
  const focusedAlerts: Element[] = [];
  const rememberFocus = (event: FocusEvent) => {
    if (
      event.target instanceof Element &&
      event.target.getAttribute("role") === "alert"
    ) {
      focusedAlerts.push(event.target);
    }
  };
  document.addEventListener("focusin", rememberFocus, true);
  try {
    await act(async () => {
      pending.resolve({ status: "stale" });
      await vi.advanceTimersByTimeAsync(0);
    });
    const band = screen.getByRole("alert");
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(focusedAlerts).toHaveLength(0);
    expect(document.activeElement).toBe(stay);
    expect(
      JSON.stringify(
        conflictFixtureState.session!.heldVersions.versions[0]?.document,
      ),
    ).toContain("My late conflict");
    expect(screen.queryByText("Destination")).toBeNull();

    fireEvent.click(stay);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(band);
    expect(focusedAlerts).toEqual([band]);
    const showTheirs = within(band).getByRole("button", {
      name: "Show their version",
    });
    act(() => {
      showTheirs.focus();
      void router.navigate({ href: "/next" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Stay" }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(document.activeElement).toBe(showTheirs);
    expect(focusedAlerts).toEqual([band]);
    expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
    expect(screen.queryByText("Destination")).toBeNull();
  } finally {
    document.removeEventListener("focusin", rememberFocus, true);
  }
});

it("keeps the leave guard active while the newer page is still loading", async () => {
  const { store, router } = await openConflictEditor();
  await triggerEditorConflict();
  const pending =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["load"]>>>();
  store.load.mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  act(() => {
    void router.navigate({ href: "/next" });
  });
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your version?")).toBeTruthy();
  expect(screen.queryByText("Destination")).toBeNull();
});

it("names another tab or device when this account saved the conflicting revision", async () => {
  await openConflictEditor({
    save: async () => {
      return { status: "stale", updatedBy: "account-a" as User.Id };
    },
  });
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("My edit");
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  expect(
    await screen.findByText(
      "This page was changed in another tab or on another device.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Someone else changed this page")).toBeNull();
});

it("keeps the generic conflict wording for a different author", async () => {
  await openConflictEditor({
    save: async () => {
      return { status: "stale", updatedBy: "account-b" as User.Id };
    },
  });
  await triggerEditorConflict();
  expect(
    screen.queryByText(
      "This page was changed in another tab or on another device.",
    ),
  ).toBeNull();
});

it("continues to protect a held version after a failed reload", async () => {
  const { store, router } = await openConflictEditor();
  await triggerEditorConflict();
  store.load.mockRejectedValueOnce(new Error("offline"));
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByRole("button", { name: "Try again" });
  act(() => {
    void router.navigate({ href: "/next" });
  });
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(screen.queryByText("Destination")).toBeNull();
});

it("Escape stays while a copy is still being stored", async () => {
  const { router } = await openConflictEditor();
  await triggerEditorConflict();
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  vi.mocked(DataPageDraftClient.createPageCopy).mockReturnValueOnce(
    pending.promise,
  );
  act(() => {
    void router.navigate({ href: "/next" });
  });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Keep mine as a copy" }),
  );
  fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  pending.resolve("copy" as DataPageIdentity["dataPageId"]);
  await act(async () => {
    await pending.promise;
  });
  expect(screen.queryByText("Destination")).toBeNull();
});

it.each(["success", "failure"] as const)(
  "shares one copy RPC between the dismissed leave dialog and the conflict band on %s",
  async (outcome) => {
    conflictFixtureState.accountId = USER_ID;
    const { client, rpc, completeRequest, response } = createTestClient();
    vi.mocked(DataPageDraftClient.createPageCopy).mockImplementation(
      client.createPageCopy,
    );
    const pending = Promise.withResolvers<typeof response>();
    completeRequest.mockReturnValueOnce(pending.promise);
    const { router, onOpenCopy } = await openConflictEditor();
    await triggerEditorConflict();
    act(() => {
      void router.navigate({ href: "/next" });
    });
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Keep mine as a copy" }),
    );
    await waitFor(() => {
      return expect(rpc).toHaveBeenCalledWith(
        "rpc_data_pages__create_copy",
        expect.anything(),
      );
    });
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    await waitFor(() => {
      return expect(screen.queryByRole("dialog")).toBeNull();
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Keep mine as a copy" }),
      );
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(onOpenCopy).not.toHaveBeenCalled();
    expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
    if (outcome === "failure") {
      await act(async () => {
        pending.reject(new Error("offline"));
      });
      await screen.findByText(/We couldn't confirm the copy/);
      expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(
        1,
      );
      expect(onOpenCopy).not.toHaveBeenCalled();
      response.data = "retry";
      fireEvent.click(
        screen.getByRole("button", { name: "Keep mine as a copy" }),
      );
      await waitFor(() => {
        return expect(onOpenCopy).toHaveBeenCalledWith({
          dataPageId: "retry",
          missingPictureCount: 0,
        });
      });
      expect(rpc).toHaveBeenCalledTimes(2);
    } else {
      await act(async () => {
        pending.resolve({ data: "copy", error: null });
      });
      expect(onOpenCopy).toHaveBeenCalledWith({
        dataPageId: "copy",
        missingPictureCount: 0,
      });
      expect(rpc).toHaveBeenCalledTimes(1);
    }
    expect(onOpenCopy).toHaveBeenCalledTimes(1);
    expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(0);
    expect(screen.queryByText("Destination")).toBeNull();
  },
);
