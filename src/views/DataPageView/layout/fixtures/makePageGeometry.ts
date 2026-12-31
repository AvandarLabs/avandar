import { prop } from "@avandar/utils";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { CanvasGeometry } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type {
  BoxRect,
  LineBox,
  StackBox,
} from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const BLOCK_HEIGHT = 100;
const LINE_GAP = 20;
const COLUMN_GAP = 40;
const BOX_PADDING = 30;

type StackOptions = {
  parent: ProseMirrorNode;

  /** Where the first block in `parent` starts. */
  start: number;
  left: number;
  top: number;
  width: number;

  /** Whether the columns of a row follow each other, as on a narrow page. */
  isNarrow: boolean;
};

/** Lays out columns one below the other. */
function _stackColumns(options: StackOptions): StackBox[] {
  const { parent: row, start } = options;
  let position = start;
  let y = options.top;
  return row.children.map((column) => {
    const stack = _layStack({
      ...options,
      parent: column,
      start: position + 1,
      top: y,
    });
    position += column.nodeSize;
    y += stack.rect.height + LINE_GAP;
    return { ...stack, canHoldRows: false };
  });
}

function _layColumns(options: StackOptions): StackBox[] {
  const { parent: row, start, width, left } = options;
  const count = row.childCount;
  const columnWidth = (width - COLUMN_GAP * (count - 1)) / count;
  let position = start;
  return row.children.map((column, index) => {
    const stack = _layStack({
      ...options,
      parent: column,
      start: position + 1,
      left: left + index * (columnWidth + COLUMN_GAP),
      width: columnWidth,
    });
    position += column.nodeSize;
    return { ...stack, canHoldRows: false };
  });
}

/** The items of a canvas area, from left to right. */
function _layItems(options: StackOptions): LineBox[] {
  const { parent: area, start, width, left, top } = options;
  let position = start;
  return area.children.map((item) => {
    const { x, y, ...size } = CanvasGeometry.makePhysicalRectFromBox({
      box: CanvasItems.getBox(item),
      surfaceWidth: width,
      direction: "ltr",
    });
    const rect = { left: left + x, top: top + y, ...size };
    const { nodeSize } = item;
    const line = {
      position,
      nodeSize,
      kind: "block",
      rect,
      stacks: [],
    } as const;
    position += nodeSize;
    return { ...line, stacks: [] };
  });
}

function _layLine(options: StackOptions & { position: number }): LineBox {
  const { parent: node, position, left, top, width } = options;
  const inside = { ...options, start: position + 1 };
  const line = { position, nodeSize: node.nodeSize };
  if (node.type.name === "row" && options.isNarrow) {
    const stacks = _stackColumns(inside);
    const last = stacks.at(-1)!.rect;
    const rect = { left, top, width, height: last.top + last.height - top };
    return { ...line, kind: "row", rect, stacks };
  }
  if (node.type.name === "row") {
    const stacks = _layColumns(inside);
    const height = Math.max(...stacks.map(prop("rect.height")));
    // A column is as tall as its row, however little is in it.
    stacks.forEach(({ rect }) => {
      rect.height = height;
    });
    return { ...line, kind: "row", rect: { left, top, width, height }, stacks };
  }
  if (BlockFit.isBox(node)) {
    const stack = _layStack({
      ...inside,
      left: left + BOX_PADDING,
      top: top + BOX_PADDING,
      width: width - BOX_PADDING * 2,
    });
    const height = stack.rect.height + BOX_PADDING * 2;
    const rect = { left, top, width, height };
    return { ...line, kind: "box", rect, stacks: [stack] };
  }
  if (node.type.name === "canvasArea") {
    const rect = { left, top, width, height: node.attrs.height };
    const stack = { rect, lines: _layItems(inside), canHoldRows: false };
    return { ...line, kind: "canvas", rect, stacks: [stack] };
  }
  const rect: BoxRect = { left, top, width, height: BLOCK_HEIGHT };
  return { ...line, kind: "block", rect, stacks: [] };
}

function _layStack(options: StackOptions): StackBox {
  const { parent, start, left, top, width } = options;
  let position = start;
  let y = top;
  const lines = parent.children.map((node) => {
    const line = _layLine({ ...options, parent: node, position, top: y });
    position += node.nodeSize;
    y += line.rect.height + LINE_GAP;
    return line;
  });
  return {
    rect: { left, top, width, height: y - LINE_GAP - top },
    lines,
    canHoldRows: true,
  };
}

/**
 * Where everything on a page would be on screen, with round numbers: the page
 * is 800 wide and starts at 0, blocks are 100 tall with 20 between them,
 * columns are 40 apart, and a box has 30 around what is in it. Canvas areas and
 * their items are as tall as the page says.
 */
export function makePageGeometry(
  doc: ProseMirrorNode,
  { isNarrow = false }: Readonly<{ isNarrow?: boolean }> = {},
): StackBox {
  return _layStack({
    parent: doc,
    start: 0,
    left: 0,
    top: 0,
    width: 800,
    isNarrow,
  });
}
