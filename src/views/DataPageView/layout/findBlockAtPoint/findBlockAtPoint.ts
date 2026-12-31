import { LogicalAxis } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";
import type { PageDirection } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";
import type {
  BoxRect,
  LineBox,
  StackBox,
} from "@/views/DataPageView/layout/PageGeometry.types";

/** The blocks around a point: across the page, and inside a row or box. */
export type BlocksAtPoint = {
  line: LineBox | undefined;

  /** The innermost block, when the point is over one inside `line`. */
  inner: LineBox | undefined;
};

/** Room below the last block that still belongs to it. */
const LINE_REACH_PX = 14;

/** Room before a block inside a row or box, where its grip is. */
const GRIP_REACH_PX = 26;

type Point = { x: number; y: number };

type FindOptions = {
  line: LineBox;
  point: Point;
  direction: PageDirection;
};

/** Whether a point is over a column or box, or over the grips beside it. */
function _isInside(
  options: Omit<FindOptions, "line"> & { rect: BoxRect },
): boolean {
  const { rect, point, direction } = options;
  const offset = LogicalAxis.getInlineOffset({
    box: rect,
    clientX: point.x,
    direction,
  });
  return offset >= -GRIP_REACH_PX && offset <= rect.width;
}

/** The gap above a block is its own. So is some room below the last one. */
function _findLine(options: {
  stack: StackBox;
  point: Point;
}): LineBox | undefined {
  const { stack, point } = options;
  const line = stack.lines.find(({ rect }) => {
    return point.y <= rect.top + rect.height;
  });
  const last = stack.lines.at(-1);
  const isJustBelow =
    last !== undefined &&
    point.y <= last.rect.top + last.rect.height + LINE_REACH_PX;
  return line ?? (isJustBelow ? last : undefined);
}

/** The topmost item of a canvas area at a point, or whose grip is there. */
function _findItem(options: FindOptions): LineBox | undefined {
  const { line, point } = options;
  return line.stacks[0]?.lines.findLast(({ rect }) => {
    const isLevel = point.y >= rect.top && point.y <= rect.top + rect.height;
    return isLevel && _isInside({ ...options, rect });
  });
}

function _findInner(options: FindOptions): LineBox | undefined {
  if (options.line.kind === "canvas") {
    return _findItem(options);
  }
  // A later grip's hover range can reach into a column that already contains
  // the point.
  const stacks = options.line.stacks.filter(({ rect }) => {
    return _isInside({ ...options, rect });
  });
  const isStacked =
    stacks.length > 1 &&
    stacks[1]!.rect.top >= stacks[0]!.rect.top + stacks[0]!.rect.height;
  const stack = isStacked
    ? (stacks.find(({ rect }) => {
        return options.point.y <= rect.top + rect.height;
      }) ?? stacks.at(-1))
    : stacks[0];
  if (
    !stack ||
    (options.line.kind === "box" && options.point.y < stack.rect.top)
  ) {
    return undefined;
  }
  const inner = _findLine({ stack, point: options.point });
  return inner && (_findInner({ ...options, line: inner }) ?? inner);
}

/**
 * Finds the blocks whose handles to show for a pointer position. The margins
 * beside a block count as the block, because that is where its handles are.
 */
export function findBlockAtPoint(
  options: Readonly<{
    page: StackBox;
    point: Point;
    direction: PageDirection;
  }>,
): BlocksAtPoint {
  const { page, point, direction } = options;
  const line = _findLine({ stack: page, point });
  return { line, inner: line && _findInner({ line, point, direction }) };
}
