import type { Point, Rect } from "../../layout/SceneGeometry";
import type { Corridor } from "./ringedGraph.types";

/** Air between a label and whatever it stands beside, in pixels. */
const GAP = 6;
/** How much farther out each next place is tried, in pixels. */
const STEP = 4;

type Size = { width: number; height: number };

type LabelOptions = {
  line: Corridor;
  size: Size;
  /** Every other line, as wide as the packets on it. */
  lines: readonly Corridor[];
  /** Cards and the labels that already have a place. */
  boxes: readonly Rect[];
  bounds: Rect;
};

function _makeBox({
  center,
  size,
  air,
}: Readonly<{ center: Point; size: Size; air: number }>): Rect {
  return {
    x: center.x - size.width / 2 - air,
    y: center.y - size.height / 2 - air,
    width: size.width + 2 * air,
    height: size.height + 2 * air,
  };
}

function _doBoxesOverlap({ a, b }: Readonly<{ a: Rect; b: Rect }>): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Whether a line runs through a box, by the stretch of it inside. */
function _isLineInBox({
  start,
  end,
  box,
}: Readonly<{ start: Point; end: Point; box: Rect }>): boolean {
  const spans = [
    { from: start.x, by: end.x - start.x, low: box.x, size: box.width },
    { from: start.y, by: end.y - start.y, low: box.y, size: box.height },
  ].map(({ from, by, low, size }) => {
    if (by === 0) {
      return from > low && from < low + size ? [0, 1] : [1, 0];
    }
    const [a, b] = [(low - from) / by, (low + size - from) / by];
    return [Math.min(a, b), Math.max(a, b)];
  });
  const enter = Math.max(0, spans[0][0], spans[1][0]);
  const leave = Math.min(1, spans[0][1], spans[1][1]);
  return enter < leave;
}

/** The side a label goes to first: above its line, or right of an upright. */
function _getFirstSide({ start, end }: Readonly<Corridor>): Point {
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const side = {
    x: -(end.y - start.y) / length,
    y: (end.x - start.x) / length,
  };
  const isUpright = Math.abs(side.y) < 1e-6;
  const isFirst = isUpright ? side.x > 0 : side.y < 0;
  return isFirst ? side : { x: -side.x, y: -side.y };
}

/** A label's middle, slid along so that the label stays on the canvas. */
function _slideInside({
  center,
  size,
  bounds,
}: Readonly<{ center: Point; size: Size; bounds: Rect }>): Point {
  const [halfWidth, halfHeight] = [size.width / 2, size.height / 2];
  const right = bounds.x + bounds.width - halfWidth;
  const bottom = bounds.y + bounds.height - halfHeight;
  return {
    x: Math.max(bounds.x + halfWidth, Math.min(center.x, right)),
    y: Math.max(bounds.y + halfHeight, Math.min(center.y, bottom)),
  };
}

/** Every place beside a line, from the nearest outward, first side first. */
function _listCenters({ line, size, bounds }: Readonly<LabelOptions>): Point[] {
  const middle = {
    x: (line.start.x + line.end.x) / 2,
    y: (line.start.y + line.end.y) / 2,
  };
  const side = _getFirstSide(line);
  // Half of the label, measured across the line.
  const half =
    (Math.abs(side.x) * size.width + Math.abs(side.y) * size.height) / 2;
  const nearest = line.reach + GAP + half;
  const numSteps = Math.ceil(Math.hypot(bounds.width, bounds.height) / STEP);
  return Array.from({ length: numSteps }).flatMap((_, step) => {
    return [1, -1].map((direction) => {
      const distance = direction * (nearest + step * STEP);
      const center = {
        x: middle.x + side.x * distance,
        y: middle.y + side.y * distance,
      };
      return _slideInside({ center, size, bounds });
    });
  });
}

/** Whether a label at a place is off every card, other label and line. */
function _isFree({
  center,
  size,
  line,
  lines,
  boxes,
}: Readonly<LabelOptions & Readonly<{ center: Point }>>): boolean {
  const roomy = _makeBox({ center, size, air: GAP });
  const isOffBoxes = !boxes.some((other) => {
    return _doBoxesOverlap({ a: roomy, b: other });
  });
  // Its own line it may stand as near to as the nearest place is.
  const airs = [
    { ...line, air: line.reach },
    ...lines.map((other) => {
      return { ...other, air: other.reach + GAP };
    }),
  ];
  return (
    isOffBoxes &&
    !airs.some(({ start, end, air }) => {
      const box = _makeBox({ center, size, air });
      return _isLineInBox({ start, end, box });
    })
  );
}

/**
 * The place for the middle of an edge's label: beside the middle of its line,
 * clear of the packets, tails and arrowhead on it. It goes above the line, or
 * below when a card, another line or another label is there. Where both sides
 * are taken it moves out to the nearest free place inside `bounds`. `isFree`
 * is false where there is none, with the place nearest to the line.
 */
export function getEdgeLabelCenter(options: Readonly<LabelOptions>): {
  center: Point;
  isFree: boolean;
} {
  const centers = _listCenters(options);
  const free = centers.find((center) => {
    return _isFree({ ...options, center });
  });
  return { center: free ?? centers[0], isFree: free !== undefined };
}
