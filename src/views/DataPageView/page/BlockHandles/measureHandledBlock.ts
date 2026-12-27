import {
  getNodeElement,
  getPageDirection,
} from "@/views/DataPageView/editor/interactions/measurePage";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import type { EditorView } from "@tiptap/pm/view";

/** Where to draw a block's handles, relative to the page's blocks. */
export type HandledBlock = {
  position: number;

  /** From the edge reading begins at, and from the top, in pixels. */
  inlineStart: number;
  top: number;

  /** A row or a box, whose first block has a grip of its own beside it. */
  hasBlocksInside: boolean;

  /** The height of its first line, which the handles are centered on. */
  lineHeight: number;

  /** The width of the grip lane beside a block in a later column. */
  gripWidth: number | undefined;
};

/** The height of the handles beside a block without lines of text. */
const USUAL_LINE_HEIGHT_PX = 26;

/** Measures where a block's handles go. Undefined when it is not drawn. */
export function measureHandledBlock(
  options: Readonly<{ view: EditorView; position: number }>,
): HandledBlock | undefined {
  const { view, position } = options;
  const element = getNodeElement(options);
  const node = view.state.doc.nodeAt(position);
  if (!element || !node) {
    return undefined;
  }
  const page = view.dom.getBoundingClientRect();
  const { left, right, top } = element.getBoundingClientRect();
  const lineHeight = node.isTextblock
    ? parseFloat(getComputedStyle(element).lineHeight)
    : Number.NaN;
  const column = element.parentElement?.parentElement;
  const gripWidth = column?.matches("[data-page-column]:not(:first-child)")
    ? parseFloat(getComputedStyle(column).getPropertyValue("--column-gap-inset"))
    : 0;
  return {
    position,
    inlineStart:
      getPageDirection(view) === "rtl" ? page.right - right : left - page.left,
    top: top - page.top,
    hasBlocksInside: node.type.name === "row" || isBox(node),
    lineHeight: Number.isNaN(lineHeight) ? USUAL_LINE_HEIGHT_PX : lineHeight,
    gripWidth: gripWidth > 0 ? gripWidth : undefined,
  };
}
