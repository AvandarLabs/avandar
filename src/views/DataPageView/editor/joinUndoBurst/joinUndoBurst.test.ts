// @vitest-environment happy-dom
import { history, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { afterEach, describe, expect, it } from "vitest";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: {
      content: "text*",
      toDOM: () => {
        return ["p", 0];
      },
    },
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

function _insert(options: {
  editorView: EditorView;
  text: string;
  burst: boolean;
}): void {
  const { editorView, text, burst } = options;
  const position = burst ? editorView.state.doc.content.size - 1 : 1;
  const tr = editorView.state.tr.insertText(text, position);
  editorView.dispatch(
    burst ? joinUndoBurst({ view: editorView, tr, name: "title" }) : tr,
  );
}

function _undo(editorView: EditorView): void {
  undo(editorView.state, editorView.dispatch);
}

describe("joinUndoBurst", () => {
  it("groups consecutive edits in the same burst", () => {
    const editor = _open();
    _insert({ editorView: editor, text: "a", burst: true });
    _insert({ editorView: editor, text: "b", burst: true });

    _undo(editor);

    expect(editor.state.doc.textContent).toBe("");
  });

  it("starts a new undo step after an ordinary edit", () => {
    const editor = _open("initial");
    _insert({ editorView: editor, text: "a", burst: true });
    _insert({ editorView: editor, text: "b", burst: false });
    _insert({ editorView: editor, text: "c", burst: true });

    _undo(editor);
    expect(editor.state.doc.textContent).toBe("binitiala");
    _undo(editor);
    expect(editor.state.doc.textContent).toBe("initiala");
    _undo(editor);
    expect(editor.state.doc.textContent).toBe("initial");
  });
});
