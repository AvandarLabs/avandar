import { act, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import { startPicture } from "./pictureLeavingFixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

it("shares one deadline between the first save, upload, and second save", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const first =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  const second =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    startPicture({
      key: "one",
      onStored: () => {
        conflictFixtureState.session!.editor.commands.insertContent(
          "Picture arrived",
        );
      },
    });
    conflictFixtureState.session!.editor.commands.insertContent("First text");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
    first.resolve({ status: "saved", revision: 2 });
  });
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "picture",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(499);
  });
  expect(save).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(
    screen.getByRole("dialog", { name: "We couldn't confirm your last save" }),
  ).toBeTruthy();
  await act(async () => {
    second.resolve({ status: "saved", revision: 3 });
    await vi.advanceTimersByTimeAsync(0);
  });
});

it("saves an arrival while another picture is still working", async () => {
  const first =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const second =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload")
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return {
      status: "saved",
      revision: 2,
    };
  });
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Saved text");
    conflictFixtureState.session!.editor.commands.insertContent({
      type: "image",
      attrs: { id: "fast-picture", picture: null, alt: "" },
    });
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  act(() => {
    startPicture({
      key: "one",
      onStored: () => {
        PictureBlockUpdates.update(conflictFixtureState.session!.editor, {
          id: "fast-picture",
          changes: { picture: { fileId: "one.png" }, width: 20, height: 20 },
        });
      },
    });
    startPicture({ key: "two" });
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1800);
    first.resolve({
      status: "stored",
      fileId: "one.png",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200);
  });
  expect(JSON.stringify(save.mock.calls)).toContain("one.png");
  expect(JSON.stringify(save.mock.calls)).toContain("Saved text");
  expect(
    screen.getByRole("dialog", { name: "A picture is still being added" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("dialog", {
      name: "We couldn't confirm your last save",
    }),
  ).toBeNull();
});

it("waits for a picture started during the first leave save", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const first =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue({ status: "saved", revision: 3 });
  const { router } = await openConflictEditor({ save });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Pending text");
    conflictFixtureState.session!.editor.commands.insertContent({
      type: "image",
      attrs: { id: "late-start", picture: null, alt: "" },
    });
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  act(() => {
    startPicture({
      key: "one",
      onStored: () => {
        PictureBlockUpdates.update(conflictFixtureState.session!.editor, {
          id: "late-start",
          changes: { picture: { fileId: "late.png" }, width: 20, height: 20 },
        });
      },
    });
  });
  await act(async () => {
    first.resolve({ status: "saved", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("Destination")).toBeNull();
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "late.png",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
  expect(JSON.stringify(save.mock.calls)).toContain("late.png");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("warns at the original deadline when a picture starts during a save and remains slow", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const first =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["save"]>>>();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const { router } = await openConflictEditor({
    save: () => {
      return first.promise;
    },
  });
  vi.useFakeTimers();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent("Text");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  act(() => {
    startPicture({ key: "one" });
  });
  await act(async () => {
    first.resolve({ status: "saved", revision: 2 });
    await vi.advanceTimersByTimeAsync(1499);
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(
    screen.getByRole("dialog", { name: "A picture is still being added" }),
  ).toBeTruthy();
});
