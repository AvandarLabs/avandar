import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import type { EditorView } from "@tiptap/pm/view";

/** Where to draw a block's handles, relative to the page's blocks. */
export type HandledBlock = {
  position: number;

  /** From the edge reading begins at, and from the top, in pixels. */
  inlineStart: number;
  top: number;

  /** A row, a box or a canvas area: what is in it has a grip of its own. */
  hasBlocksInside: boolean;

  /** The height of its first line, which the handles are centered on. */
  lineHeight: number;

  /** The width of the grip lane beside a block in a later column. */
  gripWidth: number | undefined;
};

/** The height of the handles beside a block without lines of text. */
const USUAL_LINE_HEIGHT_PX = 26;

type MeasureInlineStartOptions = {
  element: Element;
  page: DOMRect;
  left: number;
  right: number;
  isRtl: boolean;
};

/** Measures the inline start and grip lane width for a block element. */
function _measureInlineStart(options: Readonly<MeasureInlineStartOptions>): {
  inlineStart: number;
  gripWidth: number | undefined;
} {
  const { element, page, left, right, isRtl } = options;
  const rawInlineStart = isRtl ? page.right - right : left - page.left;
  const column = element.closest("[data-page-column]");
  if (!column?.matches(":not(:first-child)")) {
    return { inlineStart: rawInlineStart, gripWidth: undefined };
  }
  const columnStyle = getComputedStyle(column);
  const lane = parseFloat(columnStyle.getPropertyValue("--column-gap-inset"));
  if (!(lane > 0)) {
    return { inlineStart: rawInlineStart, gripWidth: undefined };
  }
  const bounds = column.getBoundingClientRect();
  const columnStart = isRtl
    ? page.right - bounds.right
    : bounds.left - page.left;
  // The block scrolls within the column. The separator stays outside it.
  const clamped = Math.max(rawInlineStart, columnStart);
  const inset = clamped - columnStart;
  const usualWidth = parseFloat(
    columnStyle.getPropertyValue("--block-grip-size"),
  );
  return {
    inlineStart: clamped,
    gripWidth: Math.min(usualWidth, lane + inset),
  };
}

/** Measures where a block's handles go. Undefined when it is not drawn. */
export function measureHandledBlock(
  options: Readonly<{ view: EditorView; position: number }>,
): HandledBlock | undefined {
  const { view, position } = options;
  const element = PageMeasure.getNodeElement(options);
  const node = view.state.doc.nodeAt(position);
  if (!element || !node) {
    return undefined;
  }
  const page = view.dom.getBoundingClientRect();
  const { left, right, top } = element.getBoundingClientRect();
  const lineHeight = node.isTextblock
    ? parseFloat(getComputedStyle(element).lineHeight)
    : Number.NaN;
  const isRtl = PageMeasure.getPageDirection(view) === "rtl";
  const { inlineStart, gripWidth } = _measureInlineStart({
    element,
    page,
    left,
    right,
    isRtl,
  });
  return {
    position,
    inlineStart,
    top: top - page.top,
    hasBlocksInside:
      ["row", "canvasArea"].includes(node.type.name) || BlockFit.isBox(node),
    lineHeight: Number.isNaN(lineHeight) ? USUAL_LINE_HEIGHT_PX : lineHeight,
    gripWidth,
  };
}
