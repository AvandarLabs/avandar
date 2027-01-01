import { objectKeys } from "@avandar/utils";
import { closeHistory } from "@tiptap/pm/history";
import { PICTURE_ATTRIBUTES } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

type PictureBlockChanges = Partial<
  Pick<
    DataPageDocument.ImageBlock,
    "picture" | "alt" | "caption" | "width" | "height"
  >
>;

type PictureBlockEditor = Pick<
  Editor,
  "state" | "isEditable" | "isDestroyed"
> & {
  view: Pick<Editor["view"], "dispatch">;
};

function _getPictureAttributes(
  changes: PictureBlockChanges,
): Readonly<Record<string, unknown>> {
  return {
    ...Object.fromEntries(
      objectKeys(changes).map((name) => {
        return [PICTURE_ATTRIBUTES[name], changes[name] ?? null];
      }),
    ),
    ...(changes.picture
      ? { isPictureLeftBehind: false, pictureUploadToken: null }
      : {}),
  };
}

function _findById(doc: ProseMirrorNode, id: string): number | undefined {
  let position: number | undefined;
  doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.id === id) {
      position = pos;
    }
    return position === undefined;
  });
  return position;
}

type UpdatePictureBlockOptions = {
  id: string;
  changes: PictureBlockChanges;
  isPartOfAdding?: boolean;
  /** Joins successive keystrokes in the same picture field. */
  burst?: "alt" | "caption";
  pictureUploadToken?: PictureUploadToken;
};

function _update(
  editor: PictureBlockEditor,
  options: UpdatePictureBlockOptions,
): boolean {
  if (editor.isDestroyed || !editor.isEditable) {
    return false;
  }
  const position = _findById(editor.state.doc, options.id);
  if (position === undefined) {
    return false;
  }
  if (
    options.pictureUploadToken !== undefined &&
    editor.state.doc.nodeAt(position)?.attrs.pictureUploadToken !==
      options.pictureUploadToken
  ) {
    return false;
  }
  const { tr } = editor.state;
  setBlockAttributes(tr, {
    position,
    attributes: _getPictureAttributes(options.changes),
  });
  const { burst } = options;
  editor.view.dispatch(
    options.isPartOfAdding
      ? tr.setMeta("addToHistory", false)
      : burst === undefined
        ? closeHistory(tr)
        : joinUndoBurst({
            view: editor.view,
            tr,
            name: `picture-block:${options.id}:${burst}`,
          }),
  );
  return true;
}

/** Finds and updates picture blocks in the data page editor. */
export const PictureBlockUpdates = {
  /** Finds where the picture starts, including inside rows and boxes. */
  findById: _findById,
  /** Applies a picture edit to an editable page and preserves undo history. */
  update: _update,
};
