// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { PageStartPaste } from "@/views/DataPageView/editor/BlockGuards/PageStartPaste";
import { CanvasPaste } from "@/views/DataPageView/editor/CanvasPaste/CanvasPaste";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { JSONContent } from "@tiptap/core";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

/** Opens a page and copies the block with an id. */
function _openAndCopy(options: {
  parts: readonly LayoutPart[];
  copiedId: string;
}) {
  const { parts, copiedId } = options;
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards, CanvasPaste],
    content: LayoutPages.make(parts).toJSON(),
  });
  editors.push(editor);
  const { view } = editor;
  const find = (id: string) => {
    return LayoutPages.find(editor.state.doc, id);
  };
  const select = (id: string) => {
    const { tr, doc } = editor.state;
    view.dispatch(tr.setSelection(NodeSelection.create(doc, find(id))));
  };
  select(copiedId);
  const copied = editor.state.selection.content();
  const { dom } = view.serializeForClipboard(copied);
  return {
    select,
    describe: () => {
      return LayoutPages.describe(editor.state.doc);
    },
    /**
     * Lets go of the copied block over the line with an id, or at another
     * offset from where the block with that id starts.
     */
    drop: (options: { id: string; from: DropSource; offset?: number }) => {
      const { id, from, offset = 1 } = options;
      const dataTransfer = new DataTransfer();
      if (from === "another window") {
        dataTransfer.setData("text/html", dom.innerHTML);
      } else {
        view.dragging = { slice: copied, move: from === "a move" };
      }
      vi.spyOn(view, "posAtCoords").mockReturnValue({
        pos: find(id) + offset,
        inside: -1,
      });
      const event = new DragEvent("drop", { cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
      Object.defineProperty(event, "altKey", { value: from === "a copy" });
      view.dom.dispatchEvent(event);
      return LayoutPages.describe(editor.state.doc);
    },
    /** Pastes as someone does on the line above the first block. */
    pasteAtPageStart: () => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/html", dom.innerHTML);
      PageStartPaste.pasteAtPageStart(
        view,
        new ClipboardEvent("paste", { clipboardData }),
      );
      return LayoutPages.describe(editor.state.doc);
    },
    putCaretIn: (id: string) => {
      const { tr, doc } = editor.state;
      view.dispatch(tr.setSelection(TextSelection.create(doc, find(id) + 1)));
    },
    paste: () => {
      view.pasteHTML(dom.innerHTML, new Event("paste") as ClipboardEvent);
      return LayoutPages.describe(editor.state.doc);
    },
    getPlaces: () => {
      return editor.state.doc.firstChild!.children.map((item) => {
        const { x, y } = CanvasItems.getBox(item);
        return [x, y];
      });
    },
  };
}

/** Where a dragged block comes from, and what dropping it should do. */
type DropSource = "a move" | "a copy" | "another window";

describe("CanvasPaste", () => {
  it("lays a copied item in the same area, where it can be seen", () => {
    const page = _openAndCopy({
      parts: [{ canvas: [["#a"], ["b"]] }, "c"],
      copiedId: "item-page-0-0",
    });

    page.paste();

    expect(page.paste()).toEqual([
      { canvas: [["#a"], ["b"], ["#a"], ["#a"]] },
      "c",
    ]);
    expect(page.getPlaces()).toEqual([
      [0, 0],
      [0, 100],
      [24, 24],
      [48, 48],
    ]);
  });

  it("lays an item in the area that the caret is in", () => {
    const page = _openAndCopy({
      parts: [{ canvas: [["a"], ["b"]] }],
      copiedId: "item-page-0-0",
    });
    page.putCaretIn("b");

    expect(page.paste()).toEqual([{ canvas: [["a"], ["b"], ["a"]] }]);
  });

  it("puts what an item holds on the page, outside an area", () => {
    const page = _openAndCopy({
      parts: [{ canvas: [["a", "b"], ["#c"]] }, "d"],
      copiedId: "item-page-0-0",
    });
    page.select("d");

    expect(page.paste().slice(0, 4)).toEqual([
      { canvas: [["a", "b"], ["#c"]] },
      "d",
      "a",
      "b",
    ]);
  });

  it.each(["a move", "a copy", "another window"] as const)(
    "leaves the page as it is when an item is dropped on a line: %s",
    (from) => {
      const parts: LayoutPart[] = [{ canvas: [["a"], ["#b"]] }, "c"];
      const page = _openAndCopy({ parts, copiedId: "item-page-0-0" });

      expect(page.drop({ id: "c", from })).toEqual(parts);
    },
  );

  it("lays a copied item in its area when that is inside a box", () => {
    const page = _openAndCopy({
      parts: [{ box: [{ canvas: [["a"], ["b"]] }] }, "c"],
      copiedId: "item-page-0-0-0",
    });

    expect(page.paste()).toEqual([
      { box: [{ canvas: [["a"], ["b"], ["a"]] }] },
      "c",
    ]);
  });

  it("puts an item's blocks above the page's first area", () => {
    const page = _openAndCopy({
      parts: [{ canvas: [["a", "b"], ["#c"]] }, "d"],
      copiedId: "item-page-0-0",
    });

    expect(page.pasteAtPageStart()).toEqual([
      "a",
      "b",
      { canvas: [["a", "b"], ["#c"]] },
      "d",
    ]);
  });
});

/** Opens a page and selects from the line with one id to another's. */
function _openAndSelectText(options: {
  parts: readonly LayoutPart[];
  from: string;
  to: string;
}): Editor {
  const { parts, from, to } = options;
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards, CanvasPaste],
    content: LayoutPages.make(parts).toJSON(),
  });
  editors.push(editor);
  const { doc, tr } = editor.state;
  const anchor = LayoutPages.find(doc, from) + 1;
  const head = LayoutPages.find(doc, to) + 2;
  editor.view.dispatch(
    tr.setSelection(TextSelection.create(doc, anchor, head)),
  );
  return editor;
}

/**
 * Starts to drag the text from the line with one id to the line with another.
 * Returns whether the drag was refused.
 */
function _dragText(options: {
  parts: readonly LayoutPart[];
  from: string;
  to: string;
}): boolean {
  const editor = _openAndSelectText(options);
  const line = editor.view.nodeDOM(
    LayoutPages.find(editor.state.doc, options.from),
  ) as HTMLElement;
  const event = new DragEvent("dragstart", {
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, "dataTransfer", { value: new DataTransfer() });
  line.dispatchEvent(event);
  return event.defaultPrevented;
}

/** Drags selected text and lets go of it at a position of the page. */
function _dropText(options: {
  parts: readonly LayoutPart[];
  from: string;
  to: string;
  getTarget: (doc: Editor["state"]["doc"]) => number;
}): LayoutPart[] {
  const editor = _openAndSelectText(options);
  const { view } = editor;
  view.dragging = { slice: view.state.selection.content(), move: true };
  vi.spyOn(view, "posAtCoords").mockReturnValue({
    pos: options.getTarget(view.state.doc),
    inside: -1,
  });
  const event = new DragEvent("drop", { cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: new DataTransfer() });
  view.dom.dispatchEvent(event);
  return LayoutPages.describe(editor.state.doc);
}

describe("dragging selected text", () => {
  const parts: LayoutPart[] = [
    "above",
    { canvas: [["one", "two"], ["three"]] },
    "below",
  ];

  it.each([
    { between: "two items", from: "two", to: "three" },
    { between: "the page and an item", from: "above", to: "one" },
    { between: "an item and the page", from: "three", to: "below" },
  ])("does not start when it runs across $between", ({ from, to }) => {
    expect(_dragText({ parts, from, to })).toBe(true);
  });

  it.each([
    { where: "stays in one item", from: "one", to: "two" },
    { where: "holds a whole area", from: "above", to: "below" },
  ])("starts when it $where", ({ from, to }) => {
    expect(_dragText({ parts, from, to })).toBe(false);
  });

  const wide: Array<{ block: string; part: LayoutPart }> = [
    { block: "a canvas area", part: { canvas: [["one"]] } },
    { block: "a row", part: { row: [["one"], ["two"]] } },
  ];

  it.each(wide)(
    "leaves the page as it is when $block is dropped into an item",
    ({ part }) => {
      const page: LayoutPart[] = [
        "above",
        part,
        "below",
        { canvas: [["other"], ["last"]] },
      ];

      const dropped = _dropText({
        parts: page,
        from: "above",
        to: "below",
        getTarget: (doc) => {
          return LayoutPages.find(doc, "other") + 3;
        },
      });

      expect(dropped).toEqual(page);
    },
  );

  it.each(wide)(
    "leaves the page as it is when $block is dropped between items",
    ({ part }) => {
      const page: LayoutPart[] = [
        "above",
        part,
        "below",
        { canvas: [["other"], ["last"]] },
      ];

      const dropped = _dropText({
        parts: page,
        from: "above",
        to: "below",
        getTarget: (doc) => {
          return LayoutPages.find(doc, "item-page-3-1");
        },
      });

      expect(dropped).toEqual(page);
    },
  );

  it.each([
    {
      place: "one item",
      part: { canvas: [["one"], ["other"]] },
      expected: [{ canvas: [["ne"], ["oother"]] }],
    },
    {
      place: "a column",
      part: [{ row: [["one"], ["two"]] }, { canvas: [["other"]] }],
      expected: [{ row: [["ne"], ["two"]] }, { canvas: [["oother"]] }],
    },
  ])("moves text dragged out of $place into an item", ({ part, expected }) => {
    const dropped = _dropText({
      parts: [part].flat(),
      from: "one",
      to: "one",
      getTarget: (doc) => {
        return LayoutPages.find(doc, "other") + 1;
      },
    });

    expect(dropped).toEqual(expected);
  });
});

describe("dropping dragged text on a canvas area", () => {
  const page: LayoutPart[] = [
    "above",
    "more",
    { box: ["note", "noted"] },
    "below",
    { canvas: [["other"], ["last"]] },
  ];

  /** Places in the area that are not inside any item. */
  const outsideItems = [
    {
      place: "between two items",
      getTarget: (doc: Editor["state"]["doc"]) => {
        return LayoutPages.find(doc, "item-page-4-1");
      },
    },
    {
      place: "at the area's start",
      getTarget: (doc: Editor["state"]["doc"]) => {
        return LayoutPages.find(doc, "canvas-page-4") + 1;
      },
    },
  ];
  const insideItem = {
    place: "into an item",
    getTarget: (doc: Editor["state"]["doc"]) => {
      return LayoutPages.find(doc, "other") + 3;
    },
  };

  const lines = [
    { dragged: "part of one line", from: "above", to: "above" },
    { dragged: "two lines", from: "above", to: "more" },
    { dragged: "two lines of one callout", from: "note", to: "noted" },
  ];

  it.each(
    lines.flatMap((text) => {
      return outsideItems.map((target) => {
        return { ...text, ...target };
      });
    }),
  )(
    "leaves the page as it is when $dragged is dropped $place",
    ({ from, to, getTarget }) => {
      expect(_dropText({ parts: page, from, to, getTarget })).toEqual(page);
    },
  );

  it.each(
    [
      { dragged: "a callout between lines", from: "more", to: "below" },
      { dragged: "text that ends in a callout", from: "more", to: "note" },
    ].flatMap((text) => {
      return [insideItem, ...outsideItems].map((target) => {
        return { ...text, ...target };
      });
    }),
  )(
    "leaves the page as it is when $dragged is dropped $place",
    ({ from, to, getTarget }) => {
      expect(_dropText({ parts: page, from, to, getTarget })).toEqual(page);
    },
  );

  it("moves two lines of one callout into an item", () => {
    const dropped = _dropText({
      parts: page,
      from: "note",
      to: "noted",
      getTarget: insideItem.getTarget,
    });

    // The selection ends one letter into the second line.
    expect(dropped).toEqual([
      "above",
      "more",
      { box: ["oted"] },
      "below",
      { canvas: [["otnote", "nher"], ["last"]] },
    ]);
  });

  it("leaves the page as it is when a line from another window is dropped between items", () => {
    const parts: LayoutPart[] = [{ canvas: [["a"], ["b"]] }, "c"];
    const opened = _openAndCopy({ parts, copiedId: "c" });

    const dropped = opened.drop({
      id: "item-page-0-1",
      offset: 0,
      from: "another window",
    });

    expect(dropped).toEqual(parts);
  });
});

function _line(text: string): JSONContent {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

const LINE_AND_LIST: JSONContent[] = [
  _line("first"),
  {
    type: "bulletList",
    content: ["one", "two"].map((text) => {
      return { type: "listItem", content: [_line(text)] };
    }),
  },
];

const QUOTE_AND_CALLOUT: JSONContent[] = [
  { type: "quote", content: [{ type: "text", text: "first" }] },
  { type: "cellContainer", content: [_line("one"), _line("two")] },
];

/** Opens a page whose area has an item with some blocks, and another. */
function _openItems(blocks: JSONContent[]): Editor {
  const items = [blocks, [_line("other")]].map((content, index) => {
    return {
      type: "canvasItem",
      attrs: { x: 0, y: index * 200, width: 400, height: 160 },
      content,
    };
  });
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards, CanvasPaste],
    content: {
      type: "doc",
      content: [{ type: "canvasArea", content: items }],
    },
  });
  editors.push(editor);
  return editor;
}

/** Where a line of text starts. */
function _findText(editor: Editor, text: string): number {
  let found = -1;
  editor.state.doc.descendants((node, position) => {
    if (node.isText && node.text === text) {
      found = position;
    }
  });
  return found;
}

describe("dragging all the text of an item", () => {
  it.each([
    { blocks: LINE_AND_LIST, unwanted: "an item is added" },
    { blocks: QUOTE_AND_CALLOUT, unwanted: "part of it lands below the area" },
  ])("leaves the page as it is when $unwanted otherwise", ({ blocks }) => {
    const editor = _openItems(blocks);
    const { view } = editor;
    const before = editor.getJSON();
    const end = _findText(editor, "two") + "two".length;
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.create(view.state.doc, _findText(editor, "first"), end),
      ),
    );
    view.dragging = { slice: view.state.selection.content(), move: true };
    // Below the last line, still inside the list or callout that holds it.
    vi.spyOn(view, "posAtCoords").mockReturnValue({
      pos: end + 1,
      inside: -1,
    });
    const event = new DragEvent("drop", { cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: new DataTransfer() });

    view.dom.dispatchEvent(event);

    expect(editor.getJSON()).toEqual(before);
  });
});
