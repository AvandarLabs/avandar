import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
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

/** Creates a pointer event with canvas coordinates. */
export function pointer(options: {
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

type GesturePage = {
  editor: Editor;
  interactions: ReturnType<typeof createPageInteractions>;
  find: (id: string) => number;
  dom: (id: string) => HTMLElement;
  describe: () => ReturnType<typeof LayoutPages.describe>;
};

/** Opens an editor with the given page layout. */
export function open(parts: readonly LayoutPart[]): GesturePage {
  const element = document.body.appendChild(document.createElement("div"));
  const interactions = createPageInteractions();
  const widgetHosts = createWidgetHostRegistry();
  const editor = new Editor({
    element,
    content: LayoutPages.make(parts).toJSON(),
    extensions: createDataPageExtensions({
      interactions,
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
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
    dom: (id: string): HTMLElement => {
      return editor.view.nodeDOM(find(id)) as HTMLElement;
    },
    describe: (): ReturnType<typeof LayoutPages.describe> => {
      return LayoutPages.describe(editor.state.doc);
    },
  };
}

/** Sets the measured bounds of an element. */
export function setRect({
  element,
  rect,
}: {
  element: Element;
  rect: DOMRect;
}): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
}

/** Two rows, one under the other, that start and end at the same edges. */
export function openTwoRows(): GesturePage & {
  columnPosition: number;
  widths: () => number[];
} {
  const page = open([
    { row: [["a"], ["b"]] },
    { row: [["c"], ["d"]], widths: [700, 500] },
  ]);
  const { editor } = page;
  const rows: HTMLElement[] = [];
  editor.state.doc.forEach((node, position) => {
    if (node.type.name === "row") {
      const row = editor.view.nodeDOM(position) as HTMLElement;
      setRect({
        element: row,
        rect: new DOMRect(100, 100 + rows.length * 120, 600, 100),
      });
      rows.push(row);
    }
  });
  rows[0]!.querySelectorAll("[data-page-column]").forEach((column, index) => {
    setRect({
      element: column,
      rect: new DOMRect(100 + index * 300, 100, 300, 100),
    });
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

/**
 * An area 600 pixels wide. Its items have places of their own, or follow each
 * other as on a narrow page.
 */
export function openArea({
  box,
  layout: { isStacked = false, hasNeighbor = false } = {},
}: {
  box: { x: number; y: number };
  layout?: { isStacked?: boolean; hasNeighbor?: boolean };
}): GesturePage & { position: number } {
  const sized = { ...box, width: 400, height: 80 };
  // A neighbor lies right on top, so there is an order to change.
  const page = open([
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
    ? "[data-page-canvas] > :first-child { display: flex; }"
    : "[data-page-canvas-item] { position: absolute; }";
  fixtures.push(() => {
    styles.remove();
  });
  return { ...page, position: page.find("item-page-0-0") };
}

/** Selects the node at a document position. */
export function selectNode({
  editor,
  position,
}: {
  editor: Editor;
  position: number;
}): void {
  const { tr, doc } = editor.state;
  editor.view.dispatch(tr.setSelection(NodeSelection.create(doc, position)));
}
