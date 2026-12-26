// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { closeHistory, redo, undo } from "@tiptap/pm/history";
import { AllSelection, NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";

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
  it("preserves redo when an add line is canceled", () => {
    const editor = _editor();
    editor.view.dispatch(closeHistory(editor.state.tr.insertText("!", 6)));
    undo(editor.state, editor.view.dispatch);
    AddLine.open(editor.view, 0);
    AddLine.close({ view: editor.view });
    redo(editor.state, editor.view.dispatch);
    expect(editor.state.doc.textContent).toBe("Hello!");
    editor.destroy();
  });

  it("preserves the hint-clearing redo after canceling a reused line", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { id: "hinted", hint: "Say why", align: "center" },
        },
      ],
    });
    editor.view.dispatch(closeHistory(editor.state.tr.insertText("abc", 1)));
    const typed = editor.getJSON();
    undo(editor.state, editor.view.dispatch);
    AddLine.open(editor.view, 0);
    AddLine.close({ view: editor.view });
    redo(editor.state, editor.view.dispatch);
    expect(editor.getJSON()).toEqual(typed);
    editor.view.dispatch(editor.state.tr.delete(1, 4));
    expect(editor.state.doc.firstChild?.attrs.hint).toBeNull();
    editor.destroy();
  });

  it("keeps the open line when the active range belongs to it", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    AddLine.close({ view: editor.view, exceptRange: { from: 8, to: 9 } });
    expect(AddLine.isUntouched(editor.view)).toBe(true);
    AddLine.close({ view: editor.view, exceptRange: { from: 1, to: 4 } });
    expect(editor.state.doc.textContent).toBe("Hello");
    editor.destroy();
  });

  it("preserves a hint in clean snapshots and on close", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", attrs: { hint: "Say why", align: "center" } },
      ],
    });
    AddLine.open(editor.view, 0);
    expect(AddLine.getCleanDoc(editor.view).firstChild?.attrs.hint).toBe(
      "Say why",
    );
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.firstChild?.attrs.hint).toBe("Say why");
    editor.destroy();
  });

  it.each(["forward", "reverse", "all"])(
    "preserves %s selection on close",
    (kind) => {
      const editor = _editor();
      editor.commands.setContent({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "hello" }] },
          { type: "paragraph", content: [{ type: "text", text: "other" }] },
        ],
      });
      AddLine.open(editor.view, 0);
      const selection =
        kind === "all"
          ? new AllSelection(editor.state.doc)
          : TextSelection.create(
              editor.state.doc,
              kind === "forward" ? 11 : 14,
              kind === "forward" ? 14 : 11,
            );
      editor.view.dispatch(editor.state.tr.setSelection(selection));
      AddLine.close({ view: editor.view });
      if (kind === "all") {
        expect(editor.state.selection).toBeInstanceOf(AllSelection);
      } else {
        expect([
          editor.state.selection.anchor,
          editor.state.selection.head,
        ]).toEqual(kind === "forward" ? [8, 11] : [11, 8]);
      }
      editor.destroy();
    },
  );

  it("keeps the open line in place when its plus is used", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First" }] },
        { type: "paragraph", content: [{ type: "text", text: "Second" }] },
        { type: "paragraph", content: [{ type: "text", text: "Third" }] },
      ],
    });
    AddLine.open(editor.view, 0);
    AddLine.open(editor.view, 7);
    expect(editor.state.doc.textContent).toBe("First/SecondThird");
    editor.destroy();
  });

  it.each([false, true])(
    "maps a target without an id after closing, trailing=%s",
    (trailing) => {
      const editor = _editor();
      editor.commands.setContent({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "hello" }] },
          { type: "lockedBlock", attrs: { block: { type: "unknown" } } },
          ...(trailing
            ? [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "after" }],
                },
              ]
            : []),
        ],
      });
      AddLine.open(editor.view, 0);
      AddLine.open(editor.view, 10);
      expect(editor.state.doc.child(1).type.name).toBe("lockedBlock");
      expect(editor.state.doc.child(2).textContent).toBe("/");
      if (trailing) {
        expect(editor.state.doc.child(3).textContent).toBe("after");
      }
      editor.destroy();
    },
  );

  it("preserves a node selection on close", () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "hello" }] },
        { type: "lockedBlock", attrs: { block: { type: "unknown" } } },
      ],
    });
    AddLine.open(editor.view, 0);
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 10)),
    );
    AddLine.close({ view: editor.view });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(7);
    editor.destroy();
  });

  it("keeps a hard break added to the temporary line", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.view.dispatch(
      editor.state.tr.insert(9, editor.schema.nodes.hardBreak!.create()),
    );
    AddLine.close({ view: editor.view });
    expect(editor.state.doc.child(1).childCount).toBe(2);
    editor.destroy();
  });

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

  it("undoes a choice without restoring the temporary slash", () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    const position = AddLine.prepareForChoice({
      view: editor.view,
      range: { from: 8, to: 9 },
    });
    expect(position).toBe(0);
    editor.view.dispatch(closeHistory(editor.state.tr.insertText("chosen", 6)));
    undo(editor.state, editor.view.dispatch);
    expect(editor.state.doc.textContent).toBe("Hello");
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
