import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = Readonly<{ x: number; y: number }>;

const PERSON_BASE_SIZE = 48;
const SEAT_SEGMENTS: ReadonlyArray<readonly [Point2D, Point2D]> = [
  [
    { x: -16, y: 0 },
    { x: 16, y: 0 },
  ],
  [
    { x: -12, y: 0 },
    { x: -12, y: 10 },
  ],
  [
    { x: 12, y: 0 },
    { x: 12, y: 10 },
  ],
];

function _getButtSegmentBox(
  start: Point2D,
  end: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 0) {
    return { xMin: start.x, xMax: start.x, yMin: start.y, yMax: start.y };
  }
  const offsetX = (Math.abs(deltaY) / length) * halfStroke;
  const offsetY = (Math.abs(deltaX) / length) * halfStroke;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

/** Returns head and body bounds for a seated or walking `PersonGlyph`. */
export function getReadingPersonBoxes(
  centerX: number,
  centerY: number,
  posture: "seated" | "walking",
  personHalf: number,
): StockObstacleBox[] {
  const scale = 40 / PERSON_BASE_SIZE;
  const strokeHalf = personHalf * scale;
  const minX = posture === "walking" ? -12 : -10;
  const maxX = posture === "walking" ? 10 : 12;
  const maxY = posture === "walking" ? 23 : 24;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX + minX * scale - strokeHalf,
      xMax: centerX + maxX * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + maxY * scale + strokeHalf,
    },
  ];
}

/** Returns world obstacle boxes for one rotated `ReadingSeat`. */
export function getReadingSeatBoxes(
  centerX: number,
  centerY: number,
  angle: number,
  progress: number,
  defaultHalf: number,
): StockObstacleBox[] {
  const rotation = angle * progress;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const pivotY = 25 + (16 - 25) * progress;
  return SEAT_SEGMENTS.map(([start, end]) => {
    const startWorld = {
      x: centerX + start.x * cos - start.y * sin,
      y: centerY + pivotY + start.x * sin + start.y * cos,
    };
    const endWorld = {
      x: centerX + end.x * cos - end.y * sin,
      y: centerY + pivotY + end.x * sin + end.y * cos,
    };
    return _getButtSegmentBox(startWorld, endWorld, defaultHalf);
  });
}

/** Shifts obstacle boxes by `(-deltaX, -deltaY)` into a canonical frame. */
export function shiftReadingObstacleBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}
