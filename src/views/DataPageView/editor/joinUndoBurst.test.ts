// @vitest-environment happy-dom
import { history, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { afterEach, describe, expect, it } from "vitest";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*", toDOM: () => ["p", 0] },
    text: {},
  },
});

let view: EditorView;

afterEach(() => {
  view.destroy();
});

function _open(text = ""): EditorView {
  view = new EditorView(document.createElement("div"), {
    state: EditorState.create({
      schema,
      doc: schema.node("doc", null, [
        schema.node("paragraph", null, text ? [schema.text(text)] : []),
      ]),
      plugins: [history()],
    }),
  });
  return view;
}

function _insert(view: EditorView, text: string, burst: boolean): void {
  const position = burst ? view.state.doc.content.size - 1 : 1;
  const tr = view.state.tr.insertText(text, position);
  view.dispatch(burst ? joinUndoBurst({ view, tr, name: "title" }) : tr);
}

function _undo(view: EditorView): void {
  undo(view.state, view.dispatch);
}

describe("joinUndoBurst", () => {
  it("groups consecutive edits in the same burst", () => {
    const editor = _open();
    _insert(editor, "a", true);
    _insert(editor, "b", true);

    _undo(editor);

    expect(editor.state.doc.textContent).toBe("");
  });

  it("starts a new undo step after an ordinary edit", () => {
    const editor = _open("initial");
    _insert(editor, "a", true);
    _insert(editor, "b", false);
    _insert(editor, "c", true);

    _undo(editor);
    expect(editor.state.doc.textContent).toBe("binitiala");
    _undo(editor);
    expect(editor.state.doc.textContent).toBe("initiala");
    _undo(editor);
    expect(editor.state.doc.textContent).toBe("initial");
  });
});
