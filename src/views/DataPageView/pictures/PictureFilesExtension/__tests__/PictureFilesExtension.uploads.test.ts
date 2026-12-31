// @vitest-environment happy-dom
/** Checks delayed file validation and how editor history keeps uploads attached. */
import { waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { PictureFilesExtension } from "../PictureFilesExtension";
import { dragFiles, pasteFiles, pictureFile } from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

it.each(["page", "account", "unrelated content"])(
  "keeps file validation tied to the opening target after a %s change",
  async (change) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: "<p>First</p><p>Second</p>",
    });
    const storage = editor.storage.pictureFiles;
    storage.dataPageId = "opening-page" as DataPage.Id;
    storage.expectedAccountId = "opening-account" as User.Id;
    const start = vi
      .spyOn(storage.uploads, "start")
      .mockImplementation(() => {});
    let finish!: (value: ArrayBuffer) => void;
    const bytes = new Promise<ArrayBuffer>((resolve) => {
      finish = resolve;
    });
    const file = pictureFile("delayed.png");
    vi.spyOn(file, "slice").mockReturnValue({
      arrayBuffer: () => {
        return bytes;
      },
    } as Blob);
    editor.commands.setTextSelection(9);
    pasteFiles({ editor, files: [file] });
    if (change === "account") {
      storage.expectedAccountId = "changed-account" as User.Id;
    } else if (change === "page") {
      storage.dataPageId = "changed-page" as DataPage.Id;
    } else {
      editor.view.dispatch(editor.state.tr.insertText("!", 1));
    }
    finish(await pictureFile("data.png").arrayBuffer());
    await bytes;
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    if (change === "unrelated content") {
      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({
          dataPageId: "opening-page",
          expectedAccountId: "opening-account",
          file,
        }),
      );
      expect(
        editor.state.doc.children.map((node) => {
          return node.textContent || node.type.name;
        }),
      ).toEqual(["!First", "Second", "image"]);
    } else {
      expect(start).not.toHaveBeenCalled();
      expect(editor.state.doc.childCount).toBe(2);
    }
    editor.destroy();
  },
);

it("suspends an undone spot upload and restarts the same file on redo", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [{ type: "image", attrs: { id: "spot" } }],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const { uploads } = editor.storage.pictureFiles;
  const start = vi.spyOn(uploads, "start").mockImplementation(() => {});
  const discard = vi.spyOn(uploads, "discard");
  const spot = editor.view.dom.querySelector('[data-tile-id="spot"]')!;
  const file = pictureFile("spot.png");
  dragFiles({ target: spot, name: "drop", files: [file], x: 100, y: 40 });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  const complete = start.mock.calls[0]![0].onStored;
  expect(discard).toHaveBeenCalledWith("spot", complete);
  complete({ fileId: "discarded", width: 20, height: 30 });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id: "spot",
    picture: null,
  });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[1]?.[0]).toMatchObject({ key: "spot", file });
  complete({ fileId: "stale", width: 20, height: 30 });
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  start.mock.calls[1]?.[0].onStored({
    fileId: "restored",
    width: 20,
    height: 30,
  });
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id: "spot",
    picture: null,
  });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(start).toHaveBeenCalledTimes(2);
  editor.destroy();
});

it("restores the original file when redoing a paste into the plus before storage finished", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>Hello</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  editor.view.dispatch(editor.state.tr.insertText("!", 6));
  AddLine.open(editor.view, 0);
  editor.view.dispatch(editor.state.tr.insertText("he"));
  const file = pictureFile("paste.png");
  pasteFiles({ editor, files: [file] });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  const original = start.mock.calls[0]![0];
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.childCount).toBe(1);
  expect(editor.state.doc.textContent).toBe("Hello!");
  original.onStored({ fileId: "discarded", width: 20, height: 30 });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[1]?.[0]).toMatchObject({ key: original.key, file });
  start.mock.calls[1]?.[0].onStored({
    fileId: "restored",
    width: 20,
    height: 30,
  });
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.textContent).toBe("Hello!");
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.textContent).toBe("Hello");
  editor.destroy();
});

it.each(["page", "account"])(
  "does not restart a redone upload after changing the %s",
  async (changed) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: "<p>Original</p>",
    });
    const storage = editor.storage.pictureFiles;
    storage.dataPageId = "opening" as DataPage.Id;
    storage.expectedAccountId = "opening" as User.Id;
    const start = vi
      .spyOn(storage.uploads, "start")
      .mockImplementation(() => {});
    pasteFiles({ editor, files: [pictureFile("original.png")] });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    const { dom } = editor.view.serializeForClipboard(
      editor.state.selection.content(),
    );
    expect(dom.innerHTML).not.toContain("pictureUploadToken");
    expect(
      JSON.stringify(DataPageEditorAdapter.fromEditor(editor.getJSON())),
    ).not.toContain("pictureUploadToken");
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    if (changed === "page") {
      storage.dataPageId = "changed" as DataPage.Id;
    } else {
      storage.expectedAccountId = "changed" as User.Id;
    }
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(editor.state.doc.lastChild?.attrs.picture).toBeNull();
    editor.destroy();
  },
);

it("leaves a different add line cancellable when a delayed paste lands at its opening paragraph", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>First</p><p>Second</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  // Assign ids before capturing the opening paragraph, so upkeep leaves it
  // intact.
  editor.view.dispatch(editor.state.tr.insertText("!", 6));
  editor.commands.setTextSelection(1);
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  let finish!: (value: ArrayBuffer) => void;
  const bytes = new Promise<ArrayBuffer>((resolve) => {
    finish = resolve;
  });
  const file = pictureFile("delayed.png");
  vi.spyOn(file, "slice").mockReturnValue({
    arrayBuffer: () => {
      return bytes;
    },
  } as Blob);
  pasteFiles({ editor, files: [file] });
  AddLine.open(editor.view, editor.state.doc.firstChild!.nodeSize);
  editor.view.dispatch(editor.state.tr.insertText("he"));
  finish(await pictureFile("data.png").arrayBuffer());
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["First!", "image", "Second", "/he"]);
  expect(AddLine.cancel(editor.view)).toBe(true);
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["First!", "image", "Second"]);
  editor.destroy();
});
