/** Covers picture changes in editor history and on non-editable pages. */
import { getSchema } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { PictureBlockUpdates } from "./PictureBlockUpdates";
import type { Schema } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

function _makeImage(schema: Schema) {
  return schema.nodes.image!.create({
    id: "picture",
    picture: { fileId: "old.png" },
    alt: "",
  });
}

function _open(withPicture = true) {
  const schema = getSchema(createDataPageNodes());
  let state = EditorState.create({
    doc: schema.nodes.doc!.create(
      null,
      withPicture ? [_makeImage(schema)] : [schema.nodes.paragraph!.create()],
    ),
    plugins: [history()],
  });
  const dispatch = vi.fn((tr: Transaction) => {
    state = state.apply(tr);
  });
  let isEditable = true;
  const editor = {
    isDestroyed: false,
    get state() {
      return state;
    },
    get isEditable() {
      return isEditable;
    },
    view: { dispatch },
  } satisfies Parameters<typeof PictureBlockUpdates.update>[0];
  return {
    editor,
    dispatch,
    image: () => {
      return _makeImage(schema);
    },
    disable: () => {
      isEditable = false;
    },
    get state() {
      return state;
    },
    undo: () => {
      return undo(state, dispatch);
    },
    redo: () => {
      return redo(state, dispatch);
    },
  };
}

describe("PictureBlockUpdates.update", () => {
  it("undoes and redoes a replacement as one change", () => {
    const page = _open();
    expect(
      PictureBlockUpdates.update(page.editor, {
        id: "picture",
        changes: { picture: { fileId: "new.png" } },
      }),
    ).toBe(true);
    page.undo();
    expect(page.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "old.png",
    });
    page.redo();
    expect(page.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "new.png",
    });
  });
  it("includes the completed picture when adding a block is redone", () => {
    const page = _open(false);
    page.dispatch(page.state.tr.insert(0, page.image()));
    PictureBlockUpdates.update(page.editor, {
      id: "picture",
      changes: { picture: { fileId: "new.png" } },
      isPartOfAdding: true,
    });
    page.undo();
    expect(page.state.doc.firstChild?.type.name).not.toBe("image");
    page.redo();
    expect(page.state.doc.firstChild?.attrs.picture).toEqual({
      fileId: "new.png",
    });
  });
  it("clears the left-behind notice when a picture is stored", () => {
    const page = _open();
    page.dispatch(
      page.state.tr.setNodeAttribute(0, "isPictureLeftBehind", true),
    );
    PictureBlockUpdates.update(page.editor, {
      id: "picture",
      changes: { picture: { fileId: "new.png" } },
    });
    expect(page.state.doc.firstChild?.attrs.isPictureLeftBehind).toBe(false);
  });
  it("does not dispatch when the block is gone or editing is disabled", () => {
    const page = _open();
    expect(
      PictureBlockUpdates.update(page.editor, {
        id: "gone",
        changes: { alt: "a" },
      }),
    ).toBe(false);
    page.disable();
    expect(
      PictureBlockUpdates.update(page.editor, {
        id: "picture",
        changes: { alt: "a" },
      }),
    ).toBe(false);
    expect(page.dispatch).not.toHaveBeenCalled();
  });
});
