import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import bodyCss from "@/views/DataPageView/page/PageBody/PageBody.module.css";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

it("guards a saved page while a native paste reads its signature and through upload", async () => {
  const signature = Promise.withResolvers<ArrayBuffer>();
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const send = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockReturnValue(upload.promise);
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return {
      status: "saved",
      revision: 2,
    };
  });
  const { router } = await openConflictEditor({ save, browser: true });
  vi.useFakeTimers();
  const { editor } = conflictFixtureState.session!;
  const uploads = editor.storage.pictureFiles.uploads;
  const counts: number[] = [];
  const unsubscribe = uploads.subscribe(() => {
    counts.push(uploads.getWorkingCount());
  });
  const file = new File(["picture"], "picture.png", { type: "image/png" });
  vi.spyOn(file, "slice").mockReturnValue({
    arrayBuffer: () => {
      return signature.promise;
    },
  } as Blob);
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(paste, "clipboardData", {
    value: {
      files: [file],
      getData: () => {
        return "";
      },
    },
  });
  act(() => {
    editor.view.dom.dispatchEvent(paste);
  });
  expect(uploads.getWorkingCount()).toBe(1);
  expect(send).not.toHaveBeenCalled();
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  act(() => {
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(screen.queryByText("Destination")).toBeNull();
  await act(async () => {
    signature.resolve(
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer,
    );
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ file, expectedAccountId: "account-a" }),
  );
  expect(uploads.getWorkingCount()).toBe(1);
  expect(counts).not.toContain(0);
  expect(screen.queryByText("Destination")).toBeNull();
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "finished.png",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
  expect(JSON.stringify(save.mock.calls)).toContain("finished.png");
  unsubscribe();
});

it("accepts a native drop on the page ending after the text editor", async () => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({
    status: "stored",
    fileId: "drop.png",
    width: 20,
    height: 20,
  });
  await openConflictEditor({
    save: async () => {
      return { status: "saved", revision: 2 };
    },
  });
  const { editor } = conflictFixtureState.session!;
  const ending = document.querySelector(`.${bodyCss.pageBodyEnd}`)!;
  expect(ending).toBeTruthy();
  expect(editor.view.dom.contains(ending)).toBe(false);
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "picture.png",
  );
  act(() => {
    editor.setEditable(false);
  });
  ["dragover", "drop"].forEach((type) => {
    const event = new DragEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", {
      value: { files: [file], types: ["Files"], dropEffect: "" },
    });
    act(() => {
      ending.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(event.dataTransfer?.dropEffect).toBe("none");
  });
  act(() => {
    editor.setEditable(true);
  });
  const event = new DragEvent("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: { files: [file], types: ["Files"], dropEffect: "" },
  });
  await act(async () => {
    ending.dispatchEvent(event);
    await editor.storage.pictureFiles.uploads.waitUntilIdle();
  });
  expect(event.defaultPrevented).toBe(true);
  expect(editor.state.doc.childCount).toBe(1);
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
    fileId: "drop.png",
  });
});

it("preserves a description committed by focusing the editor on a spot drop", async () => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({
    status: "stored",
    fileId: "filled.png",
    width: 20,
    height: 20,
  });
  await openConflictEditor({
    save: async () => {
      return { status: "saved", revision: 2 };
    },
  });
  const { editor } = conflictFixtureState.session!;
  act(() => {
    editor.commands.insertContentAt(0, {
      type: "image",
      attrs: { id: "spot", picture: null, alt: "" },
    });
  });
  const description = screen.getByRole("textbox", {
    name: "Describe this picture",
  });
  act(() => {
    description.focus();
  });
  fireEvent.change(description, { target: { value: "A line chart" } });
  expect(editor.state.doc.firstChild?.attrs.alt).toBe("");
  const choose = screen.getByRole("button", { name: /choose a picture/i });
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "picture.png",
  );
  const event = new DragEvent("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: { files: [file], types: ["Files"], dropEffect: "" },
  });
  await act(async () => {
    choose.dispatchEvent(event);
    await editor.storage.pictureFiles.uploads.waitUntilIdle();
  });
  expect(event.defaultPrevented).toBe(true);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id: "spot",
    alt: "A line chart",
    picture: { fileId: "filled.png" },
  });
});
