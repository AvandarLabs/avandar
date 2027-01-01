import { closeHistory } from "@tiptap/pm/history";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";

/** What a page has besides its blocks. Undo covers all of it. */
export type DataPageAttributes = Pick<
  DataPageDocument.T,
  "header" | "style" | "filters" | "fieldLinks"
> & { pageType: DataPageType };

/** A part of the open page that is not a block, such as its header. */
export function getDataPageAttribute<TName extends keyof DataPageAttributes>(
  state: EditorState,
  name: TName,
): DataPageAttributes[TName] {
  return state.doc.attrs[name];
}

/**
 * Changes a part of the open page that is not a block, as an undo step of its
 * own. Changes with the same `burst` in quick succession are one step, for
 * example each letter of a title.
 */
export function setDataPageAttribute<TName extends keyof DataPageAttributes>(
  editor: Editor,
  options: Readonly<{
    name: TName;
    value: DataPageAttributes[TName];
    burst?: string;
  }>,
): void {
  const { name, value, burst } = options;
  const { view, state } = editor;
  const tr = state.tr.setDocAttribute(name, value);
  view.dispatch(
    burst === undefined
      ? closeHistory(tr)
      : joinUndoBurst({ view, tr, name: burst }),
  );
}
