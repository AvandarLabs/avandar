// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { changeTextKind } from "@/views/DataPageView/page/TextToolbar/changeTextKind";
import { TextKind } from "@/views/DataPageView/page/TextToolbar/TextKind/TextKind";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(html: string): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: html,
  });
  editor.commands.selectAll();
  editors.push(editor);
  return editor;
}

const LINES = `<h2 data-tile-id="a">Fresno</h2><p data-tile-id="b">Kern</p>`;

describe("TextKind", () => {
  it("names the kind when every selected line has the same one", () => {
    expect(TextKind.getSelected(_open("<h2>A</h2><h2>B</h2>").state)).toBe(
      "heading2",
    );
    expect(TextKind.getSelected(_open(LINES).state)).toBe("mixed");
  });

  it("changes every selected line and keeps their ids", () => {
    const editor = _open(LINES);
    const { tr } = editor.state;
    TextKind.set(tr, "quote");
    editor.view.dispatch(tr);

    expect(editor.getJSON().content).toMatchObject([
      { type: "quote", attrs: { id: "a" } },
      { type: "quote", attrs: { id: "b" } },
    ]);
  });
});

it.each(["heading1", "quote", "text"] as const)(
  "converts selected list items to %s and undoes",
  (kind) => {
    const editor = _open(
      "<p>before</p><ul><li><p>one</p></li><li><p>two</p></li></ul>",
    );
    const before = editor.getJSON();
    expect(() => {
      return changeTextKind(editor, kind);
    }).not.toThrow();
    expect(editor.state.doc.textContent).toBe("beforeonetwo");
    expect(
      editor.state.doc.children.every((node) => {
        return node.type.name !== "bulletList";
      }),
    ).toBe(true);
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);

it("skips incompatible kinds within a list item", () => {
  const editor = _open("<ul><li><p>one</p></li></ul>");
  expect(() => {
    return TextKind.set(editor.state.tr, "heading1");
  }).not.toThrow();
});

it.each(["heading1", "quote", "text"] as const)(
  "converts a nested list line to %s without losing siblings",
  (kind) => {
    const editor = _open(
      "<ul><li><p>one</p><ul><li><p>nested</p><ul><li><p>deep</p></li></ul></li><li><p>sibling</p></li></ul></li><li><p>last</p></li></ul>",
    );
    let position = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "deep") {
        position = pos;
      }
    });
    editor.commands.setTextSelection(position + 1);
    const before = editor.getJSON();
    expect(() => {
      return changeTextKind(editor, kind);
    }).not.toThrow();
    expect(editor.state.doc.textContent).toBe("onenesteddeepsiblinglast");
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);

function _findTextRange(options: {
  editor: Editor;
  start: string;
  end: string;
}): { from: number; to: number } {
  const { editor, start, end } = options;
  let from = 0;
  let to = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === start) {
      from = pos;
    }
    if (node.isText && node.text === end) {
      to = pos + 1;
    }
  });
  return { from, to };
}

it.each(["heading1", "quote", "text"] as const)(
  "converts selected lines across sibling child lists to %s",
  (kind) => {
    ["B", "C", "D"].forEach((end) => {
      const editor = _open(
        "<ul><li><p>A</p><ul><li><p>B</p></li></ul><ol><li><p>C</p></li></ol></li><li><p>D</p></li></ul>",
      );
      editor.commands.setTextSelection(
        _findTextRange({ editor, start: "B", end }),
      );
      const before = editor.getJSON();
      changeTextKind(editor, kind);
      expect(editor.state.doc.textContent).toBe("ABCD");
      expect(editor.getJSON().content?.[0]?.type).toBe("bulletList");
      const selected: string[] = [];
      editor.state.doc.descendants((node) => {
        if (
          node.isTextblock &&
          node.textContent >= "B" &&
          node.textContent <= end
        ) {
          selected.push(node.type.name);
        }
      });
      expect(selected).toEqual(
        Array.from({ length: end.charCodeAt(0) - 65 }, () => {
          return kind === "heading1"
            ? "heading"
            : kind === "text"
              ? "paragraph"
              : "quote";
        }),
      );
      expect(
        DataPageDocument.getStorageProblems(
          DataPageEditorAdapter.fromEditor(editor.getJSON()),
        ),
      ).toEqual([]);
      editor.commands.undo();
      expect(editor.getJSON()).toEqual(before);
    });
  },
);
