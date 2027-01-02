import { prop } from "@avandar/utils";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  DataPageDocument,
  DataPageDraftClient,
  openConflictEditor,
  triggerEditorConflict,
  conflictFixtureState,
} from "./savedPageConflictFixture";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

it("disposes the editor and its pending leave question when the originating account changes", async () => {
  const { router } = await openConflictEditor();
  await triggerEditorConflict();
  const editor = conflictFixtureState.session!.editor;
  act(() => {
    void router.navigate({ href: "/next" });
  });
  await screen.findByRole("dialog");
  conflictFixtureState.accountId = "account-b";
  act(() => {
    conflictFixtureState.session!.heldVersions.hold(
      DataPageDocument.makeEmpty(),
      "blank",
    );
  });
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(screen.queryByText("Destination")).toBeNull();
  await waitFor(() => {
    return expect(editor.isDestroyed).toBe(true);
  });
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});

it("does not open a late copy in another account's editor", async () => {
  const { onOpenCopy } = await openConflictEditor();
  await triggerEditorConflict();
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  vi.mocked(DataPageDraftClient.createPageCopy).mockReturnValueOnce(
    pending.promise,
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => {
    return expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(1);
  });
  conflictFixtureState.accountId = "account-b";
  act(() => {
    conflictFixtureState.session!.heldVersions.hold(
      DataPageDocument.makeEmpty(),
      "blank",
    );
  });
  pending.resolve("copy" as DataPageIdentity["dataPageId"]);
  await act(async () => {
    await pending.promise;
  });
  expect(onOpenCopy).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
});

it("keeps newer dirty edits after a held copy is stored until the author saves or discards them", async () => {
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "stale" })
    .mockResolvedValue({ status: "failed" });
  const { router } = await openConflictEditor({ save });
  await triggerEditorConflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Newer edit B");
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "copy-a" as DataPageIdentity["dataPageId"],
  );

  act(() => {
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Keep mine as a copy",
    }),
  );
  const unsaved = await screen.findByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(0);
  expect(
    JSON.stringify(
      vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]?.[0].document,
    ),
  ).toContain("Held version A");
  expect(JSON.stringify(save.mock.calls.at(-1)?.[0])).toContain("Newer edit B");
  fireEvent.click(within(unsaved).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(conflictFixtureState.session!.editor.getText()).toContain(
    "Newer edit B",
  );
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

it("saves newer dirty edits separately after the author deletes an older held version", async () => {
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "stale" })
    .mockResolvedValue({ status: "failed" });
  const { router } = await openConflictEditor({ save });
  await triggerEditorConflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Newer edit B");
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });

  act(() => {
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Delete my version",
    }),
  );
  const unsaved = await screen.findByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  fireEvent.click(within(unsaved).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(conflictFixtureState.session!.editor.getText()).toContain(
    "Newer edit B",
  );
  expect(screen.queryByText("Destination")).toBeNull();

  save.mockResolvedValue({ status: "saved", revision: 2 });
  act(() => {
    void router.navigate({ href: "/next" });
  });
  await screen.findByText("Destination");
  expect(JSON.stringify(save.mock.calls.at(-1)?.[0])).toContain("Newer edit B");
});

it("never lets consent to close one held row authorize navigation over another", async () => {
  const { router } = await openConflictEditor();
  await triggerEditorConflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await triggerEditorConflict("Held version B");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => {
    return expect(
      screen.getAllByRole("button", { name: "Close my version" }),
    ).toHaveLength(2);
  });
  const [versionA, versionB] =
    conflictFixtureState.session!.heldVersions.versions;
  fireEvent.click(
    screen.getAllByRole("button", { name: "Close my version" })[1]!,
  );
  const rowDialog = await screen.findByRole("dialog", {
    name: "Keep your version?",
  });
  act(() => {
    void router.navigate({ href: "/next" });
  });
  fireEvent.click(
    within(rowDialog).getByRole("button", { name: "Delete my version" }),
  );
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(
    conflictFixtureState.session!.heldVersions.versions.map(prop("id")),
  ).toEqual([versionB!.id]);
  expect(
    conflictFixtureState.session!.heldVersions.versions.some((version) => {
      return version.id === versionA!.id;
    }),
  ).toBe(false);
  expect(screen.queryByText("Destination")).toBeNull();

  act(() => {
    void router.navigate({ href: "/next" });
  });
  const leaveDialog = await screen.findByRole("dialog", {
    name: "Keep your version?",
  });
  expect(screen.queryByText("Destination")).toBeNull();
  fireEvent.click(
    within(leaveDialog).getByRole("button", { name: "Delete my version" }),
  );
  await screen.findByText("Destination");
});
