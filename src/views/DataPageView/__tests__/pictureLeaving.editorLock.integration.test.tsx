import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import { startPicture } from "./pictureLeavingFixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

it("saves an unblurred picture description before deciding which warning to show", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return {
      status: "saved",
      revision: 2,
    };
  });
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent({
      type: "image",
      attrs: { id: "image", picture: null, alt: "" },
    });
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  const description = screen.getByRole("textbox", {
    name: "Describe this picture",
  });
  description.focus();
  fireEvent.change(description, { target: { value: "A pending description" } });
  act(() => {
    startPicture({ key: "one" });
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(JSON.stringify(save.mock.calls)).toContain("A pending description");
  expect(
    screen.getByRole("dialog", { name: "A picture is still being added" }),
  ).toBeTruthy();
});

it("keeps the picture warning open while the final save is pending", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const finalSave =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "saved", revision: 2 })
    .mockReturnValueOnce(finalSave.promise);
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  let blocked: boolean | undefined;
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("First text");
    startPicture({
      key: "one",
      onStored: () => {
        conflictFixtureState.session!.editor.commands.insertContent(
          "Picture arrived",
        );
      },
    });
    startPicture({ key: "two" });
    void SavedPageSignOutGuard.shouldBlock(router).then((value) => {
      blocked = value;
    });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  const dialog = screen.getByRole("dialog", {
    name: "2 pictures are still being added",
  });
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "picture",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Leave anyway" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    screen.getByRole("dialog", { name: "2 pictures are still being added" }),
  ).toBeTruthy();
  expect(within(dialog).getByRole("button", { name: "Stay" })).toBeDisabled();
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => {
    finalSave.resolve({ status: "stale" });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(blocked).toBe(false);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector<HTMLElement>("[data-page-width]")?.inert).toBe(
    false,
  );
});

it("locks the page during a delayed stale save after committing a description", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const pending =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "saved", revision: 2 })
    .mockReturnValueOnce(pending.promise);
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent({
      type: "image",
      attrs: { id: "image", picture: null, alt: "" },
    });
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  const description = screen.getByRole("textbox", {
    name: "Describe this picture",
  });
  const sheet = description.closest<HTMLElement>("[data-page-width]")!;
  description.focus();
  fireEvent.change(description, { target: { value: "Kept description" } });
  act(() => {
    startPicture({ key: "one" });
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(sheet.inert).toBe(true);
  expect(JSON.stringify(save.mock.calls)).toContain("Kept description");
  await act(async () => {
    pending.resolve({ status: "stale" });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    screen.getByRole("dialog", { name: "Keep your version?" }),
  ).toBeTruthy();
  expect(
    JSON.stringify(conflictFixtureState.session!.heldVersions.versions),
  ).toContain("Kept description");
  fireEvent.click(screen.getByRole("button", { name: "Stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(sheet.inert).toBe(false);
});

it("locks an already open picture menu through the final leave save", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const finalSave =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "saved", revision: 2 })
    .mockReturnValueOnce(finalSave.promise)
    .mockResolvedValue({ status: "failed" });
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent({
      type: "image",
      attrs: {
        id: "stored",
        picture: { fileId: "stored.png" },
        alt: "Original",
      },
    });
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  fireEvent.click(screen.getByRole("button", { name: "Change this picture" }));
  const description = screen.getByLabelText(
    "Describe it for people who cannot see it",
  );
  const menu = description.closest<HTMLElement>("[role=dialog]")!;
  expect(menu).toBeTruthy();
  act(() => {
    startPicture({
      key: "one",
      onStored: () => {
        PictureBlockUpdates.update(conflictFixtureState.session!.editor, {
          id: "stored",
          changes: { width: 20 },
        });
      },
    });
    startPicture({ key: "two" });
    void SavedPageSignOutGuard.shouldBlock(router);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(menu.inert).toBe(true);
  expect(
    document.querySelector<HTMLElement>("[data-data-page-editor]")?.inert,
  ).toBe(true);
  const dialog = screen.getByRole("dialog", {
    name: "2 pictures are still being added",
  });
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "one.png",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  const leave = within(dialog).getByRole("button", { name: "Leave anyway" });
  leave.focus();
  fireEvent.keyDown(leave, { key: "Enter" });
  fireEvent.click(leave);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(menu.inert).toBe(true);
  await act(async () => {
    finalSave.resolve({ status: "failed" });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(menu.inert).toBe(false);
});

it("locks the open slash menu and toolbar during a guarded save", async () => {
  const pending =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  const { router } = await openConflictEditor({
    save: () => {
      return pending.promise;
    },
  });
  vi.useFakeTimers();
  act(() => {
    const editor = conflictFixtureState.session!.editor;
    editor.commands.focus();
    editor.commands.insertContent("/");
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  const menu = document.querySelector<HTMLElement>("[data-slash-menu]");
  expect(menu).toBeTruthy();
  act(() => {
    void SavedPageSignOutGuard.shouldBlock(router);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    document.querySelector<HTMLElement>("[data-data-page-editor]")?.inert,
  ).toBe(true);
  expect(menu?.inert).toBe(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  fireEvent.click(
    within(
      screen.getByRole("dialog", {
        name: "We couldn't confirm your last save",
      }),
    ).getByRole("button", { name: "Stay" }),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    document.querySelector<HTMLElement>("[data-data-page-editor]")?.inert,
  ).toBe(false);
  if (menu?.isConnected) {
    expect(menu.inert).toBe(false);
  }
  await act(async () => {
    pending.resolve({ status: "failed" });
    await vi.advanceTimersByTimeAsync(0);
  });
});
