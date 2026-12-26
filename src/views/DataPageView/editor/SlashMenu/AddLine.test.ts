// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine";

function _editor(): Editor {
  return new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
      ],
    },
  });
}

describe("AddLine", () => {
  it("preserves other edits when closing an open line", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.view.dispatch(
      editor.state.tr.setDocAttribute("header", { title: "County report" }),
    );
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.attrs.header.title).toBe("County report");
    expect(editor.state.doc.textContent).toBe("Hello");
    editor.destroy();
  });

  it("replaces an earlier open line", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First" }] },
        { type: "paragraph", content: [{ type: "text", text: "Second" }] },
      ],
    });
    AddLine.open(editor.view, 0);
    AddLine.open(editor.view, editor.state.doc.content.size - 8);
    expect(editor.state.doc.textContent.match(/\//g)).toHaveLength(1);
    editor.destroy();
  });

  it("provides a clean document while an add line is open", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    expect(AddLine.getCleanDoc(editor.view).textContent).toBe("Hello");
    editor.destroy();
  });

  it("marks temporary transactions and restores a reused blank line", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [{ type: "paragraph" }],
    });
    let temporary = false;
    editor.on("transaction", ({ transaction }) => {
      temporary ||= AddLine.isTemporaryTransaction(transaction);
    });
    AddLine.open(editor.view, 0);
    expect(temporary).toBe(true);
    expect(AddLine.getCleanDoc(editor.view).textContent).toBe("");
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.textContent).toBe("");
    editor.destroy();
  });

  it("preserves a slash deleted in a separate edit", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.view.dispatch(closeHistory(editor.state.tr.delete(8, 9)));
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.textContent).toBe("Hello");
    editor.destroy();
  });

  it("preserves inserted content when the line is edited", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.view.dispatch(editor.state.tr.insertText("pasted", 9));
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.textContent).toBe("Hello/pasted");
    editor.destroy();
  });

  it("undoes opening without undoing earlier typing", () => {
    const editor = _editor();
    editor.view.dispatch(
      closeHistory(editor.state.tr.insertText("CURRENT", 6)),
    );
    AddLine.open(editor.view, 0);
    undo(editor.state, editor.view.dispatch);
    expect(editor.state.doc.textContent).toBe("HelloCURRENT");
    editor.destroy();
  });

  it("keeps a chosen item and allows undoing the insertion", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    AddLine.chosen(editor.view);
    const { state, view } = editor;
    view.dispatch(closeHistory(state.tr.insertText("chosen", 8, 9)));
    AddLine.close({ view });
    expect(view.state.doc.textContent).toBe("Hellochosen");
    undo(view.state, view.dispatch);
    expect(view.state.doc.textContent).toBe("Hello/");
    editor.destroy();
  });

  it("removes an unused line on cancellation", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.textContent).toBe("Hello");
    expect(editor.state.doc.childCount).toBe(1);
    editor.destroy();
  });
});
