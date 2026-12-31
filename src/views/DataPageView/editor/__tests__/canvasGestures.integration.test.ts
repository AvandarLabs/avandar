// @vitest-environment happy-dom
import { undoDepth } from "@tiptap/pm/history";
import { describe, expect, it, vi } from "vitest";
import { ColumnGap } from "@/views/DataPageView/editor/interactions/ColumnGap";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { startCanvasItemDrag } from "@/views/DataPageView/editor/interactions/startCanvasItemDrag";
import {
  open,
  openArea,
  openTwoRows,
  pointer,
  selectNode,
  setRect,
} from "./canvasGestureFixtures";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Editor } from "@tiptap/core";

describe("the gap between columns with a row near it", () => {
  it("goes by arrow key to the gap of the row below", () => {
    const { editor, columnPosition, widths } = openTwoRows();

    ColumnGap.moveByKey({
      view: editor.view,
      columnPosition,
      event: new KeyboardEvent("keydown", { key: "ArrowRight" }),
    });

    expect(widths()).toEqual([700, 500]);
  });

  it("stops a drag in line with the row below", () => {
    const { editor, interactions, columnPosition, widths } = openTwoRows();
    const gap = document.body.appendChild(document.createElement("div"));
    setRect({ element: gap, rect: new DOMRect(394, 100, 12, 100) });

    ColumnGap.startDrag({
      view: editor.view,
      interactions,
      columnPosition,
      gap,
      event: pointer({ type: "pointerdown" }),
    });
    window.dispatchEvent(pointer({ type: "pointermove", x: 452 }));
    window.dispatchEvent(pointer({ type: "pointerup", x: 452 }));
    gap.remove();

    expect(widths()).toEqual([700, 500]);
  });
});

/** Puts each block of the page where `rects` says, from top to bottom. */
function _placeBlocks({
  editor,
  rects,
}: {
  editor: Editor;
  rects: readonly DOMRect[];
}): void {
  editor.state.doc.forEach((_node, position, index) => {
    const dom = editor.view.nodeDOM(position) as HTMLElement;
    setRect({
      element: dom,
      rect: rects[index] ?? new DOMRect(100, 700, 600, 20),
    });
  });
  setRect({ element: editor.view.dom, rect: new DOMRect(100, 80, 600, 600) });
}

/** A narrow page, where the items of its area follow each other. */
function _openStacked(items: LayoutPart[][]) {
  const page = open(["a", { canvas: items }, "z"]);
  const { editor, find } = page;
  const areaPosition = find("canvas-page-1");
  const stack = editor.view.domAtPos(areaPosition + 1).node as HTMLElement;
  stack.style.display = "flex";
  // The stack is taller than the area is stored.
  const height = items.length === 0 ? 120 : 800;
  _placeBlocks({
    editor,
    rects: [
      new DOMRect(100, 100, 600, 20),
      new DOMRect(100, 140, 600, height),
      new DOMRect(100, 160 + height, 600, 20),
    ],
  });
  return { ...page, top: 140, height };
}

function _drag(options: {
  editor: Editor;
  position: number;
  x: number;
  y: number;
}): void {
  const { editor, position, x, y } = options;
  startBlockDrag({
    view: editor.view,
    position,
    event: pointer({ type: "pointerdown", x: 110, y: 90 }),
    onClick: () => {},
    onPreview: () => {},
  });
  window.dispatchEvent(pointer({ type: "pointermove", x, y }));
  window.dispatchEvent(pointer({ type: "pointerup", x, y }));
}

describe("dropping onto an area whose items are stacked", () => {
  it.each([{ items: [["b"], ["c"]] }, { items: [] }])(
    "puts the block above the area, with items $items",
    ({ items }) => {
      const page = _openStacked(items);

      _drag({
        editor: page.editor,
        position: page.find("z"),
        x: 400,
        y: page.top + page.height * 0.25,
      });

      expect(page.describe()).toEqual(["a", "z", { canvas: items }]);
    },
  );

  it("puts the block below the area from its lower half", () => {
    const page = _openStacked([["b"], ["c"]]);

    _drag({
      editor: page.editor,
      position: page.find("a"),
      x: 400,
      y: page.top + page.height * 0.75,
    });

    expect(page.describe()).toEqual([{ canvas: [["b"], ["c"]] }, "a", "z"]);
  });
});

function _press({ editor, key }: { editor: Editor; key: string }): void {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, cancelable: true }),
  );
}

describe("moving something on an area", () => {
  it("keeps no undo step for an arrow key at the edge", () => {
    const { editor, position } = openArea({ box: { x: 0, y: 0 } });
    const initialDoc = editor.state.doc;
    selectNode({ editor, position });

    _press({ editor, key: "ArrowUp" });
    _press({ editor, key: "ArrowLeft" });

    expect(editor.state.doc).toBe(initialDoc);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("takes several arrow key presses back with one undo", () => {
    const { editor, position } = openArea({ box: { x: 0, y: 0 } });
    const initialDoc = editor.state.doc;
    selectNode({ editor, position });

    _press({ editor, key: "ArrowDown" });
    _press({ editor, key: "ArrowDown" });

    expect(editor.state.doc.nodeAt(position)!.attrs.y).toBe(16);
    expect(undoDepth(editor.state)).toBe(1);
    editor.commands.undo();
    expect(editor.state.doc.eq(initialDoc)).toBe(true);
  });

  it("keeps no undo step for a drag that ends where it began", () => {
    const { editor, position } = openArea({ box: { x: 200, y: 40 } });
    const initialDoc = editor.state.doc;

    startCanvasItemDrag({
      view: editor.view,
      position,
      event: pointer({ type: "pointerdown" }),
      mode: "move",
    });
    window.dispatchEvent(pointer({ type: "pointermove", x: 440 }));
    window.dispatchEvent(pointer({ type: "pointermove", x: 400 }));
    window.dispatchEvent(pointer({ type: "pointerup" }));

    expect(editor.state.doc).toBe(initialDoc);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("does nothing for a press while the page cannot be edited", () => {
    const { editor, position } = openArea({ box: { x: 200, y: 40 } });
    const initialSelection = editor.state.selection;
    const onClick = vi.fn();
    editor.setEditable(false);

    startCanvasItemDrag({
      view: editor.view,
      position,
      event: pointer({ type: "pointerdown" }),
      mode: "move",
      onClick,
    });
    window.dispatchEvent(pointer({ type: "pointerup" }));

    expect(onClick).not.toHaveBeenCalled();
    expect(editor.state.selection).toBe(initialSelection);
  });

  it.each(
    [false, true].flatMap((isStacked) => {
      return [
        "editing is switched off",
        "the press is cancelled",
        "the page changes",
        "the pointer has moved",
      ].map((ending) => {
        return { ending, isStacked };
      });
    }),
  )(
    "opens no menu when $ending before release, stacked: $isStacked",
    ({ ending, isStacked }) => {
      const { editor, position } = openArea({
        box: { x: 200, y: 40 },
        layout: { isStacked },
      });
      const onClick = vi.fn();
      startCanvasItemDrag({
        view: editor.view,
        position,
        event: pointer({ type: "pointerdown" }),
        mode: "move",
        onClick,
      });

      if (ending === "editing is switched off") {
        editor.setEditable(false);
      }
      if (ending === "the page changes") {
        editor.commands.insertContentAt(editor.state.doc.content.size, "more");
      }
      if (ending === "the pointer has moved") {
        window.dispatchEvent(pointer({ type: "pointermove", x: 460 }));
      }
      window.dispatchEvent(
        pointer({
          type:
            ending === "the press is cancelled" ? "pointercancel" : "pointerup",
        }),
      );

      expect(onClick).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "opens the menu on release without movement, stacked: %s",
    (isStacked) => {
      const { editor, position } = openArea({
        box: { x: 200, y: 40 },
        layout: { isStacked },
      });
      const onClick = vi.fn();
      startCanvasItemDrag({
        view: editor.view,
        position,
        event: pointer({ type: "pointerdown" }),
        mode: "move",
        onClick,
      });
      expect(onClick).not.toHaveBeenCalled();

      window.dispatchEvent(pointer({ type: "pointerup" }));

      expect(onClick).toHaveBeenCalledOnce();
    },
  );
});

/** Chooses an entry of the block menu for the selected block. */
