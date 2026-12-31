import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import bodyCss from "@/views/DataPageView/page/PageBody/PageBody.module.css";
import { updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

function startPicture(key: string, onStored = () => {}) {
  conflictFixtureState.session!.editor.storage.pictureFiles.uploads.start({
    key,
    file: new Blob(["picture"]),
    dataPageId: "page" as DataPageIdentity["dataPageId"],
    expectedAccountId: "account-a" as User.Id,
    onStored,
  });
}

it("saves text immediately and asks about a slow picture on sign-out", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return {
      status: "saved" as const,
      revision: 2,
    };
  });
  const { router } = await openConflictEditor({ save, browser: true });
  vi.useFakeTimers();
  act(() => {
    startPicture("one");
    conflictFixtureState.session!.editor.commands.insertContent("Text first");
  });
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  let blocked: boolean | undefined;
  act(() => {
    void SavedPageSignOutGuard.shouldBlock(router).then((value) => {
      blocked = value;
    });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(save.mock.calls)).toContain("Text first");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  const dialog = screen.getByRole("dialog", {
    name: "A picture is still being added",
  });
  expect(
    within(dialog).getByText("If you leave now, it will not be on the page."),
  ).toBeTruthy();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
  expect(document.activeElement).toBe(
    within(dialog).getByRole("button", { name: "Stay" }),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(blocked).toBe(true);
  const { uploads } = conflictFixtureState.session!.editor.storage.pictureFiles;
  expect(uploads.getWorkingCount()).toBe(1);
});

it("saves a picture that arrives before navigation completes", async () => {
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
    startPicture("one", () => {
      conflictFixtureState.session!.editor.commands.insertContent(
        "Picture arrived",
      );
    });
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(screen.queryByText("Destination")).toBeNull();
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "picture",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
  expect(JSON.stringify(save.mock.calls)).toContain("Picture arrived");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("freezes the plural question and saves an arrival before leaving anyway", async () => {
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
    startPicture("one", () => {
      conflictFixtureState.session!.editor.commands.insertContent(
        "Picture arrived",
      );
    });
    startPicture("two");
    startPicture("three");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  const dialog = screen.getByRole("dialog", {
    name: "3 pictures are still being added",
  });
  expect(
    within(dialog).getByText("If you leave now, they will not be on the page."),
  ).toBeTruthy();
  await act(async () => {
    upload.resolve({
      status: "stored",
      fileId: "picture",
      width: 20,
      height: 20,
    });
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    screen.getByRole("dialog", { name: "3 pictures are still being added" }),
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Leave anyway" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
  expect(JSON.stringify(save.mock.calls)).toContain("Picture arrived");
});

it("asks only the save question when text could not be saved", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  const { router } = await openConflictEditor({
    save: async () => {
      return { status: "failed" };
    },
  });
  vi.useFakeTimers();
  act(() => {
    startPicture("one");
    conflictFixtureState.session!.editor.commands.insertContent("Unsaved text");
    void router.navigate({ href: "/next" });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  const dialog = screen.getByRole("dialog", {
    name: "We couldn't confirm your last save",
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Leave anyway" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText("Destination")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it.each(["refused", "failed"] as const)(
  "does not ask about a %s upload",
  async (outcome) => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const send = vi.spyOn(DataPagePictureClient, "upload");
    if (outcome === "refused") {
      send.mockResolvedValue({ status: "refused", reason: "wrong_type" });
    } else {
      send.mockRejectedValue(new Error("offline"));
    }
    const { router } = await openConflictEditor({
      save: async () => {
        return { status: "saved", revision: 2 };
      },
    });
    vi.useFakeTimers();
    act(() => {
      startPicture("one");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      conflictFixtureState.session!.editor.storage.pictureFiles.uploads.get(
        "one",
      )?.status,
    ).toBe(outcome);
    act(() => {
      void router.navigate({ href: "/next" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Destination")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  },
);

it.each(["stale", "refused"] as const)(
  "does not wait for an upload after a real %s save",
  async (status) => {
    const upload =
      Promise.withResolvers<
        Awaited<ReturnType<typeof DataPagePictureClient.upload>>
      >();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
    const { router } = await openConflictEditor({
      save: async () => {
        return { status };
      },
    });
    vi.useFakeTimers();
    act(() => {
      conflictFixtureState.session!.editor.commands.insertContent({
        type: "image",
        attrs: { id: "image", picture: null, alt: "" },
      });
    });
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    await act(async () => {
      await conflictFixtureState.session!.saving.saveNow();
    });
    const before = JSON.stringify(
      conflictFixtureState.session!.editor.getJSON(),
    );
    const held = JSON.stringify(
      conflictFixtureState.session!.heldVersions.versions,
    );
    act(() => {
      void router.navigate({ href: "/next" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      screen.queryByRole("dialog", { name: "A picture is still being added" }),
    ).toBeNull();
    if (status === "stale") {
      expect(
        screen.getByRole("dialog", { name: "Keep your version?" }),
      ).toBeTruthy();
    } else {
      expect(
        screen.getByRole("dialog", {
          name: "We couldn't confirm your last save",
        }),
      ).toBeTruthy();
    }
    await act(async () => {
      upload.resolve({
        status: "stored",
        fileId: "late.png",
        width: 20,
        height: 20,
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JSON.stringify(conflictFixtureState.session!.editor.getJSON())).toBe(
      before,
    );
    expect(
      JSON.stringify(conflictFixtureState.session!.heldVersions.versions),
    ).toBe(held);
  },
);

it("prevents tab close for a working picture on an otherwise saved page", async () => {
  const upload =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(upload.promise);
  await openConflictEditor({
    save: async () => {
      return { status: "saved", revision: 2 };
    },
    browser: true,
  });
  act(() => {
    startPicture("one");
  });
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});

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
  for (const type of ["dragover", "drop"]) {
    const event = new DragEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", {
      value: { files: [file], types: ["Files"], dropEffect: "" },
    });
    act(() => {
      ending.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(event.dataTransfer?.dropEffect).toBe("none");
  }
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
    startPicture("one", () => {
      conflictFixtureState.session!.editor.commands.insertContent(
        "Picture arrived",
      );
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
    startPicture("one", () => {
      updatePictureBlock(conflictFixtureState.session!.editor, {
        id: "fast-picture",
        changes: { picture: { fileId: "one.png" }, width: 20, height: 20 },
      });
    });
    startPicture("two");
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
    startPicture("one", () => {
      updatePictureBlock(conflictFixtureState.session!.editor, {
        id: "late-start",
        changes: { picture: { fileId: "late.png" }, width: 20, height: 20 },
      });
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
    startPicture("one");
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
    startPicture("one");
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
    startPicture("one", () => {
      conflictFixtureState.session!.editor.commands.insertContent(
        "Picture arrived",
      );
    });
    startPicture("two");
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
    startPicture("one");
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
    startPicture("one", () => {
      updatePictureBlock(conflictFixtureState.session!.editor, {
        id: "stored",
        changes: { width: 20 },
      });
    });
    startPicture("two");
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
