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
import type { Slice } from "@tiptap/pm/model";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

type DropOptions = { id: string; from: DropSource; offset?: number };

function _makeDrop({
  editor,
  find,
  copied,
  dom,
}: {
  editor: Editor;
  find: (id: string) => number;
  copied: Slice;
  dom: HTMLElement;
}): (options: DropOptions) => ReturnType<typeof LayoutPages.describe> {
  const { view } = editor;
  return ({ id, from, offset = 1 }) => {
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
  };
}

function _pasteAtPageStart({ editor, html }: { editor: Editor; html: string }) {
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/html", html);
  PageStartPaste.pasteAtPageStart(
    editor.view,
    new ClipboardEvent("paste", { clipboardData }),
  );
  return LayoutPages.describe(editor.state.doc);
}

function _getPlaces(editor: Editor): number[][] {
  return editor.state.doc.firstChild!.children.map((item) => {
    const { x, y } = CanvasItems.getBox(item);
    return [x, y];
  });
}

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
    drop: _makeDrop({ editor, find, copied, dom }),
    /** Pastes as someone does on the line above the first block. */
    pasteAtPageStart: () => {
      return _pasteAtPageStart({ editor, html: dom.innerHTML });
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
      return _getPlaces(editor);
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
