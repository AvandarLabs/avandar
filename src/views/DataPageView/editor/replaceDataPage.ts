import { closeHistory } from "@tiptap/pm/history";
import { Selection } from "@tiptap/pm/state";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Editor } from "@tiptap/core";

/** Puts another page in place of the open one, as one undo step. */
export function replaceDataPage(
  editor: Editor,
  document: DataPageDocument.T,
): void {
  const { tr, schema, doc } = editor.state;
  const page = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(document));
  tr.replaceWith(0, doc.content.size, page.content);
  Object.entries(page.attrs).forEach(([name, value]) => {
    tr.setDocAttribute(name, value);
  });
  tr.setSelection(Selection.atStart(tr.doc));
  editor.view.dispatch(closeHistory(tr));
  editor.view.dispatch(closeHistory(editor.state.tr));
}
