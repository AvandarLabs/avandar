// @vitest-environment happy-dom
/** Exercises picture field focus, upload feedback and file controls. */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";
import * as desktop from "$/platform/isDesktop";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  choosePictureReplacement,
  image,
  openPictureInteractions,
  paragraph,
  uploadPicture,
} from "./pictureInteractions.fixtures";

afterEach(() => {
  document.body.replaceChildren();
});

it("starts a line below a selected picture on Enter", async () => {
  const { editor } = openPictureInteractions({ content: [image(null)] });
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );
  });
  act(() => {
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  expect(editor.state.doc.childCount).toBe(2);
  expect(editor.state.doc.lastChild?.type.name).toBe("paragraph");
  act(() => {
    editor.destroy();
  });
});

it("closes the menu on Escape before Escape selects the picture from a control", async () => {
  const { editor, container } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  const description = await screen.findByRole("textbox", {
    name: /describe it for people/i,
  });
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)),
    );
  });
  fireEvent.keyDown(description, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  await waitFor(() => {
    return expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
  const control = container.querySelector(
    'input[aria-label="Describe this picture"]',
  )!;
  fireEvent.keyDown(control, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  expect(editor.state.selection.from).toBe(0);
  act(() => {
    editor.destroy();
  });
});

it.each(["stale", "refused"] as const)(
  "ignores a completed file when the saver is already %s",
  async (stopped) => {
    let status = "saved";
    const session = {
      isReadOnly: false,
      saving: {
        getSnapshot: () => {
          return { status };
        },
      },
    };
    const { editor, container, start } = openPictureInteractions({
      content: [image(null), paragraph],
      session,
    });
    await waitFor(() => {
      return expect(container.querySelector("input[type=file]")).toBeTruthy();
    });
    status = stopped;
    uploadPicture({ container, start });
    expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
    act(() => {
      editor.destroy();
    });
  },
);

it("announces a picture after it is added", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image(null), paragraph],
  });
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  uploadPicture({ container, start });
  expect(screen.getByRole("status").textContent).toBe("Picture added");
  act(() => {
    editor.destroy();
  });
});

it("focuses the menu description and returns focus to the trigger on Escape", async () => {
  const { editor } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  const trigger = await screen.findByRole("button", {
    name: /change this picture/i,
  });
  trigger.focus();
  fireEvent.click(trigger);
  const field = await screen.findByRole("textbox", {
    name: /describe it for people/i,
  });
  await waitFor(() => {
    return expect(document.activeElement).toBe(field);
  });
  const caption = field.closest("[role=dialog]")!.querySelector("input")!;
  caption.focus();
  fireEvent.change(caption, { target: { value: "Caption" } });
  expect(document.activeElement).toBe(caption);
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)),
    );
  });
  fireEvent.keyDown(caption, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  await waitFor(() => {
    return expect(document.activeElement).toBe(trigger);
  });
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  act(() => {
    editor.destroy();
  });
});

it("closes the picture menu when clicking outside", async () => {
  const { editor } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  const trigger = await screen.findByRole("button", {
    name: /change this picture/i,
  });
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole("textbox", { name: /describe it for people/i });
  fireEvent.mouseDown(document.body);
  fireEvent.click(document.body);
  await waitFor(() => {
    return expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
  act(() => {
    editor.destroy();
  });
});

it("keeps a left-behind spot choosable, shows refusals, and clears provenance after success", async () => {
  const leftBehind = {
    type: "image",
    attrs: {
      id: "image",
      picture: null,
      alt: "A chart",
      caption: "Sales",
      isPictureLeftBehind: true,
    },
  };
  const { editor, container, start, notifyUploads } = openPictureInteractions({
    content: [leftBehind, paragraph],
  });
  const chooser = await screen.findByRole("button", {
    name: /choose a picture/i,
  });
  expect(chooser.textContent).toContain(
    "The picture itself was not copied. Choose it again.",
  );
  const fileInput = container.querySelector(
    "input[type=file]",
  ) as HTMLInputElement;
  const click = vi.spyOn(fileInput, "click");
  fireEvent.click(chooser);
  expect(click).toHaveBeenCalledOnce();
  fireEvent.change(fileInput, {
    target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
  });
  const get = vi
    .spyOn(editor.storage.pictureFiles.uploads, "get")
    .mockReturnValue({ status: "refused", reason: "wrong_type" });
  act(() => {
    notifyUploads();
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("button", { name: /choose a picture/i }).textContent,
    ).toContain("Use a PNG, JPEG or WebP picture");
  });
  expect(screen.queryByText(/picture itself was not copied/i)).toBeNull();
  expect(
    (
      screen.getByRole("button", {
        name: /choose a picture/i,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  get.mockReturnValue(undefined);
  act(() => {
    start.mock.calls
      .at(-1)![0]
      .onStored({ fileId: "new.png", width: 100, height: 100 });
  });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    picture: { fileId: "new.png" },
    alt: "A chart",
    caption: "Sales",
    isPictureLeftBehind: false,
  });
  act(() => {
    editor.destroy();
  });
});

it("cancels a native image drag before the editor retains dragging state", async () => {
  const { editor, container } = openPictureInteractions({
    content: [image({ url: "https://example.com/picture.png" }), paragraph],
  });
  const img = await waitFor(() => {
    const element = container.querySelector("img[data-page-picture]");
    expect(element).toBeTruthy();
    return element!;
  });
  const drag = new Event("dragstart", { bubbles: true, cancelable: true });
  const dataTransfer = {
    clearData: vi.fn(),
    setData: vi.fn(),
    setDragImage: vi.fn(),
    effectAllowed: "",
    files: [],
    types: [],
  };
  Object.defineProperty(drag, "dataTransfer", { value: dataTransfer });
  let preventedAtTarget = false;
  img.addEventListener(
    "dragstart",
    (event) => {
      preventedAtTarget = event.defaultPrevented;
    },
    { once: true },
  );
  act(() => {
    img.dispatchEvent(drag);
  });
  expect(drag.defaultPrevented).toBe(true);
  expect(preventedAtTarget).toBe(true);
  expect(dataTransfer.setData).not.toHaveBeenCalled();
  expect(editor.view.dragging).toBeFalsy();
  act(() => {
    editor.destroy();
  });
});

it.each(["desktop", "workspace"] as const)(
  "explains why replacing a picture is unavailable in %s",
  async (reason) => {
    const desktopSpy = vi
      .spyOn(desktop, "isDesktop")
      .mockReturnValue(reason === "desktop");
    const { editor, container } = openPictureInteractions({
      content: [image({ fileId: "old.png" }), paragraph],
    });
    if (reason === "workspace") {
      editor.storage.pictureFiles.dataPageId = undefined;
    }
    const trigger = await screen.findByRole("button", {
      name: /change this picture/i,
    });
    trigger.focus();
    fireEvent.click(trigger);
    const description = await screen.findByRole("textbox", {
      name: /describe it for people/i,
    });
    const choice = screen
      .getByText("Choose another picture")
      .closest("button")!;
    expect((choice as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByText(
        reason === "desktop"
          ? "Add pictures in your browser. They show up here as descriptions."
          : "Pictures can be added once the page is saved in a workspace.",
      ),
    ).toBeTruthy();
    expect(description).toBeTruthy();
    expect(screen.getByText("Remove").closest("button")?.disabled).toBe(false);
    const click = vi.spyOn(
      container.querySelector<HTMLInputElement>("input[type=file]")!,
      "click",
    );
    fireEvent.click(choice);
    expect(click).not.toHaveBeenCalled();
    act(() => {
      editor.destroy();
    });
    desktopSpy.mockRestore();
  },
);

it("places the replacement retry outside the menu hit area", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  const upload = vi.spyOn(DataPagePictureClient, "upload");
  const queue = editor.storage.pictureFiles.uploads;
  try {
    start.mockRestore();
    upload.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({
      status: "stored",
      fileId: "replacement.png",
      width: 100,
      height: 100,
    });
    await choosePictureReplacement(container);
    await act(async () => {
      await queue.waitUntilIdle();
    });

    const retry = screen.getByRole("button", { name: "Try again" });
    const menu = screen.getByRole("button", { name: /change this picture/i });
    // The absolute menu target covers its containing frame. happy-dom
    // dispatches clicks directly, so assert that the retry is outside it.
    expect(menu.parentElement?.contains(retry)).toBe(false);
    fireEvent.click(retry);
    await act(async () => {
      await queue.waitUntilIdle();
    });
    expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "replacement.png",
    });
  } finally {
    upload.mockRestore();
    act(() => {
      editor.destroy();
    });
  }
});
