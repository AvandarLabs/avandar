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
    /** Lets go of the copied block over the line with an id. */
    drop: ({ id, from }: { id: string; from: DropSource }) => {
      const dataTransfer = new DataTransfer();
      if (from === "another window") {
        dataTransfer.setData("text/html", dom.innerHTML);
      } else {
        view.dragging = { slice: copied, move: from === "a move" };
      }
      vi.spyOn(view, "posAtCoords").mockReturnValue({
        pos: find(id) + 1,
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
