import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import type { Slice } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

const pageStartPastes = new WeakSet<ClipboardEvent>();

function _isPageStartPaste(event: ClipboardEvent): boolean {
  return pageStartPastes.has(event);
}

function _pasteAtPageStart(view: EditorView, event: ClipboardEvent): boolean {
  const clipboard = event.clipboardData;
  const html = clipboard?.getData("text/html");
  const text = clipboard?.getData("text/plain");
  if (!html && !text) {
    return false;
  }
  const { doc, selection, tr } = view.state;
  // Parse in the page's context, even if the last caret was in a list or code.
  view.dispatch(tr.setSelection(NodeSelection.create(doc, 0)));
  pageStartPastes.add(event);
  try {
    if (html) {
      view.pasteHTML(html, event);
    }
    if (text && view.state.doc === doc) {
      view.pasteText(text, event);
    }
  } finally {
    pageStartPastes.delete(event);
    if (view.state.doc === doc) {
      view.dispatch(view.state.tr.setSelection(selection));
    }
  }
  return view.state.doc !== doc;
}

function _insertPageStartSlice(options: {
  view: EditorView;
  slice: Slice;
}): boolean {
  const { view, slice } = options;
  if (slice.size === 0) {
    return true;
  }
  const tr = view.state.tr.replaceRange(0, 0, slice);
  if (tr.docChanged) {
    const end = tr.mapping.map(0, 1);
    tr.setSelection(Selection.near(tr.doc.resolve(end), -1));
    view.dispatch(
      closeHistory(tr)
        .setMeta("paste", true)
        .setMeta("uiEvent", "paste")
        .scrollIntoView(),
    );
  }
  return true;
}

/** Pastes clipboard content into a new first block at the top of a page. */
export const PageStartPaste = {
  /** Checks whether a paste event was started at the top of the page. */
  isPageStartPaste: _isPageStartPaste,

  /**
   * Pastes into a new first block using the editor's clipboard parser and
   * hooks.
   */
  pasteAtPageStart: _pasteAtPageStart,

  /**
   * Inserts the parsed clipboard contents before the first block in one step.
   */
  insertSlice: _insertPageStartSlice,
};
