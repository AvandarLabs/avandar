// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { notifySuccess } from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { createBlockSelectionKeys } from "@/views/DataPageView/editor/createBlockSelectionKeys";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import type { JSONContent } from "@tiptap/core";

vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: vi.fn() };
});

const editors: Editor[] = [];
const onEnterGadget = vi.fn(() => {
  return true;
});

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  vi.mocked(notifySuccess).mockClear();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _createEditor(content: JSONContent[]): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      BlockGuards,
      createBlockSelectionKeys({ onEnterGadget }),
    ],
    content: { type: "doc", content },
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

const MAP: JSONContent = {
  type: "gadget",
  attrs: { id: "map", kind: "map", settings: {} },
};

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
  return editor.view.serializeForClipboard(editor.state.selection.content())
    .dom.innerHTML;
}

/** The page's blocks: text as is, and other nodes by type. */
function _outline(editor: Editor): string[] {
  return editor.state.doc.children.map((node) => {
    return node.isTextblock ? node.textContent : node.type.name;
  });
}

function _press(options: { editor: Editor; key: string }): boolean {
  const { editor, key } = options;
  const event = new KeyboardEvent("keydown", { key });
  return (
    editor.view.someProp("handleKeyDown", (handler) => {
      return handler(editor.view, event);
    }) ?? false
  );
}

function _type(options: { editor: Editor; text: string }): boolean {
  const { view, state } = options.editor;
  const { from, to } = state.selection;
  return (
    view.someProp("handleTextInput", (handler) => {
      return handler(view, from, to, options.text, () => {
        return state.tr.insertText(options.text);
      });
    }) ?? false
  );
}

/** Cuts what is selected, and returns what lands on the clipboard. */
function _cut(editor: Editor): string {
  const clipboardData = new DataTransfer();
  editor.view.dom.dispatchEvent(
    new ClipboardEvent("cut", {
      clipboardData,
      bubbles: true,
      cancelable: true,
    }),
  );
  return clipboardData.getData("text/html");
}

describe("BlockGuards with a block selected", () => {
  it.each([
    ["a gadget", MAP],
    ["a text block", _text("Fresno")],
  ])("ignores what is typed over %s", (_name, block) => {
    const editor = _createEditor([block]);
    const before = _outline(editor);
    editor.commands.setNodeSelection(0);

    expect(_type({ editor, text: "x" })).toBe(true);
    expect(_outline(editor)).toEqual(before);
  });

  it("ignores text that does not come from single keys", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setNodeSelection(0);
    const event = new InputEvent("beforeinput", {
      inputType: "insertText",
      data: "text from dictation",
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it("pastes below it", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setNodeSelection(0);
    editor.view.pasteText("pasted");

    expect(_outline(editor)).toEqual(["gadget", "pasted", "end"]);
  });

  it("does nothing when an empty slice is pasted", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setNodeSelection(0);
    editor.view.pasteText("");
    expect(_outline(editor)).toEqual(["gadget", "end"]);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it("starts a line of text below a gadget on Enter", () => {
    const editor = _createEditor([MAP]);
    editor.commands.setNodeSelection(0);
    _press({ editor, key: "Enter" });

    expect(_outline(editor)).toEqual(["gadget", ""]);
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
  });

  it("removes it on Backspace, and undo brings it back", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setNodeSelection(0);
    _press({ editor, key: "Backspace" });
    expect(_outline(editor)).toEqual(["end"]);

    editor.commands.undo();
    expect(_outline(editor)).toEqual(["gadget", "end"]);
  });

  it("leaves a blank line when the last block goes", () => {
    const editor = _createEditor([MAP]);
    editor.commands.setNodeSelection(0);
    _press({ editor, key: "Delete" });

    expect(_outline(editor)).toEqual([""]);
  });
});

describe("BlockGuards when something is cut", () => {
  it("copies a gadget, leaves it where it is, and says so", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setNodeSelection(0);

    expect(_cut(editor)).toContain("data-page-gadget");
    expect(_outline(editor)).toEqual(["gadget", "end"]);
    expect(notifySuccess).toHaveBeenCalledExactlyOnceWith(
      "Copied. It stays here until you delete it.",
    );
  });

  it("preserves locked blocks in a mixed cut", () => {
    const locked: JSONContent = {
      type: "lockedBlock",
      attrs: { block: { type: "divider", id: "locked" } },
    };
    const editor = _createEditor([_text("before"), locked, _text("after")]);
    const before = editor.getJSON();
    editor.commands.setTextSelection({
      from: 1,
      to: editor.state.doc.content.size - 1,
    });
    _cut(editor);
    expect(editor.getJSON()).toEqual(before);
  });

  it.each(["row", "container", "row with a callout"])(
    "keeps a selected %s with a locked descendant and copies safely",
    (kind) => {
      const unknown = {
        type: "unknown",
        raw: { type: "future", id: "f1", message: "locked payload" },
      };
      const locked: JSONContent = {
        type: "lockedBlock",
        attrs: { block: unknown },
      };
      const box: JSONContent = {
        type: kind === "container" ? "container" : "cellContainer",
        attrs: { tone: "info" },
        content: [locked],
      };
      const selected: JSONContent =
        kind === "container"
          ? box
          : {
              type: "row",
              content: [
                {
                  type: "column",
                  attrs: { width: 600 },
                  content: [kind === "row" ? locked : box],
                },
                { type: "column", attrs: { width: 600 }, content: [MAP] },
              ],
            };
      const editor = _createEditor([_text("before"), selected, _text("after")]);
      const before = editor.getJSON();
      editor.commands.setNodeSelection(editor.state.doc.firstChild!.nodeSize);

      const html = _cut(editor);

      expect(editor.getJSON()).toEqual(before);
      expect(JSON.stringify(editor.getJSON())).toBe(JSON.stringify(before));
      const reopened = DataPageDocument.fromJson(
        DataPageDocument.toJson(
          DataPageEditorAdapter.fromEditor(editor.getJSON()),
        ),
      );
      const expectedBox = { type: "container", blocks: [unknown] };
      expect(reopened).toMatchObject({
        status: "ready",
        document: {
          blocks: [
            { type: "paragraph" },
            kind === "container"
              ? expectedBox
              : {
                  type: "row",
                  columns: [
                    { blocks: [kind === "row" ? unknown : expectedBox] },
                    { blocks: [{ type: "gadget" }] },
                  ],
                },
            { type: "paragraph" },
          ],
        },
      });
      expect(html).not.toContain("locked payload");
      expect(notifySuccess).toHaveBeenCalledExactlyOnceWith(
        "Copied. It stays here until you delete it.",
      );
    },
  );

  it("takes a row away as usual, with the gadget in it", () => {
    const row: JSONContent = {
      type: "row",
      content: [
        { type: "column", attrs: { width: 600 }, content: [MAP] },
        { type: "column", attrs: { width: 600 }, content: [_text("Fresno")] },
      ],
    };
    const editor = _createEditor([row, _text("end")]);
    editor.commands.setNodeSelection(0);

    expect(_cut(editor)).toContain("data-page-gadget");
    expect(_outline(editor)).toEqual(["end"]);
    expect(notifySuccess).not.toHaveBeenCalled();

    editor.commands.undo();
    expect(_outline(editor)).toEqual(["row", "end"]);
  });

  it("takes a text block away as usual", () => {
    const editor = _createEditor([_text("Fresno"), _text("end")]);
    editor.commands.setNodeSelection(0);

    expect(_cut(editor)).toContain("Fresno");
    expect(_outline(editor)).toEqual(["end"]);
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe("BlockGuards when pasting into a column or box", () => {
  it.each([
    { name: "at the end of a paragraph", from: 4, to: 4 },
    { name: "in the middle of a paragraph", from: 2, to: 2 },
    { name: "over highlighted text", from: 1, to: 3 },
  ])("pastes a copied row below the outer row $name in one undo step", (range) => {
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
  });

  it("pastes a row below a column's callout without splitting its text", () => {
    const source = _row([[_text("beta")], [_text("gamma")]]);
    const target = _row([
      [{ type: "cellContainer", attrs: { surface: "info" }, content: [_text("note")] }],
      [_text("d")],
    ]);
    const editor = _createEditor([source, target, _text("end")]);
    editor.commands.setNodeSelection(0);
    const html = _copySelection(editor);
    editor.commands.setTextSelection(_textPosition({ editor, text: "note" }) + 2);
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
    const editor = _createEditor([_text("alpha"), source, target, _text("end")]);
    editor.commands.setTextSelection({
      from: _textPosition({ editor, text: "alpha" }),
      to: _textPosition({ editor, text: "beta" }) + 2,
    });
    const html = _copySelection(editor);
    editor.commands.setTextSelection(_textPosition({ editor, text: "cone" }) + 4);
    editor.view.pasteHTML(html);

    expect(editor.state.doc.child(2).toJSON()).toMatchObject(target);
    expect(editor.state.doc.children.slice(3).map((node) => {
      return node.textContent;
    })).toEqual(["alpha", "be", "end"]);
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
        from: _textPosition({ editor, text: inside === "from" ? "cone" : "before" }),
        to: _textPosition({ editor, text: inside === "from" ? "after" : "cone" }) + 2,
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
      { type: "container", attrs: { surface: "info" }, content: [_text("inside")] },
      _text("end"),
    ]);
    editor.commands.setNodeSelection(0);
    const html = _copySelection(editor);
    editor.commands.setTextSelection(_textPosition({ editor, text: "inside" }) + 6);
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
  ])("keeps pasted text and bare list items inside a column: $items", (options) => {
    const list: JSONContent = {
      type: "bulletList",
      content: ["one", "two"].map((text) => {
        return { type: "listItem", content: [_text(text)] };
      }),
    };
    const editor = _createEditor([_row([[list], [_text("d")]]), _text("end")]);
    editor.commands.setTextSelection(_textPosition({ editor, text: "one" }) + 3);
    editor.view.pasteHTML(options.html);

    expect(_outline(editor)).toEqual(["row", "end"]);
    const column = editor.state.doc.firstChild!.firstChild!;
    expect(column.childCount).toBe(1);
    expect(column.firstChild!.type.name).toBe("bulletList");
    expect(column.firstChild!.children.map((item) => {
      return item.textContent;
    })).toEqual(options.items);
  });
});

describe("BlockGuards with the caret beside a gadget", () => {
  it.each([
    ["before", "Backspace", [MAP, _text("after")], 2],
    ["after", "Delete", [_text("before"), MAP], 7],
  ])("selects the gadget %s on %s", (_side, key, content, caret) => {
    const editor = _createEditor(content);
    const before = _outline(editor);
    editor.commands.setTextSelection(caret);
    _press({ editor, key });

    expect(_outline(editor)).toEqual(before);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it("removes a blank line first on Backspace", () => {
    const editor = _createEditor([MAP, _text("")]);
    editor.commands.setTextSelection(2);
    _press({ editor, key: "Backspace" });

    expect(_outline(editor)).toEqual(["gadget"]);
  });
});

describe("createBlockSelectionKeys", () => {
  it("selects the block around the caret on Escape, and Enter goes back", () => {
    const editor = _createEditor([_text("Fresno"), _text("Kern")]);
    editor.commands.setTextSelection(3);
    _press({ editor, key: "Escape" });
    expect(editor.state.selection).toMatchObject({ from: 0, to: 8 });

    _press({ editor, key: "Enter" });
    expect(editor.state.selection).toMatchObject({ from: 7, to: 7 });
    expect(_outline(editor)).toEqual(["Fresno", "Kern"]);
  });

  it("selects a whole list from a line nested in it", () => {
    const editor = _createEditor([_text("Fresno")]);
    editor.commands.setContent(
      "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>",
    );
    editor.commands.setTextSelection(8);
    _press({ editor, key: "Escape" });

    expect(editor.state.selection).toMatchObject({ from: 0 });
  });

  it("goes into a selected gadget on Tab, and nowhere else", () => {
    const editor = _createEditor([MAP, _text("end")]);
    editor.commands.setTextSelection(2);
    expect(_press({ editor, key: "Tab" })).toBe(false);

    editor.commands.setNodeSelection(0);
    expect(_press({ editor, key: "Tab" })).toBe(true);
    expect(onEnterGadget).toHaveBeenCalledExactlyOnceWith("map");
  });
});
