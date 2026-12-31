import { objectKeys } from "@avandar/utils";
import { closeHistory } from "@tiptap/pm/history";
import { PICTURE_ATTRIBUTES } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/**
 * Finds where a picture with this id starts, including inside rows and boxes.
 */
export function findPictureBlock(
  doc: ProseMirrorNode,
  id: string,
): number | undefined {
  let position: number | undefined;
  doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.id === id) {
      position = pos;
    }
    return position === undefined;
  });
  return position;
}

/**
 * Applies a picture edit to an editable page and preserves editor undo history.
 */
export function updatePictureBlock(
  editor: Editor,
  options: {
    id: string;
    changes: Partial<
      Pick<
        DataPageDocument.ImageBlock,
        "picture" | "alt" | "caption" | "width" | "height"
      >
    >;
    isPartOfAdding?: boolean;
    pictureUploadToken?: PictureUploadToken;
  },
): boolean {
  if (editor.isDestroyed || !editor.isEditable) {
    return false;
  }
  const position = findPictureBlock(editor.state.doc, options.id);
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
    attributes: {
      ...Object.fromEntries(
        objectKeys(options.changes).map((name) => {
          return [PICTURE_ATTRIBUTES[name], options.changes[name] ?? null];
        }),
      ),
      ...(options.changes.picture
        ? { isPictureLeftBehind: false, pictureUploadToken: null }
        : {}),
    },
  });
  editor.view.dispatch(
    options.isPartOfAdding
      ? tr.setMeta("addToHistory", false)
      : closeHistory(tr),
  );
  return true;
}
