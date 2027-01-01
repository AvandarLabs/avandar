// @vitest-environment happy-dom
/** Exercises picture insertion, replacement and removal in editor history. */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { redo, undo } from "@tiptap/pm/history";
import { afterEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import {
  choosePictureReplacement,
  completePictureUpload,
  image,
  openPictureInteractions,
  paragraph,
  uploadPicture,
} from "./pictureInteractions.fixtures";
import type { Editor } from "@tiptap/core";

type UploadResult = Awaited<ReturnType<typeof DataPagePictureClient.upload>>;

afterEach(() => {
  document.body.replaceChildren();
});

function _undo(editor: Editor): void {
  act(() => {
    undo(editor.state, editor.view.dispatch);
  });
}

it("undoes a file applied to an existing empty picture without removing the block", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image(null), paragraph],
  });
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  uploadPicture({ container, start });
  _undo(editor);
  expect(editor.state.doc.firstChild?.type.name).toBe("image");
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  act(() => {
    editor.destroy();
  });
});

it("undoes a menu-added picture and its first file together, and restores both on redo", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [paragraph],
  });
  const before = editor.getJSON();
  act(() => {
    AddLine.open(editor.view, 0);
  });
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
  });
  act(() => {
    editor.view.dispatch(editor.state.tr.insertText("picture"));
  });
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("option", { name: /picture/i }),
    ).toBeTruthy();
  });
  fireEvent.click(screen.getByRole("option", { name: /picture/i }));
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  uploadPicture({ container, start });
  _undo(editor);
  expect(editor.getJSON()).toEqual(before);
  act(() => {
    redo(editor.state, editor.view.dispatch);
  });
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
    fileId: "new.png",
  });
  act(() => {
    editor.destroy();
  });
});

it("undoes a menu replacement separately after a drop fills a spot added from the slash menu", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [paragraph],
  });
  try {
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 0);
      });
    });
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("picture"));
    });
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 0);
      });
    });
    await waitFor(() => {
      return expect(
        screen.getByRole("option", { name: /picture/i }),
      ).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("option", { name: /picture/i }));
    const spot = await screen.findByRole("button", {
      name: /choose a picture/i,
    });
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "dropped.png",
    );
    const drop = new DragEvent("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { files: [file], types: ["Files"], dropEffect: "" },
    });
    act(() => {
      spot.dispatchEvent(drop);
    });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    completePictureUpload({ start, fileId: "dropped.png" });
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "dropped.png",
    });

    fireEvent.click(
      await screen.findByRole("button", { name: /change this picture/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /choose another picture/i }),
    );
    uploadPicture({ container, start });
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "new.png",
    });

    _undo(editor);
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "dropped.png",
    });
    _undo(editor);
    expect(editor.state.doc.lastChild?.type.name).toBe("image");
    expect(editor.state.doc.lastChild?.attrs.picture).toBeNull();
    _undo(editor);
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.firstChild?.textContent).toBe("Hello");
  } finally {
    act(() => {
      editor.destroy();
    });
  }
});

it("undoes removing a picture through its menu", async () => {
  const { editor } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  expect(editor.state.doc.firstChild?.type.name).toBe("paragraph");
  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "old.png",
  });
  act(() => {
    editor.destroy();
  });
});

it("undoes replacing a picture through its menu", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /choose another picture/i }),
  );
  uploadPicture({ container, start });
  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "old.png",
  });
  act(() => {
    editor.destroy();
  });
});

it.each([false, true])(
  "drops an unfinished replacement across undo with redo=%s",
  async (shouldRedo) => {
    const { editor, container, start } = openPictureInteractions({
      content: [image({ fileId: "old.png" }), paragraph],
    });
    try {
      act(() => {
        PictureBlockUpdates.update(editor, {
          id: "image",
          changes: { picture: { fileId: "middle.png" } },
        });
      });
      await choosePictureReplacement(container);
      _undo(editor);
      if (shouldRedo) {
        act(() => {
          redo(editor.state, editor.view.dispatch);
        });
      }
      completePictureUpload({ start, fileId: "late.png" });
      expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
        fileId: shouldRedo ? "middle.png" : "old.png",
      });
    } finally {
      act(() => {
        editor.destroy();
      });
    }
  },
);

it("keeps the newer caption when an unfinished replacement arrives", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  try {
    await choosePictureReplacement(container);
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setNodeAttribute(0, "caption", "New caption"),
      );
    });
    completePictureUpload({ start, fileId: "replacement.png" });
    expect(editor.state.doc.firstChild?.attrs).toMatchObject({
      picture: { fileId: "replacement.png" },
      caption: "New caption",
    });
  } finally {
    act(() => {
      editor.destroy();
    });
  }
});

it("does not apply a pending replacement to a new block with the same ID and file", async () => {
  const original = image({ fileId: "old.png" });
  const { editor, container, start } = openPictureInteractions({
    content: [original, paragraph],
  });
  try {
    await choosePictureReplacement(container);
    act(() => {
      editor.view.dispatch(
        editor.state.tr.replaceWith(0, 1, editor.schema.nodeFromJSON(original)),
      );
    });
    completePictureUpload({ start, fileId: "late.png" });
    expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "old.png",
    });
  } finally {
    act(() => {
      editor.destroy();
    });
  }
});

it.each(["dataPageId", "expectedAccountId"] as const)(
  "discards a stored block replacement after its %s has changed",
  async (contextKey) => {
    const { editor, container, start } = openPictureInteractions({
      content: [image({ fileId: "old.png" }), paragraph],
    });
    try {
      await choosePictureReplacement(container);
      editor.storage.pictureFiles[contextKey] = undefined;
      completePictureUpload({ start, fileId: "late.png" });
      expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
        fileId: "old.png",
      });
    } finally {
      act(() => {
        editor.destroy();
      });
    }
  },
);

it("keeps the restored picture when a retry finishes after undo", async () => {
  const { editor, container, start } = openPictureInteractions({
    content: [image({ fileId: "old.png" }), paragraph],
  });
  const upload = vi.spyOn(DataPagePictureClient, "upload");
  const retry = Promise.withResolvers<UploadResult>();
  const queue = editor.storage.pictureFiles.uploads;
  try {
    act(() => {
      PictureBlockUpdates.update(editor, {
        id: "image",
        changes: { picture: { fileId: "middle.png" } },
      });
    });
    start.mockRestore();
    upload
      .mockRejectedValueOnce(new Error("offline"))
      .mockReturnValueOnce(retry.promise);

    await choosePictureReplacement(container);
    await act(async () => {
      await queue.waitUntilIdle();
    });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(2);
    });
    _undo(editor);
    expect(queue.get("image")).toBeUndefined();
    await act(async () => {
      retry.resolve({
        status: "stored",
        fileId: "late.png",
        width: 100,
        height: 100,
      });
      await queue.waitUntilIdle();
    });
    expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "old.png",
    });
  } finally {
    upload.mockRestore();
    act(() => {
      editor.destroy();
    });
  }
});
