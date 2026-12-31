import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import type { PageDirection } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";
import type {
  BoxRect,
  LineBox,
  StackBox,
} from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

const EMPTY_RECT: BoxRect = { left: 0, top: 0, width: 0, height: 0 };

function _getNodeElement(
  options: Readonly<{ view: EditorView; position: number }>,
): HTMLElement | undefined {
  const element = options.view.nodeDOM(options.position);
  return element instanceof HTMLElement ? element : undefined;
}

function _measure(element: Node | undefined): BoxRect {
  if (!(element instanceof HTMLElement)) {
    return EMPTY_RECT;
  }
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

function _measureNode(
  options: Readonly<{ view: EditorView; position: number }>,
): BoxRect {
  return _measure(_getNodeElement(options));
}

/** Whether the page lays an area's items out one after another. */
function _isStackedArea(
  options: Readonly<{ view: EditorView; position: number }>,
): boolean {
  // The element right around the items, which an empty area has too.
  const { node } = options.view.domAtPos(options.position + 1);
  return node instanceof Element && getComputedStyle(node).display === "flex";
}

function _measureLine(options: {
  view: EditorView;
  node: ProseMirrorNode;
  position: number;
}): LineBox {
  const { view, node, position } = options;
  const line = {
    position,
    nodeSize: node.nodeSize,
    rect: _measureNode({ view, position }),
  };
  if (BlockFit.isBox(node)) {
    const inside = view.domAtPos(position + 1).node;
    const stack = _measureStack({ view, parent: node, start: position + 1 });
    return {
      ...line,
      kind: "box",
      stacks: [{ ...stack, rect: _measure(inside) }],
    };
  }
  if (node.type.name === "canvasArea") {
    const stack = _measureStack({ view, parent: node, start: position + 1 });
    return {
      ...line,
      kind: "canvas",
      isStacked: _isStackedArea({ view, position }),
      stacks: [{ ...stack, rect: line.rect }],
    };
  }
  if (node.type.name !== "row") {
    return { ...line, kind: "block", stacks: [] };
  }
  const stacks: StackBox[] = [];
  node.forEach((column, offset) => {
    const start = position + offset + 2;
    stacks.push({
      ..._measureStack({ view, parent: column, start }),
      rect: _measureNode({ view, position: start - 1 }),
      canHoldRows: false,
    });
  });
  return { ...line, kind: "row", stacks };
}

function _measureStack(options: {
  view: EditorView;
  parent: ProseMirrorNode;

  /** Where the first block in the parent starts. */
  start: number;
}): StackBox {
  const { view, parent, start } = options;
  const lines: LineBox[] = [];
  parent.forEach((node, offset) => {
    lines.push(_measureLine({ view, node, position: start + offset }));
  });
  const canHoldRows = parent.type.name !== "cellContainer";
  return { rect: _measure(view.dom), lines, canHoldRows };
}

/** Measures page nodes and layout geometry on screen. */
export const PageMeasure = {
  /** The element a page node is drawn in. */
  getNodeElement: _getNodeElement,

  /** Whether the items of the canvas area at a position are stacked. */
  isStackedArea: _isStackedArea,

  /** Where a page node is on screen. All zeros when it is not drawn. */
  measureNode: _measureNode,

  /**
   * Measures every block of a page as it is on screen now, for finding what is
   * under the pointer and where a dragged block lands.
   */
  measurePage: (view: EditorView): StackBox => {
    return _measureStack({ view, parent: view.state.doc, start: 0 });
  },

  /** Which way the page reads, from the language the app is shown in. */
  getPageDirection: (view: EditorView): PageDirection => {
    return getComputedStyle(view.dom).direction === "rtl" ? "rtl" : "ltr";
  },
};
