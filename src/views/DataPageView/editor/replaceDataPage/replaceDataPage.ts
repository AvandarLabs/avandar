import { closeHistory } from "@tiptap/pm/history";
import { Selection } from "@tiptap/pm/state";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { Editor } from "@tiptap/core";

/** Applies a whole-page replacement, such as a template, as one undo step. */
export function replaceDataPage(
  editor: Editor,
  document: DataPageDocument.T,
  options: Readonly<{ pageType?: DataPageType }> = {},
): void {
  // Discard a temporary plus search before constructing the history step.
  const { view } = editor;
  AddLine.close({ view, discardQuery: true });
  const { state } = view;
  const { tr, schema, doc } = state;
  const page = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(document));
  tr.replaceWith(0, doc.content.size, page.content);
  const pageType = options.pageType ?? getDataPageAttribute(state, "pageType");
  Object.entries({ ...page.attrs, pageType }).forEach(([name, value]) => {
    tr.setDocAttribute(name, value);
  });
  tr.setSelection(Selection.atStart(tr.doc));
  view.dispatch(closeHistory(tr));
  view.dispatch(closeHistory(view.state.tr));
}
