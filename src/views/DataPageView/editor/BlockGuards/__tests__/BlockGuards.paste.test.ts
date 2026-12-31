// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import type { JSONContent } from "@tiptap/core";

vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: vi.fn() };
});

const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _createEditor(content: JSONContent[]): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep, BlockGuards],
    content: { type: "doc", content },
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

function _text(text: string): JSONContent {
  return {
    type: "paragraph",
    content: text ? [{ type: "text", text }] : [],
  };
}

function _row(columns: JSONContent[][]): JSONContent {
  return {
    type: "row",
    content: columns.map((content) => {
      return { type: "column", attrs: { width: 600 }, content };
    }),
  };
}

function _textPosition(options: { editor: Editor; text: string }): number {
  const positions: number[] = [];
  options.editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === options.text) {
      positions.push(pos);
    }
  });
  return positions[0]!;
}

function _copySelection(editor: Editor): string {
  return editor.view.serializeForClipboard(editor.state.selection.content()).dom
    .innerHTML;
}

function _outline(editor: Editor): string[] {
  return editor.state.doc.children.map((node) => {
    return node.isTextblock ? node.textContent : node.type.name;
  });
}

describe("BlockGuards when pasting into a column or box", () => {
  it.each([
    { name: "at the end of a paragraph", from: 4, to: 4 },
    { name: "in the middle of a paragraph", from: 2, to: 2 },
    { name: "over highlighted text", from: 1, to: 3 },
  ])(
    "pastes a copied row below the outer row $name in one undo step",
    (range) => {
      const source = _row([[_text("beta")], [_text("gamma")]]);
      const target = _row([[_text("cone"), _text("ctwo")], [_text("d")]]);
      const editor = _createEditor([source, target, _text("end")]);
      const before = editor.getJSON();
      editor.commands.setNodeSelection(0);
      const html = _copySelection(editor);
      const start = _textPosition({ editor, text: "cone" });
      editor.commands.setTextSelection({
        from: start + range.from,
        to: start + range.to,
      });
      editor.view.pasteHTML(html);

      expect(editor.getJSON().content).toMatchObject([
        source,
        target,
        source,
        _text("end"),
      ]);
      expect(editor.commands.undo()).toBe(true);
      expect(editor.getJSON()).toEqual(before);
    },
  );

  it("pastes a row below a column's callout without splitting its text", () => {
    const source = _row([[_text("beta")], [_text("gamma")]]);
    const target = _row([
      [
        {
          type: "cellContainer",
          attrs: { surface: "info" },
          content: [_text("note")],
        },
      ],
      [_text("d")],
    ]);
    const editor = _createEditor([source, target, _text("end")]);
    editor.commands.setNodeSelection(0);
    const html = _copySelection(editor);
    editor.commands.setTextSelection(
      _textPosition({ editor, text: "note" }) + 2,
    );
    editor.view.pasteHTML(html);

    expect(editor.getJSON().content).toMatchObject([
      source,
      target,
      source,
      _text("end"),
    ]);
  });

  it("pastes an open slice spanning text and a row below the target row", () => {
    const source = _row([[_text("beta")], [_text("gamma")]]);
    const target = _row([[_text("cone"), _text("ctwo")], [_text("d")]]);
    const editor = _createEditor([
      _text("alpha"),
      source,
      target,
      _text("end"),
    ]);
    editor.commands.setTextSelection({
      from: _textPosition({ editor, text: "alpha" }),
      to: _textPosition({ editor, text: "beta" }) + 2,
    });
    const html = _copySelection(editor);
    editor.commands.setTextSelection(
      _textPosition({ editor, text: "cone" }) + 4,
    );
    editor.view.pasteHTML(html);

    expect(editor.state.doc.child(2).toJSON()).toMatchObject(target);
    expect(
      editor.state.doc.children.slice(3).map((node) => {
        return node.textContent;
      }),
    ).toEqual(["alpha", "be", "end"]);
  });

  it.each(["from", "to"])(
    "protects a row when the selection's %s endpoint is inside a column",
    (inside) => {
      const source = _row([[_text("beta")], [_text("gamma")]]);
      const target = _row([[_text("cone"), _text("ctwo")], [_text("d")]]);
      const editor = _createEditor([
        source,
        _text("before"),
        target,
        _text("after"),
      ]);
      editor.commands.setNodeSelection(0);
      const html = _copySelection(editor);
      editor.commands.setTextSelection({
        from: _textPosition({
          editor,
          text: inside === "from" ? "cone" : "before",
        }),
        to:
          _textPosition({
            editor,
            text: inside === "from" ? "after" : "cone",
          }) + 2,
      });
      editor.view.pasteHTML(html);

      expect(editor.state.doc.child(2).toJSON()).toMatchObject(target);
      expect(_outline(editor)).toEqual(
        inside === "from"
          ? ["row", "before", "row", "after", "row"]
          : ["row", "before", "row", "row", "after"],
      );
    },
  );

  it("allows a row to paste inside a page-level callout", () => {
    const source = _row([[_text("beta")], [_text("gamma")]]);
    const editor = _createEditor([
      source,
      {
        type: "container",
        attrs: { surface: "info" },
        content: [_text("inside")],
      },
      _text("end"),
    ]);
    editor.commands.setNodeSelection(0);
    const html = _copySelection(editor);
    editor.commands.setTextSelection(
      _textPosition({ editor, text: "inside" }) + 6,
    );
    editor.view.pasteHTML(html);

    expect(_outline(editor)).toEqual(["row", "container", "end"]);
    expect(editor.state.doc.child(1).lastChild!.toJSON()).toMatchObject(source);
  });

  it.each([
    { html: "<span>new</span>", items: ["onenew", "two"] },
    {
      html: '<li data-pm-slice="0 0 []"><p>new</p></li><li><p>next</p></li>',
      items: ["one", "new", "next", "two"],
    },
  ])(
    "keeps pasted text and bare list items inside a column: $items",
    (options) => {
      const list: JSONContent = {
        type: "bulletList",
        content: ["one", "two"].map((text) => {
          return { type: "listItem", content: [_text(text)] };
        }),
      };
      const editor = _createEditor([
        _row([[list], [_text("d")]]),
        _text("end"),
      ]);
      editor.commands.setTextSelection(
        _textPosition({ editor, text: "one" }) + 3,
      );
      editor.view.pasteHTML(options.html);

      expect(_outline(editor)).toEqual(["row", "end"]);
      const column = editor.state.doc.firstChild!.firstChild!;
      expect(column.childCount).toBe(1);
      expect(column.firstChild!.type.name).toBe("bulletList");
      expect(
        column.firstChild!.children.map((item) => {
          return item.textContent;
        }),
      ).toEqual(options.items);
    },
  );
});
