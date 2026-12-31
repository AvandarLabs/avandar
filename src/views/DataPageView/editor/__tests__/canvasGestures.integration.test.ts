// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { createCanvasKeys } from "@/views/DataPageView/editor/createCanvasKeys/createCanvasKeys";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { ColumnGap } from "@/views/DataPageView/editor/interactions/ColumnGap";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { startCanvasItemDrag } from "@/views/DataPageView/editor/interactions/startCanvasItemDrag";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";

const fixtures: Array<() => void> = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  fixtures.splice(0).forEach((close) => {
    close();
  });
  vi.restoreAllMocks();
});

function _pointer(options: {
  type: string;
  x?: number;
  y?: number;
}): PointerEvent {
  return new PointerEvent(options.type, {
    pointerId: 1,
    button: 0,
    clientX: options.x ?? 400,
    clientY: options.y ?? 300,
    bubbles: true,
    cancelable: true,
  });
}

function _open(parts: readonly LayoutPart[]) {
  const element = document.body.appendChild(document.createElement("div"));
  const interactions = createPageInteractions();
  const widgetHosts = createWidgetHostRegistry();
  const onEnterGadget = () => {
    return false;
  };
  const editor = new Editor({
    element,
    content: LayoutPages.make(parts).toJSON(),
    extensions: [
      ...createDataPageExtensions({
        interactions,
        widgetHosts,
        onEnterGadget,
        onEnterTitle: () => {},
      }),
      createCanvasKeys({ interactions, onEnterGadget }),
    ],
  });
  fixtures.push(() => {
    editor.destroy();
    widgetHosts.clearParked();
    element.remove();
  });
  const find = (id: string) => {
    return LayoutPages.find(editor.state.doc, id);
  };
  return {
    editor,
    interactions,
    find,
    dom: (id: string) => {
      return editor.view.nodeDOM(find(id)) as HTMLElement;
    },
    describe: () => {
      return LayoutPages.describe(editor.state.doc);
    },
  };
}

function _setRect(element: Element, rect: DOMRect): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
}

/** Two rows, one under the other, that start and end at the same edges. */
function _openTwoRows() {
  const page = _open([
    { row: [["a"], ["b"]] },
    { row: [["c"], ["d"]], widths: [700, 500] },
  ]);
  const { editor } = page;
  const rows: HTMLElement[] = [];
  editor.state.doc.forEach((node, position) => {
    if (node.type.name === "row") {
      const row = editor.view.nodeDOM(position) as HTMLElement;
      _setRect(row, new DOMRect(100, 100 + rows.length * 120, 600, 100));
      rows.push(row);
    }
  });
  rows[0]!.querySelectorAll("[data-page-column]").forEach((column, index) => {
    _setRect(column, new DOMRect(100 + index * 300, 100, 300, 100));
  });
  const $row = editor.state.doc.resolve(1);
  const columnPosition = 1 + $row.parent.child(0).nodeSize;
  const widths = () => {
    return editor.state.doc.child(0).children.map((column) => {
      return column.attrs.width;
    });
  };
  return { ...page, columnPosition, widths };
}

describe("the gap between columns with a row near it", () => {
  it("goes by arrow key to the gap of the row below", () => {
    const { editor, columnPosition, widths } = _openTwoRows();

    ColumnGap.moveByKey({
      view: editor.view,
      columnPosition,
      event: new KeyboardEvent("keydown", { key: "ArrowRight" }),
    });

    expect(widths()).toEqual([700, 500]);
  });

  it("stops a drag in line with the row below", () => {
    const { editor, interactions, columnPosition, widths } = _openTwoRows();
    const gap = document.body.appendChild(document.createElement("div"));
    _setRect(gap, new DOMRect(394, 100, 12, 100));

    ColumnGap.startDrag({
      view: editor.view,
      interactions,
      columnPosition,
      gap,
      event: _pointer({ type: "pointerdown" }),
    });
    window.dispatchEvent(_pointer({ type: "pointermove", x: 452 }));
    window.dispatchEvent(_pointer({ type: "pointerup", x: 452 }));
    gap.remove();

    expect(widths()).toEqual([700, 500]);
  });
});

/** Puts each block of the page where `rects` says, from top to bottom. */
function _placeBlocks(editor: Editor, rects: readonly DOMRect[]): void {
  editor.state.doc.forEach((_node, position, index) => {
    const dom = editor.view.nodeDOM(position) as HTMLElement;
    _setRect(dom, rects[index] ?? new DOMRect(100, 700, 600, 20));
  });
  _setRect(editor.view.dom, new DOMRect(100, 80, 600, 600));
}

/** A narrow page, where the items of its area follow each other. */
function _openStacked(items: LayoutPart[][]) {
  const page = _open(["a", { canvas: items }, "z"]);
  const { editor, find } = page;
  const areaPosition = find("canvas-page-1");
  const stack = editor.view.domAtPos(areaPosition + 1).node as HTMLElement;
  stack.style.display = "flex";
  // The stack is taller than the area is stored.
  const height = items.length === 0 ? 120 : 800;
  _placeBlocks(editor, [
    new DOMRect(100, 100, 600, 20),
    new DOMRect(100, 140, 600, height),
    new DOMRect(100, 160 + height, 600, 20),
  ]);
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
    event: _pointer({ type: "pointerdown", x: 110, y: 90 }),
    onClick: () => {},
    onPreview: () => {},
  });
  window.dispatchEvent(_pointer({ type: "pointermove", x, y }));
  window.dispatchEvent(_pointer({ type: "pointerup", x, y }));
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

/**
 * An area 600 pixels wide. Its items have places of their own, or follow each
 * other as on a narrow page.
 */
function _openArea(
  box: { x: number; y: number },
  {
    isStacked = false,
    hasNeighbor = false,
  }: { isStacked?: boolean; hasNeighbor?: boolean } = {},
) {
  const sized = { ...box, width: 400, height: 80 };
  // A neighbor lies right on top, so there is an order to change.
  const page = _open([
    {
      canvas: hasNeighbor ? [["#a"], ["b"]] : [["#a"]],
      boxes: [sized, sized],
    },
    "end",
  ]);
  const area = page.dom("canvas-page-0");
  Object.defineProperty(area, "clientWidth", { value: 600 });
  // What the page's CSS does. It outlasts the item being drawn again.
  const styles = document.head.appendChild(document.createElement("style"));
  styles.textContent = isStacked
    ? "[data-page-canvas] { display: flex; }"
    : "[data-page-canvas-item] { position: absolute; }";
  fixtures.push(() => {
    styles.remove();
  });
  return { ...page, position: page.find("item-page-0-0") };
}

function _select(editor: Editor, position: number): void {
  const { tr, doc } = editor.state;
  editor.view.dispatch(tr.setSelection(NodeSelection.create(doc, position)));
}

function _press(editor: Editor, key: string): void {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, cancelable: true }),
  );
}

describe("moving something on an area", () => {
  it("keeps no undo step for an arrow key at the edge", () => {
    const { editor, position } = _openArea({ x: 0, y: 0 });
    const initialDoc = editor.state.doc;
    _select(editor, position);

    _press(editor, "ArrowUp");
    _press(editor, "ArrowLeft");

    expect(editor.state.doc).toBe(initialDoc);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("takes several arrow key presses back with one undo", () => {
    const { editor, position } = _openArea({ x: 0, y: 0 });
    const initialDoc = editor.state.doc;
    _select(editor, position);

    _press(editor, "ArrowDown");
    _press(editor, "ArrowDown");

    expect(editor.state.doc.nodeAt(position)!.attrs.y).toBe(16);
    expect(undoDepth(editor.state)).toBe(1);
    editor.commands.undo();
    expect(editor.state.doc.eq(initialDoc)).toBe(true);
  });

  it("keeps no undo step for a drag that ends where it began", () => {
    const { editor, position } = _openArea({ x: 200, y: 40 });
    const initialDoc = editor.state.doc;

    startCanvasItemDrag({
      view: editor.view,
      position,
      event: _pointer({ type: "pointerdown" }),
      mode: "move",
    });
    window.dispatchEvent(_pointer({ type: "pointermove", x: 440 }));
    window.dispatchEvent(_pointer({ type: "pointermove", x: 400 }));
    window.dispatchEvent(_pointer({ type: "pointerup" }));

    expect(editor.state.doc).toBe(initialDoc);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("does nothing for a press while the page cannot be edited", () => {
    const { editor, position } = _openArea({ x: 200, y: 40 });
    const initialSelection = editor.state.selection;
    const onClick = vi.fn();
    editor.setEditable(false);

    startCanvasItemDrag({
      view: editor.view,
      position,
      event: _pointer({ type: "pointerdown" }),
      mode: "move",
      onClick,
    });
    window.dispatchEvent(_pointer({ type: "pointerup" }));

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
      const { editor, position } = _openArea({ x: 200, y: 40 }, { isStacked });
      const onClick = vi.fn();
      startCanvasItemDrag({
        view: editor.view,
        position,
        event: _pointer({ type: "pointerdown" }),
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
        window.dispatchEvent(_pointer({ type: "pointermove", x: 460 }));
      }
      window.dispatchEvent(
        _pointer({
          type:
            ending === "the press is cancelled"
              ? "pointercancel"
              : "pointerup",
        }),
      );

      expect(onClick).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "opens the menu on release without movement, stacked: %s",
    (isStacked) => {
      const { editor, position } = _openArea({ x: 200, y: 40 }, { isStacked });
      const onClick = vi.fn();
      startCanvasItemDrag({
        view: editor.view,
        position,
        event: _pointer({ type: "pointerdown" }),
        mode: "move",
        onClick,
      });
      expect(onClick).not.toHaveBeenCalled();

      window.dispatchEvent(_pointer({ type: "pointerup" }));

      expect(onClick).toHaveBeenCalledOnce();
    },
  );
});

/** Chooses an entry of the block menu for the selected block. */
function _choose(
  options: Pick<ReturnType<typeof _open>, "editor" | "interactions"> & {
    id: string;
  },
): boolean {
  const { editor, interactions, id } = options;
  const action = BlockActions.all.find((candidate) => {
    return candidate.id === id;
  })!;
  return BlockActionRunner.run({ view: editor.view, interactions, action });
}

describe("what is said about a copy", () => {
  it.each([
    { isStacked: false, said: /^On the canvas area/ },
    { isStacked: true, said: /^Block 2 of 2$/ },
  ])(
    "says where a copy of an item is, stacked: $isStacked",
    ({ isStacked, said }) => {
      const page = _openArea({ x: 200, y: 40 }, { isStacked });
      _select(page.editor, page.position);

      _choose({ ...page, id: "duplicate" });

      expect(page.interactions.getSnapshot().announcement.text).toMatch(said);
    },
  );

  it("says that a copy of another block is below", () => {
    const page = _openArea({ x: 200, y: 40 });
    _select(page.editor, page.find("end"));

    _choose({ ...page, id: "duplicate" });

    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Copy added below",
    );
  });
});

/** The entries that change a place, size or order that only places show. */
const PLACE_ENTRIES = [
  "widerColumn",
  "narrowerColumn",
  "taller",
  "shorter",
  "bringForward",
  "sendBack",
];

function _getOfferedIds(editor: Editor): string[] {
  const context = BlockActionRunner.getViewContext(editor.view)!;
  return BlockActions.all.flatMap((action) => {
    return action.getState(context) ? [action.id] : [];
  });
}

describe("the block menu while items are stacked", () => {
  it("leaves out what would change an item where nobody sees it", () => {
    const page = _openArea({ x: 200, y: 40 }, { isStacked: true });
    _select(page.editor, page.position);

    const offered = _getOfferedIds(page.editor);

    expect(offered).toEqual(["takeOffCanvas", "duplicate", "delete"]);
  });

  it("offers all of them where items have places", () => {
    const page = _openArea({ x: 200, y: 40 });
    _select(page.editor, page.position);

    expect(_getOfferedIds(page.editor)).toEqual(
      expect.arrayContaining(PLACE_ENTRIES),
    );
  });

  it.each([false, true])(
    "offers a height for the area only where it shows, stacked: %s",
    (isStacked) => {
      const page = _openArea({ x: 200, y: 40 }, { isStacked });
      _select(page.editor, page.find("canvas-page-0"));

      expect(_getOfferedIds(page.editor).includes("taller")).toBe(!isStacked);
    },
  );

  it.each(PLACE_ENTRIES)("changes nothing when asked for %s", (id) => {
    const page = _openArea(
      { x: 200, y: 40 },
      { isStacked: true, hasNeighbor: true },
    );
    _select(
      page.editor,
      id === "sendBack" ? page.find("item-page-0-1") : page.position,
    );
    const initialDoc = page.editor.state.doc;

    const didRun = _choose({ ...page, id });

    expect(didRun).toBe(false);
    expect(page.editor.state.doc).toBe(initialDoc);
  });
});
