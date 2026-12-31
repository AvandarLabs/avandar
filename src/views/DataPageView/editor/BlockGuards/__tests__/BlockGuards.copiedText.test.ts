// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { CanvasPaste } from "@/views/DataPageView/editor/CanvasPaste/CanvasPaste";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import type { JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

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

function _line(text: string): JSONContent {
  return {
    type: "paragraph",
    content: text ? [{ type: "text", text }] : [],
  };
}

function _list(...texts: string[]): JSONContent {
  return {
    type: "bulletList",
    content: texts.map((text) => {
      return { type: "listItem", content: [_line(text)] };
    }),
  };
}

function _item(y: number, content: JSONContent[]): JSONContent {
  return { type: "canvasItem", attrs: { y }, content };
}

function _column(content: JSONContent[]): JSONContent {
  return { type: "column", attrs: { width: 600 }, content };
}

/**
 * A canvas area with a written item, another one and a blank one, then two
 * columns, a callout and a last line.
 */
function _createEditor(): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      BlockGuards,
      CanvasPaste,
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "canvasArea",
          content: [
            _item(0, [
              _line("alpha"),
              _line("omega"),
              _list("uno", "dos"),
              _line("tail"),
            ]),
            _item(200, [_line("beta")]),
            _item(400, [_line("")]),
          ],
        },
        {
          type: "row",
          content: [
            _column([
              _line("gamma"),
              _line("kappa"),
              _list("tres", "cuatro"),
              _line("coda"),
            ]),
            _column([_line("delta")]),
          ],
        },
        {
          type: "container",
          attrs: { surface: "info" },
          content: [_line("note")],
        },
        _line("end"),
      ],
    },
    // The app cleans whatever is pasted, its own copies too.
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

/** Where a character is. A blank `text` finds the blank line. */
function _position(options: {
  editor: Editor;
  text: string;
  offset: number;
}): number {
  const { editor, text, offset } = options;
  let found = -1;
  editor.state.doc.descendants((node, position) => {
    const isMatch = text
      ? node.isTextblock && node.textContent === text
      : node.type.name === "paragraph" && node.content.size === 0;
    if (found < 0 && isMatch) {
      found = position + 1 + offset;
    }
  });
  return found;
}

/** A place in a line: its text and how many characters in. */
type Place = readonly [text: string, offset: number];
type Range = readonly [from: Place, to: Place];

function _select(editor: Editor, [from, to]: Range): void {
  editor.commands.setTextSelection({
    from: _position({ editor, text: from[0], offset: from[1] }),
    to: _position({ editor, text: to[0], offset: to[1] }),
  });
}

/** Selects the whole block that starts at `position`. */
function _selectBlock(editor: Editor, position: number): void {
  editor.view.dispatch(
    editor.state.tr.setSelection(
      NodeSelection.create(editor.state.doc, position),
    ),
  );
}

/** Copies or cuts as someone does, and returns the copied HTML. */
function _take(editor: Editor, type: "copy" | "cut"): string {
  const clipboardData = new DataTransfer();
  editor.view.dom.dispatchEvent(
    new ClipboardEvent(type, { clipboardData, cancelable: true }),
  );
  return clipboardData.getData("text/html");
}

/** What a page holds, with each line as its text. */
function _outline(node: ProseMirrorNode): unknown {
  if (node.isTextblock) {
    return node.textContent;
  }
  const content = node.children.map(_outline);
  return node.type.name === "paragraph" || node.type.name === "doc"
    ? content
    : { [node.type.name]: content };
}

function _itemsOf(editor: Editor): unknown[] {
  return editor.state.doc.firstChild!.children.map((item) => {
    return item.children.map(_outline);
  });
}

function _columnsOf(editor: Editor): unknown[] {
  return editor.state.doc.child(1).children.map((column) => {
    return column.children.map(_outline);
  });
}

function _blockNames(editor: Editor): string[] {
  return editor.state.doc.children.map((node) => {
    return node.type.name;
  });
}

const PAGE_BLOCKS = ["canvasArea", "row", "container", "paragraph"];

const UNO_DOS = {
  bulletList: [{ listItem: ["uno"] }, { listItem: ["dos"] }],
};

function _bullets(...texts: string[]): object {
  return {
    bulletList: texts.map((text) => {
      return { listItem: [text] };
    }),
  };
}

/** What the written item holds, as the page starts out. */
const WRITTEN_ITEM = ["alpha", "omega", UNO_DOS, "tail"];

/** What is copied from the written item, and what it reads as once pasted. */
const ITEM_COPIES: ReadonlyArray<{
  name: string;
  range: Range;
  /** The lines that pasting at the end of a line `before` gives. */
  pasted: (before: string) => unknown[];
  /** What cutting it leaves above the last line of the written item. */
  left: unknown[];
}> = [
  {
    name: "a word",
    range: [
      ["alpha", 1],
      ["alpha", 3],
    ],
    pasted: (before) => {
      return [`${before}lp`];
    },
    left: ["aha", "omega", UNO_DOS],
  },
  {
    name: "one line",
    range: [
      ["alpha", 0],
      ["alpha", 5],
    ],
    pasted: (before) => {
      return [`${before}alpha`];
    },
    left: ["", "omega", UNO_DOS],
  },
  {
    name: "two lines",
    range: [
      ["alpha", 2],
      ["omega", 2],
    ],
    pasted: (before) => {
      return [`${before}pha`, "om"];
    },
    left: ["alega", UNO_DOS],
  },
  {
    name: "a line with a list",
    range: [
      ["omega", 2],
      ["uno", 2],
    ],
    pasted: (before) => {
      return [`${before}ega`, _bullets("un")];
    },
    left: ["alpha", "omo", _bullets("dos")],
  },
];

describe("BlockGuards when pasting text copied inside a canvas item", () => {
  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in the same item",
    ({ range, pasted }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "copy");
      _select(editor, [
        ["tail", 4],
        ["tail", 4],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, ...pasted("tail")],
        ["beta"],
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in another item",
    ({ range, pasted }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "copy");
      _select(editor, [
        ["beta", 4],
        ["beta", 4],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, "tail"],
        pasted("beta"),
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name into a blank item",
    ({ range, pasted }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "copy");
      _select(editor, [
        ["", 0],
        ["", 0],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, "tail"],
        ["beta"],
        pasted(""),
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name that was cut at the cursor",
    ({ range, pasted, left }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "cut");
      _select(editor, [
        ["tail", 4],
        ["tail", 4],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_itemsOf(editor)).toEqual([
        [...left, ...pasted("tail")],
        ["beta"],
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in a column",
    ({ range, pasted }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "copy");
      _select(editor, [
        ["delta", 5],
        ["delta", 5],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_columnsOf(editor)[1]).toEqual(pasted("delta"));
    },
  );

  it.each([
    {
      name: "a word",
      range: [
        ["gamma", 1],
        ["gamma", 3],
      ] as Range,
      pasted: ["deltaam"],
    },
    {
      name: "two lines",
      range: [
        ["gamma", 2],
        ["kappa", 2],
      ] as Range,
      pasted: ["deltamma", "ka"],
    },
    {
      name: "a line with a list",
      range: [
        ["kappa", 2],
        ["tres", 2],
      ] as Range,
      pasted: ["deltappa", _bullets("tr")],
    },
  ])(
    "pastes $name from a column into a column and an item",
    ({ range, pasted }) => {
      const editor = _createEditor();
      _select(editor, range);
      const html = _take(editor, "copy");
      _select(editor, [
        ["delta", 5],
        ["delta", 5],
      ]);
      editor.view.pasteHTML(html);
      _select(editor, [
        ["beta", 4],
        ["beta", 4],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(_columnsOf(editor)[1]).toEqual(pasted);
      expect(_itemsOf(editor)[1]).toEqual(
        pasted.map((block) => {
          return typeof block === "string"
            ? block.replace("delta", "beta")
            : block;
        }),
      );
    },
  );

  it.each(["row", "canvasArea", "container"])(
    "pastes a whole %s below the area",
    (name) => {
      const editor = _createEditor();
      const index = PAGE_BLOCKS.indexOf(name);
      const position = editor.state.doc.children
        .slice(0, index)
        .reduce((total, node) => {
          return total + node.nodeSize;
        }, 0);
      _selectBlock(editor, position);
      const html = _take(editor, "copy");
      _select(editor, [
        ["beta", 2],
        ["beta", 2],
      ]);
      editor.view.pasteHTML(html);

      expect(_blockNames(editor)).toEqual([
        "canvasArea",
        name,
        ...PAGE_BLOCKS.slice(1),
      ]);
      expect(_itemsOf(editor)[1]).toEqual(["beta"]);
    },
  );

  it("pastes lines from an item below a selected area", () => {
    const editor = _createEditor();
    _select(editor, [
      ["alpha", 2],
      ["omega", 2],
    ]);
    const html = _take(editor, "copy");
    _selectBlock(editor, 0);
    editor.view.pasteHTML(html);

    expect(_blockNames(editor)).toEqual([
      "canvasArea",
      "paragraph",
      "paragraph",
      ...PAGE_BLOCKS.slice(1),
    ]);
    expect(_itemsOf(editor)).toEqual([WRITTEN_ITEM, ["beta"], [""]]);
    expect(
      editor.state.doc.children.slice(1, 3).map((node) => {
        return node.textContent;
      }),
    ).toEqual(["pha", "om"]);
  });

  it("pastes a whole item as another item of the area", () => {
    const editor = _createEditor();
    // The first item starts right inside the area.
    _selectBlock(editor, 1);
    const html = _take(editor, "copy");
    _select(editor, [
      ["beta", 2],
      ["beta", 2],
    ]);
    editor.view.pasteHTML(html);

    expect(_blockNames(editor)).toEqual(PAGE_BLOCKS);
    expect(_itemsOf(editor)).toEqual([
      WRITTEN_ITEM,
      ["beta"],
      [""],
      WRITTEN_ITEM,
    ]);
  });
});
