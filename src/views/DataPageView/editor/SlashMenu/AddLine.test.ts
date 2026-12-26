// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine";

function _editor(): Editor {
  return new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
      ],
    },
  });
}

describe("AddLine", () => {
  it("keeps a chosen item and allows undoing the insertion", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    AddLine.chosen(editor.view);
    const { state, view } = editor;
    view.dispatch(closeHistory(state.tr.insertText("chosen", 8, 9)));
    AddLine.close({ view, text: "/" });
    expect(view.state.doc.textContent).toBe("Hellochosen");
    undo(view.state, view.dispatch);
    expect(view.state.doc.textContent).toBe("Hello/");
    editor.destroy();
  });

  it("removes an unused line on cancellation", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    AddLine.close({ view: editor.view, text: "/" });
    expect(editor.state.doc.textContent).toBe("Hello");
    expect(editor.state.doc.childCount).toBe(1);
    editor.destroy();
  });
});
