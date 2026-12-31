import { objectKeys } from "@avandar/utils";
import { closeHistory } from "@tiptap/pm/history";
import { PICTURE_ATTRIBUTES } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { Editor } from "@tiptap/core";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** Applies a picture edit to an editable page and preserves editor undo history. */
export function updatePictureBlock(editor: Editor, options: {
  id: string;
  changes: Partial<Pick<DataPageDocument.ImageBlock, "picture" | "alt" | "caption" | "width" | "height">>;
  isPartOfAdding?: boolean;
}): boolean {
  let position: number | undefined;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.id === options.id) position = pos;
  });
  if (position === undefined || !editor.isEditable) return false;
  const { tr } = editor.state;
  setBlockAttributes(tr, { position, attributes: { ...Object.fromEntries(objectKeys(options.changes).map((name) => [PICTURE_ATTRIBUTES[name], options.changes[name] ?? null])), ...(options.changes.picture ? { isPictureLeftBehind: false } : {}) } });
  editor.view.dispatch(options.isPartOfAdding ? tr.setMeta("addToHistory", false) : closeHistory(tr));
  return true;
}
