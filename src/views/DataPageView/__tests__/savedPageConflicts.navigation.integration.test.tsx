import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  DataPageDraftClient,
  openConflictEditor,
  triggerEditorConflict,
  conflictFixtureState,
} from "./savedPageConflictFixture";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

it("retries only the failed copy before reaching the original destination", async () => {
  const { router, onCopiesSaved } = await openConflictEditor();
  await triggerEditorConflict("First");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await triggerEditorConflict("Second");
  vi.mocked(DataPageDraftClient.createPageCopy)
    .mockResolvedValueOnce("copy" as DataPageIdentity["dataPageId"])
    .mockRejectedValueOnce(new Error("offline"));
  act(() => {
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Keep them as copies",
    }),
  );
  await screen.findByText(/We couldn't confirm the copy/);
  expect(screen.queryByText("Destination")).toBeNull();
  expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  const copiedDocuments = vi
    .mocked(DataPageDraftClient.createPageCopy)
    .mock.calls.map(([request]) => {
      return request.document;
    });
  expect(JSON.stringify(copiedDocuments[0])).toContain("First");
  expect(JSON.stringify(copiedDocuments[1])).toContain("Second");
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "retry-copy" as DataPageIdentity["dataPageId"],
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Keep mine as a copy",
    }),
  );
  await screen.findByText("Destination");
  expect(router.state.location.pathname).toBe("/next");
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(3);
  expect(
    vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[2]?.[0].document,
  ).toEqual(copiedDocuments[1]);
  expect(
    onCopiesSaved.mock.calls.flatMap(([copies]) => {
      return copies;
    }),
  ).toEqual([
    { dataPageId: "copy", name: "Meals (copy)", missingPictureCount: 0 },
    { dataPageId: "retry-copy", name: "Meals (copy)", missingPictureCount: 0 },
  ]);
});

it("has no copy action at the development address and protects held versions on tab close", async () => {
  const { router } = await openConflictEditor({ dev: true, browser: true });
  await triggerEditorConflict();
  expect(
    screen.queryByRole("button", { name: "Keep mine as a copy" }),
  ).toBeNull();
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  act(() => {
    void router.navigate({ href: "/next" });
  });
  const dialog = await screen.findByRole("dialog");
  expect(
    within(dialog).queryByRole("button", { name: "Keep mine as a copy" }),
  ).toBeNull();
  expect(
    within(dialog).getByRole("button", { name: "Delete my version" }),
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  expect(
    screen.queryByRole("button", { name: "Keep mine as a copy" }),
  ).toBeNull();
  const heldEvent = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(heldEvent);
  expect(heldEvent.defaultPrevented).toBe(true);
});

it("saves ordinary edits before leaving without a question", async () => {
  const save = vi.fn(async () => {
    return { status: "saved" as const, revision: 2 };
  });
  const { router } = await openConflictEditor({ save });
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("My edit");
    void router.navigate({ href: "/next" });
  });
  await screen.findByText("Destination");
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("lets the author stay after a failed ordinary save or explicitly leave anyway", async () => {
  const { router } = await openConflictEditor({
    save: async () => {
      return { status: "failed" };
    },
  });
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("My edit");
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Stay",
    }),
  );
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(screen.queryByText("Destination")).toBeNull();
  act(() => {
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Leave anyway",
    }),
  );
  await screen.findByText("Destination");
});

it("waits two seconds for an ordinary save before asking to leave", async () => {
  const pending = Promise.withResolvers<SaveDataPageResult>();
  const { router } = await openConflictEditor({
    save: () => {
      return pending.promise;
    },
  });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("My edit");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1999);
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  const dialog = screen.getByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  expect(
    within(dialog).getByText(
      "If you leave now, you may lose your last changes.",
    ),
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  pending.resolve({ status: "saved", revision: 2 });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
  expect(screen.queryByText("Destination")).toBeNull();
});

it("waits for an edit made during the leave save before completing navigation", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const second = Promise.withResolvers<SaveDataPageResult>();
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValue({ status: "failed" })
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("First edit");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(save).toHaveBeenCalledTimes(1);
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Newer edit");
  });
  await act(async () => {
    first.resolve({ status: "saved", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
  });

  expect(screen.queryByText("Destination")).toBeNull();
  expect(conflictFixtureState.session!.editor.isDestroyed).toBe(false);
  expect(save).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(save.mock.calls[1]?.[0])).toContain("Newer edit");
  expect(save.mock.calls[1]?.[1]).toBe(2);
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => {
    second.resolve({ status: "saved", revision: 3 });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
});

it("uses one two-second deadline for all edits made during a leave save", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const second = Promise.withResolvers<SaveDataPageResult>();
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValue({ status: "failed" })
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("First edit");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1499);
  });
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Newer edit");
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
    first.resolve({ status: "saved", revision: 2 });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(499);
  });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  const dialog = screen.getByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await act(async () => {
    second.resolve({ status: "failed" });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(conflictFixtureState.session!.editor.getText()).toContain(
    "Newer edit",
  );
});

it("holds the newest edit when the second leave save finds a conflict", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValue({ status: "failed" })
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ status: "stale" });
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("First edit");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Newer edit");
  });
  await act(async () => {
    first.resolve({ status: "saved", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
  });

  expect(screen.queryByText("Destination")).toBeNull();
  const dialog = screen.getByRole("dialog", { name: "Keep your version?" });
  expect(
    JSON.stringify(
      conflictFixtureState.session!.heldVersions.versions[0]?.document,
    ),
  ).toContain("Newer edit");
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(conflictFixtureState.session!.editor.getText()).toContain(
    "Newer edit",
  );
  expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
});

it("lets Escape stay while a held version copy is pending", async () => {
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  const { router } = await openConflictEditor();
  await triggerEditorConflict();
  vi.mocked(DataPageDraftClient.createPageCopy).mockReturnValueOnce(
    pending.promise,
  );
  act(() => {
    void router.navigate({ href: "/next" });
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Keep your version?",
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Keep mine as a copy" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(screen.queryByText("Destination")).toBeNull();
  await act(async () => {
    pending.resolve("copy" as DataPageIdentity["dataPageId"]);
  });
});
