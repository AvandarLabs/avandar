/** Checks upload history when a layout edit snapshots a pending block. */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { closeHistory, redo, undo } from "@tiptap/pm/history";
import { afterEach, expect, it } from "vitest";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import {
  dragFiles,
  pasteFiles,
  pictureFile,
} from "@/views/DataPageView/pictures/PictureFilesExtension/__tests__/PictureFilesExtension.fixtures";
import {
  choosePictureReplacement,
  completePictureUpload,
  image,
  openPictureInteractions,
  paragraph,
} from "./pictureInteractions.fixtures";
import type { Editor, JSONContent } from "@tiptap/core";

let openEditor: Editor | undefined;
afterEach(() => {
  act(() => {
    openEditor?.destroy();
  });
  openEditor = undefined;
  document.body.replaceChildren();
});

const STORED = {
  picture: { fileId: "stored.png" },
  pictureWidth: 100,
  pictureHeight: 100,
};

function _picture({ editor, id }: { editor: Editor; id: string }) {
  const position = PictureBlockUpdates.findById(editor.state.doc, id);
  return position === undefined
    ? undefined
    : editor.state.doc.nodeAt(position)?.attrs;
}

function _moveLastBlock({
  editor,
  beside = false,
}: {
  editor: Editor;
  beside?: boolean;
}): void {
  act(() => {
    const tr = closeHistory(editor.state.tr);
    const position = tr.doc.content.size - tr.doc.lastChild!.nodeSize;
    const moved = beside
      ? BlockMoves.placeBesidePrevious(tr, position)
      : BlockMoves.moveBlockVertically(tr, { position, offset: -1 });
    expect(moved).toBe(true);
    editor.view.dispatch(tr);
  });
}

function _undo(editor: Editor): void {
  act(() => {
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  });
}

function _redo(editor: Editor): void {
  act(() => {
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  });
}

it("keeps a pasted picture through undoing and redoing its insertion and move", async () => {
  const { editor: page, start } = openPictureInteractions({
    content: [paragraph],
  });
  openEditor = page;
  act(() => {
    pasteFiles({ editor: page, files: [pictureFile("pasted.png")] });
  });
  await waitFor(() => {
    expect(start).toHaveBeenCalledOnce();
  });
  const id = page.state.doc.lastChild!.attrs.id;
  _moveLastBlock({ editor: page });
  completePictureUpload({ start, fileId: "stored.png" });
  expect(page.state.doc.firstChild?.attrs).toMatchObject({ id, ...STORED });

  _undo(page);
  expect(page.state.doc.lastChild?.attrs).toMatchObject({ id, ...STORED });
  _undo(page);
  expect(page.state.doc.childCount).toBe(1);
  expect(page.state.doc.firstChild?.textContent).toBe("Hello");
  _redo(page);
  expect(page.state.doc.lastChild?.attrs).toMatchObject({ id, ...STORED });
  _redo(page);
  expect(page.state.doc.firstChild?.attrs).toMatchObject({ id, ...STORED });
  expect(start).toHaveBeenCalledOnce();
});

it.each(["up", "beside", "inside a moving box"] as const)(
  "keeps the dropped file when undo moves its spot %s",
  async (move) => {
    const spot = image(null);
    const box: JSONContent = {
      type: "container",
      attrs: { id: "box" },
      content: [spot],
    };
    const { editor: page, start } = openPictureInteractions({
      content: [paragraph, move === "inside a moving box" ? box : spot],
    });
    openEditor = page;
    const choose = await screen.findByRole("button", {
      name: /choose a picture/i,
    });
    act(() => {
      dragFiles({
        target: choose,
        name: "drop",
        files: [pictureFile("dropped.png")],
        x: 0,
        y: 0,
      });
    });
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    const rootType = page.state.doc.lastChild!.type.name;
    _moveLastBlock({ editor: page, beside: move === "beside" });
    completePictureUpload({ start, fileId: "stored.png" });
    _undo(page);
    expect(page.state.doc.firstChild?.textContent).toBe("Hello");
    expect(page.state.doc.lastChild?.type.name).toBe(rootType);
    expect(_picture({ editor: page, id: "image" })).toMatchObject(STORED);

    _undo(page);
    expect(_picture({ editor: page, id: "image" })?.picture).toBeNull();
    _redo(page);
    expect(_picture({ editor: page, id: "image" })).toMatchObject(STORED);
    expect(start).toHaveBeenCalledOnce();
  },
);

it("keeps the menu-added block's first chosen picture when undoing a move", async () => {
  const {
    editor: page,
    container,
    start,
  } = openPictureInteractions({
    content: [paragraph],
  });
  openEditor = page;
  act(() => {
    AddLine.open(page.view, 0);
  });
  act(() => {
    page.view.dispatch(page.state.tr.insertText("picture"));
  });
  fireEvent.click(await screen.findByRole("option", { name: /picture/i }));
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [pictureFile("chosen.png")] },
  });
  const id = page.state.doc.lastChild!.attrs.id;
  _moveLastBlock({ editor: page });
  completePictureUpload({ start, fileId: "stored.png" });
  _undo(page);
  expect(page.state.doc.lastChild?.attrs).toMatchObject({ id, ...STORED });
  _undo(page);
  expect(page.state.doc.childCount).toBe(1);
  _redo(page);
  expect(page.state.doc.lastChild?.attrs).toMatchObject({ id, ...STORED });
  _redo(page);
  expect(page.state.doc.firstChild?.attrs).toMatchObject({ id, ...STORED });
  expect(start).toHaveBeenCalledOnce();
});

it.each([null, { fileId: "original.png" }])(
  "undoes a chooser edit to an existing block independently of its move (%j)",
  async (previousPicture) => {
    const {
      editor: page,
      container,
      start,
    } = openPictureInteractions({
      content: [paragraph, image(previousPicture)],
    });
    openEditor = page;
    if (previousPicture === null) {
      await screen.findByRole("button", { name: /choose a picture/i });
      fireEvent.change(container.querySelector("input[type=file]")!, {
        target: { files: [pictureFile("chosen.png")] },
      });
    } else {
      await choosePictureReplacement(container);
    }
    _moveLastBlock({ editor: page });
    completePictureUpload({ start, fileId: "stored.png" });

    _undo(page);
    expect(page.state.doc.firstChild?.attrs.picture).toEqual(previousPicture);
    _undo(page);
    expect(page.state.doc.lastChild?.attrs.picture).toEqual(previousPicture);
    expect(start).toHaveBeenCalledOnce();
  },
);
