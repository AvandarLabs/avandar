import {
  getStrokeObstacleBoxes,
  getStrokeSegmentBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const PERSON_BASE_SIZE = 48;
const SEAT_SEGMENTS: ReadonlyArray<readonly [StrokePoint, StrokePoint]> = [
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

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getReadingClosedPolygonBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke, closed: true });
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
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const pivotY = 25 + (16 - 25) * progress;
  return SEAT_SEGMENTS.map(([startPoint, endPoint]) => {
    const startWorld = {
      x: centerX + startPoint.x * cosine - startPoint.y * sine,
      y: centerY + pivotY + startPoint.x * sine + startPoint.y * cosine,
    };
    const endWorld = {
      x: centerX + endPoint.x * cosine - endPoint.y * sine,
      y: centerY + pivotY + endPoint.x * sine + endPoint.y * cosine,
    };
    return getStrokeSegmentBox({
      startPoint: startWorld,
      endPoint: endWorld,
      halfStroke: defaultHalf,
    });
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
